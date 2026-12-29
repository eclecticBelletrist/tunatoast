--[[
TunaToast: the OBS side of the "now playing" toast.

Install: OBS > Tools (Сервис) > Scripts (Скрипты) > + > pick this file, in the TunaToast folder.
On Windows the script then starts the TunaToast server itself, hidden, and the server quits with OBS.
The buttons below the description add the toast to the current scene and open its settings.

Hotkeys (Settings > Hotkeys, search "TunaToast") send commands straight into every browser source whose
address contains "toast.html", through the browser source's own javascript_event call: no websocket,
password or network involved. Every two seconds the script also tells the page which scene is on air,
whether OBS is streaming or recording and where in the frame the toast stands, so the toast can react to
scenes and to going live and come in from the nearest edge.

Needs OBS 28 or newer.
]]

obs = obslua
local ffi = require("ffi")
local bit = require("bit")

local PORT = 8787
local BASE = "http://127.0.0.1:" .. PORT
local SOURCE_NAME = "TunaToast"
local COMMAND_EVENT = "tunaToast:command"
local STATE_EVENT = "tunaToast:script"
local STATE_MS = 2000
local IS_WINDOWS = ffi.os == "Windows"

-- id, name in Settings > Hotkeys, command. Keep the ids: OBS saves the bindings by id.
local COMMANDS = {
  { "tunatoast_toggle", "TunaToast: показать или спрятать тост", "toast.toggle" },
  { "tunatoast_show", "TunaToast: показать тост", "toast.show" },
  { "tunatoast_hide", "TunaToast: спрятать тост", "toast.hide" },
  { "tunatoast_pin", "TunaToast: закрепить тост на экране или открепить", "toast.pin" },
  { "tunatoast_card_toggle", "TunaToast: QR-карточка, показать или спрятать", "card.toggle" },
  { "tunatoast_card_show", "TunaToast: QR-карточка, показать", "card.show" },
  { "tunatoast_card_hide", "TunaToast: QR-карточка, спрятать", "card.hide" },
  { "tunatoast_play_toggle", "TunaToast: Spotify, пауза или играть", "sp.toggle" },
  { "tunatoast_play_next", "TunaToast: Spotify, следующий трек", "sp.next" },
  { "tunatoast_play_prev", "TunaToast: Spotify, предыдущий трек", "sp.prev" },
  { "tunatoast_play_like", "TunaToast: Spotify, лайк (нужен Spicetify)", "sp.like" },
}

local hotkey_ids = {}
local presses = 0 -- with the start time: one id per press, so that two sources asking Spotify count once
local started = os.time()

-- milliseconds since 1970: a press carries its time, so that a page can tell it from one made before the page opened
local function now_ms()
  if IS_WINDOWS then
    local ft = ffi.new("uint64_t[1]")
    ffi.C.GetSystemTimeAsFileTime(ft)
    return tonumber(ft[0] / 10000ULL) - 11644473600000 -- 100 ns since 1601
  end
  return os.time() * 1000
end

-- ---------------------------------------------------------------- Windows: start programs without a console flash
if IS_WINDOWS then
  ffi.cdef [[
    int MultiByteToWideChar(unsigned int cp, unsigned long flags, const char* s, int n, wchar_t* w, int wn);
    unsigned long GetCurrentProcessId(void);
    void* OpenMutexW(unsigned long access, int inherit, const wchar_t* name);
    int CloseHandle(void* h);
    void* OpenProcess(unsigned long access, int inherit, unsigned long pid);
    int TerminateProcess(void* h, unsigned int code);
    int WideCharToMultiByte(unsigned int cp, unsigned long flags, const wchar_t* w, int wn, char* s, int n, const char* d, int* u);
    unsigned long GetEnvironmentVariableW(const wchar_t* name, wchar_t* buf, unsigned long size);
    void GetSystemTimeAsFileTime(uint64_t* t);
    int GetProcessTimes(void* h, uint64_t* created, uint64_t* exited, uint64_t* kernel, uint64_t* user);
    typedef struct { short family; unsigned short port; unsigned char addr[4]; char zero[8]; } tt_sockaddr;
    int WSAStartup(unsigned short version, void* data);
    uintptr_t socket(int af, int kind, int proto);
    int connect(uintptr_t s, const tt_sockaddr* name, int len);
    int send(uintptr_t s, const char* buf, int len, int flags);
    int recv(uintptr_t s, char* buf, int len, int flags);
    int setsockopt(uintptr_t s, int level, int name, const char* value, int len);
    int closesocket(uintptr_t s);
    int WSACleanup(void);
    int ioctlsocket(uintptr_t s, long cmd, unsigned long* arg);
    char* os_quick_read_utf8_file(const char* path);
    void bfree(void* ptr);
    void* ShellExecuteW(void* hwnd, const wchar_t* op, const wchar_t* file, const wchar_t* params, const wchar_t* dir, int show);
  ]]
end

local function wide(s)
  local n = ffi.C.MultiByteToWideChar(65001, 0, s, -1, nil, 0)
  local buf = ffi.new("wchar_t[?]", n)
  ffi.C.MultiByteToWideChar(65001, 0, s, -1, buf, n)
  return buf
end

-- The text of a file, nil when there is none. OBS gives a buffer of its own that the caller has to free, and its Lua binding
-- copies the text without doing so: at eight looks a second that added up. So here OBS is asked directly.
local libobs = IS_WINDOWS and ffi.load("obs")
local function read_file(path)
  if not libobs then
    return obs.os_quick_read_utf8_file(path)
  end
  local buf = libobs.os_quick_read_utf8_file(path)
  if buf == nil then
    return nil
  end
  local text = ffi.string(buf)
  libobs.bfree(buf)
  return text
end

-- show: 0 hidden, 1 normal
local function shell_open(file, params, show)
  if IS_WINDOWS then
    ffi.load("shell32").ShellExecuteW(nil, wide("open"), wide(file), params and wide(params) or nil, nil, show)
  elseif ffi.os == "OSX" then
    os.execute('open "' .. file .. '" &')
  else
    os.execute('xdg-open "' .. file .. '" >/dev/null 2>&1 &')
  end
end

-- The server keeps the port; a second start finds it taken and quits quietly, so this is safe on every load.
local function start_server()
  if not IS_WINDOWS then
    return
  end
  local server = script_path() .. "app/server.ps1"
  local params = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' .. server .. '" -ParentPid '
    .. tostring(ffi.C.GetCurrentProcessId())
  shell_open("powershell.exe", params, 0)
end

-- A server that died is started again, a few times in a row at most: when something else holds the port,
-- every start ends at once. The server holds a named mutex while it listens.
local checks, restarts = 0, 0
local function server_alive()
  local h = ffi.C.OpenMutexW(0x00100000, 0, wide("TunaToast-" .. PORT)) -- SYNCHRONIZE
  if h == nil then
    return false
  end
  ffi.C.CloseHandle(h)
  return true
end

-- %APPDATA% as UTF-8: os.getenv would give a Cyrillic user name in the ANSI code page
local function appdata()
  if not IS_WINDOWS then
    return os.getenv("APPDATA") or "."
  end
  local buf = ffi.new("wchar_t[?]", 1024)
  ffi.C.GetEnvironmentVariableW(wide("APPDATA"), buf, 1024)
  local n = ffi.C.WideCharToMultiByte(65001, 0, buf, -1, nil, 0, nil, nil)
  local out = ffi.new("char[?]", n)
  ffi.C.WideCharToMultiByte(65001, 0, buf, -1, out, n, nil, nil)
  return ffi.string(out)
end

-- The Windows calls the watchdog rests on, in one place: a test puts its own in here (TUNATOAST_TEST).
local sys = {}
-- One handle for the whole affair: while it is held the number cannot be handed out to another program, so what is
-- ended is what was looked at.
function sys.open(pid)
  local h = ffi.C.OpenProcess(0x1001, 0, pid) -- PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_TERMINATE
  if h == nil then
    return nil
  end
  return h
end
function sys.close(h)
  ffi.C.CloseHandle(h)
end
-- when the process was made, in ms since 1970; nil when it cannot be asked
function sys.created(h)
  local c, e, k, u = ffi.new("uint64_t[1]"), ffi.new("uint64_t[1]"), ffi.new("uint64_t[1]"), ffi.new("uint64_t[1]")
  if ffi.C.GetProcessTimes(h, c, e, k, u) == 0 then
    return nil
  end
  return tonumber(c[0] / 10000ULL) - 11644473600000
end
function sys.terminate(h)
  return ffi.C.TerminateProcess(h, 1) ~= 0
end
-- Does the server answer an ordinary request? Its own socket, only asked when a kill is on the table. Nothing here
-- waits: the script runs on the thread that draws, so the request goes out and the answer is looked at on later ticks.
function sys.ask()
  local ws = ffi.load("ws2_32")
  local data = ffi.new("char[512]")
  if ws.WSAStartup(0x0202, data) ~= 0 then
    return nil
  end
  local q = { ws = ws, s = ws.socket(2, 1, 6), sent = false }
  local on = ffi.new("unsigned long[1]", 1)
  if q.s == ffi.cast("uintptr_t", -1) or ws.ioctlsocket(q.s, -2147195266, on) ~= 0 then -- FIONBIO
    sys.drop(q)
    return nil
  end
  local addr = ffi.new("tt_sockaddr")
  addr.family, addr.port = 2, (PORT % 256) * 256 + math.floor(PORT / 256)
  addr.addr[0], addr.addr[3] = 127, 1
  ws.connect(q.s, addr, 16) -- returns at once
  return q
end
-- true: it answered; false: it closed without a word; nil: nothing yet (or not connected)
function sys.answered(q)
  if not q.sent then
    local req = "GET /api/song HTTP/1.0\r\nHost: 127.0.0.1:" .. PORT .. "\r\n\r\n"
    q.sent = q.ws.send(q.s, req, #req, 0) > 0
  end
  if not q.sent then
    return nil
  end
  local buf = ffi.new("char[16]")
  local n = q.ws.recv(q.s, buf, 15, 0)
  if n > 0 then
    return true
  end
  if n == 0 then
    return false
  end
  return nil
end
function sys.drop(q)
  if q.s ~= ffi.cast("uintptr_t", -1) then
    q.ws.closesocket(q.s)
  end
  q.ws.WSACleanup()
end
if TUNATOAST_TEST then
  TUNATOAST_TEST.sys = sys
end

-- A hung server keeps its mutex. It counts in alive.txt every 5 s ("pid count created"): a count that was seen to
-- move and then stands still for two looks in a row (60 s) makes the process a suspect. One still look is not enough:
-- after the computer sleeps the first one can come before the server's turn.
local beat_pid, beat_count, moved, still = nil, nil, false, 0
local function server_stuck()
  local text = read_file(appdata() .. "/obs-studio/tunatoast/alive.txt") or ""
  local pid, count, created = text:match("^(%d+) (%d+) ?(%d*)")
  if pid == nil then
    return nil
  end
  if pid ~= beat_pid then
    beat_pid, beat_count, moved, still = pid, count, false, 0
  elseif count ~= beat_count then
    beat_count, moved, still = count, true, 0
  else
    still = still + 1
  end
  -- a count that never moved gets 5 minutes: a new server may still be starting
  if still >= (moved and 2 or 10) then
    return tonumber(pid), tonumber(created)
  end
  return nil
end

-- A suspect is ended only when it is surely ours and surely not answering: the process behind the number was made when the server says it
-- was (a number that was handed out again belongs to another program), and a request to the server goes unanswered for a few ticks while
-- its count still stands. Anything else is left alone, with the reason in the log; the suspicion starts over.
-- The verdicts: "asking" (the request is out), "end", or why not: "unsure", "other", "answers", "failed".
local suspect -- while asking: { pid, h, q, count, looks }

local function beat_of(pid)
  local text = read_file(appdata() .. "/obs-studio/tunatoast/alive.txt") or ""
  local p, count = text:match("^(%d+) (%d+)")
  return tonumber(p) == pid and count or nil
end

-- LOG_INFO everywhere in this script: at a warning OBS opens its script log window over whatever is on screen, a game too
local function settled(verdict, why)
  obs.script_log(obs.LOG_INFO, why)
  moved, still = false, 0 -- ended: the next look finds no mutex and starts it again; not ended: another full wait before the next verdict
  return verdict
end

local function judge_stuck(pid, created)
  local h = sys.open(pid)
  local made = h and sys.created(h)
  local verdict, why, q
  if not created or not made then
    verdict, why = "unsure", "не могу сверить процесс " .. pid .. " с записью сервера, не трогаю"
  elseif math.abs(made - created) > 2000 then
    verdict, why = "other", "номер процесса " .. pid .. " принадлежит уже не серверу TunaToast (время создания не совпало), не трогаю"
  else
    q = sys.ask()
    if q then
      suspect = { pid = pid, h = h, q = q, count = beat_of(pid), looks = 0 }
      return "asking"
    end
    verdict, why = "answers", "счётчик сервера стоит, а проверить, отвечает ли он, не вышло: не трогаю"
  end
  if h then
    sys.close(h)
  end
  return settled(verdict, why)
end

local function look_again()
  local s = suspect
  s.looks = s.looks + 1
  local answer = sys.answered(s.q)
  if answer == nil and s.looks < 3 then
    return "asking"
  end
  local verdict, why = "end", "сервер завис и не отвечает, останавливаю его"
  if answer == true or beat_of(s.pid) ~= s.count then
    verdict, why = "answers", "счётчик сервера стоял, но сервер отвечает: не трогаю"
  elseif not sys.terminate(s.h) then
    verdict, why = "failed", "сервер завис, но Windows не дала его остановить"
  end
  sys.drop(s.q)
  sys.close(s.h)
  suspect = nil
  return settled(verdict, why)
end
if TUNATOAST_TEST then
  TUNATOAST_TEST.judge, TUNATOAST_TEST.look, TUNATOAST_TEST.stuck = judge_stuck, look_again, server_stuck
end

local function watch_server()
  checks = checks + 1
  if suspect then
    look_again()
    return
  end
  if not IS_WINDOWS or checks % 15 ~= 0 then -- every 30 s: a start can take 15 s waiting for the port
    return
  end
  if server_alive() then
    restarts = 0
    local pid, created = server_stuck()
    if pid then
      judge_stuck(pid, created)
    end
  elseif restarts < 3 or checks % 150 == 0 then -- three at once, then one every 5 minutes: what was in the way may pass
    restarts = restarts + 1
    obs.script_log(obs.LOG_INFO, "сервер не отвечает, запускаю снова")
    start_server()
  end
end

-- ---------------------------------------------------------------- talking to the toast page
-- The address a browser source shows: none when it is set to a local file, the address field then holds what was there before.
local function url_of(source)
  local settings = obs.obs_source_get_settings(source)
  local url = obs.obs_data_get_bool(settings, "is_local_file") and "" or obs.obs_data_get_string(settings, "url")
  obs.obs_data_release(settings)
  return url
end

local function is_toast(source)
  if obs.obs_source_get_unversioned_id(source) ~= "browser_source" then
    return false
  end
  local url = url_of(source)
  -- only by address: a toast.html opened as a local file has no server behind it
  -- ours only: another widget with toast.html in its address must not be told the scene names
  return url:find(BASE .. "/toast.html", 1, true) == 1 or url:find("http://localhost:" .. PORT .. "/toast.html", 1, true) == 1
end

-- false once obs-browser turns out to have no javascript_event (OBS 28 to 29.0)
local direct = true

local function send(event_name, json)
  local sources, told = obs.obs_enum_sources(), 0
  if sources == nil then
    return 0
  end
  for _, source in ipairs(sources) do
    if is_toast(source) then
      told = told + 1
      local cd = obs.calldata_create()
      obs.calldata_set_string(cd, "eventName", event_name)
      obs.calldata_set_string(cd, "jsonString", json)
      direct = obs.proc_handler_call(obs.obs_source_get_proc_handler(source), "javascript_event", cd) ~= false
      obs.calldata_destroy(cd)
    end
  end
  obs.source_list_release(sources)
  return told
end

-- OBS builds its sources before it loads scripts, so a page can try to open before the server listens and
-- stays on the error page. The server writes alive.txt once it listens: the first sight of a new process there
-- reloads the toast pages once.
local boot_pid, reloaded = nil, false
local function heartbeat_pid()
  local text = read_file(appdata() .. "/obs-studio/tunatoast/alive.txt") or ""
  return text:match("^(%d+) %d+")
end
local function reload_pages()
  local sources = obs.obs_enum_sources()
  if sources == nil then
    return
  end
  for _, source in ipairs(sources) do
    if is_toast(source) then
      local props = obs.obs_source_properties(source)
      local button = obs.obs_properties_get(props, "refreshnocache")
      if button ~= nil then
        obs.obs_property_button_clicked(button, source)
      end
      obs.obs_properties_destroy(props)
    end
  end
  obs.source_list_release(sources)
end
local function watch_start()
  if reloaded then
    return
  end
  local pid = heartbeat_pid()
  if boot_pid == nil then
    boot_pid = pid or false
  elseif pid and pid ~= boot_pid then
    reloaded = true
    reload_pages()
  end
end

local function json_string(s)
  return '"' .. s:gsub('[%c"\\]', function(c)
    if c == '"' then return '\\"' end
    if c == "\\" then return "\\\\" end
    return string.format("\\u%04x", c:byte())
  end) .. '"'
end

-- ---------------------------------------------------------------- old OBS: through the server
-- What cannot be told to the page goes into a file that the server hands out with /api/now.
local state_json, queued = "{}", {}

local function relay()
  local text = '{"v":1,"state":' .. state_json .. ',"cmds":[' .. table.concat(queued, ",") .. "]}"
  obs.os_quick_write_utf8_file_safe(appdata() .. "/obs-studio/tunatoast/script.json", text, #text, false, "tmp", "bak")
end

-- ---------------------------------------------------------------- the card as a source of its own
-- A parameter of an address as the page reads it (URLSearchParams: the first one, percent-decoded); nil when there is none.
local function param_of(url, name)
  local query = url:match("^[^?#]*%?([^#]*)")
  if not query then
    return nil
  end
  local function decode(t)
    return (t:gsub("+", " "):gsub("%%(%x%x)", function(h) return string.char(tonumber(h, 16)) end))
  end
  for pair in query:gmatch("[^&]+") do
    local key, value = pair:match("^([^=]*)=?(.*)$")
    if decode(key) == name then
      return decode(value)
    end
  end
  return nil
end

local function only_of(url)
  return param_of(url, "only")
end
if TUNATOAST_TEST then
  TUNATOAST_TEST.only_of = only_of
end

-- the first combination of each hotkey, for the dock's buttons to say: «Ctrl+F9»
local function key_label(array)
  if obs.obs_data_array_count(array) == 0 then
    return nil
  end
  local item = obs.obs_data_array_item(array, 0)
  local key = obs.obs_data_get_string(item, "key")
  local text = ""
  for _, mod in ipairs({ { "control", "Ctrl+" }, { "alt", "Alt+" }, { "shift", "Shift+" }, { "command", "Win+" } }) do
    if obs.obs_data_get_bool(item, mod[1]) then
      text = text .. mod[2]
    end
  end
  obs.obs_data_release(item)
  if key == "" or key == "OBS_KEY_NONE" then
    return nil
  end
  return text .. (key:gsub("^OBS_KEY_", ""):gsub("^NUM", "Num "):gsub("^MOUSE", "Mouse "))
end

local function keys_json()
  local out = {}
  for _, entry in ipairs(COMMANDS) do
    local hotkey_id = hotkey_ids[entry[1]]
    if hotkey_id ~= nil then
      local saved = obs.obs_hotkey_save(hotkey_id)
      local label = key_label(saved)
      obs.obs_data_array_release(saved)
      if label then
        out[#out + 1] = json_string(entry[3]) .. ":" .. json_string(label)
      end
    end
  end
  return "{" .. table.concat(out, ",") .. "}"
end

-- ---------------------------------------------------------------- where the toast and the card stand in the frame, for «Авто» of the entrance side
-- in Studio Mode the program shows a copy of the scene («Duplicate Scene»), which is not among the scenes
local function program_scene()
  if not obs.obs_frontend_preview_program_mode_active() then
    return nil
  end
  local transition = obs.obs_get_output_source(0)
  if transition == nil then
    return nil
  end
  local source = obs.obs_transition_get_active_source(transition)
  obs.obs_source_release(transition)
  return source
end

-- An item's matrix, and one seen through another: a point of a group or a nested scene, in the frame
local function map_of(get, item)
  local m = obs.matrix4()
  get(item, m)
  return { a = m.x.x, b = m.x.y, c = m.y.x, d = m.y.y, x = m.t.x, y = m.t.y }
end
local IN_FRAME = { a = 1, b = 0, c = 0, d = 1, x = 0, y = 0 }
local function through(o, m)
  return { a = o.a * m.a + o.c * m.b, b = o.b * m.a + o.d * m.b, c = o.a * m.c + o.c * m.d, d = o.b * m.c + o.d * m.d,
    x = o.a * m.x + o.c * m.y + o.x, y = o.b * m.x + o.d * m.y + o.y }
end

-- the boxes of the toast's and the card's sources that can be seen, as the unit square mapped into the frame
local function boxes_in(list, outer, found)
  for _, item in ipairs(list or {}) do
    if obs.obs_sceneitem_visible(item) then
      local source = obs.obs_sceneitem_get_source(item)
      local inner
      if obs.obs_sceneitem_is_group(item) then
        inner = obs.obs_sceneitem_group_enum_items(item)
      else
        local scene = obs.obs_scene_from_source(source)
        inner = scene ~= nil and obs.obs_scene_enum_items(scene) or nil
      end
      if inner then
        boxes_in(inner, through(outer, map_of(obs.obs_sceneitem_get_draw_transform, item)), found)
        obs.sceneitem_list_release(inner)
      elseif is_toast(source) then
        local box = through(outer, map_of(obs.obs_sceneitem_get_box_transform, item))
        box.width = obs.obs_source_get_width(source)
        local kind = only_of(url_of(source)) == "card" and found.card or found.toast
        kind[#kind + 1] = box
      end
    end
  end
  return found
end

local function boxes_of(source)
  local scene = source ~= nil and obs.obs_scene_from_source(source) or nil
  local list = scene ~= nil and obs.obs_scene_enum_items(scene) or nil
  local found = boxes_in(list, IN_FRAME, { toast = {}, card = {} })
  if list then
    obs.sceneitem_list_release(list)
  end
  if source ~= nil then
    obs.obs_source_release(source)
  end
  return found
end

-- The gaps between the source and the edges of the frame, in the source's own pixels; below zero it sticks out; w and h are its size. «turned»: its
-- sides are not the frame's (rotated, mirrored, or there are two of it), so no edge counts as touched. null: not in the scene.
local function gaps_json(boxes, ovi)
  local box = boxes[1]
  if box == nil or box.width == 0 then
    return "null"
  end
  local k = math.sqrt(box.a * box.a + box.b * box.b) / box.width
  if k == 0 then
    return "null"
  end
  local left, right = box.x + math.min(0, box.a) + math.min(0, box.c), box.x + math.max(0, box.a) + math.max(0, box.c)
  local top, bottom = box.y + math.min(0, box.b) + math.min(0, box.d), box.y + math.max(0, box.b) + math.max(0, box.d)
  local turned = #boxes > 1 or box.a < 0 or box.d < 0 or math.abs(box.b) > 0.5 or math.abs(box.c) > 0.5
  return string.format('{"l":%.0f,"r":%.0f,"t":%.0f,"b":%.0f,"w":%.0f,"h":%.0f,"turned":%s}', left / k, (ovi.base_width - right) / k,
    top / k, (ovi.base_height - bottom) / k, (right - left) / k, (bottom - top) / k, tostring(turned))
end

-- where both stand, for the state sent to the pages
local function place_json()
  local found = boxes_of(program_scene() or obs.obs_frontend_get_current_scene())
  if (#found.toast == 0 or #found.card == 0) and obs.obs_frontend_preview_program_mode_active() then -- being set up in the preview
    local preview = boxes_of(obs.obs_frontend_get_current_preview_scene())
    for kind, boxes in pairs(found) do
      if #boxes == 0 then
        found[kind] = preview[kind]
      end
    end
  end
  local ovi = obs.obs_video_info()
  if not obs.obs_get_video_info(ovi) then
    return '"place":null,"cardPlace":null'
  end
  return '"place":' .. gaps_json(found.toast, ovi) .. ',"cardPlace":' .. gaps_json(found.card, ovi)
end

local told_place
local function send_state()
  local scene = ""
  local current = obs.obs_frontend_get_current_scene()
  if current ~= nil then
    scene = obs.obs_source_get_name(current) or ""
    obs.obs_source_release(current)
  end
  told_place = place_json()
  state_json = string.format('{"v":1,"scene":%s,"streaming":%s,"recording":%s,"virtualcam":%s,"replay":%s,%s,"keys":%s}', json_string(scene),
    tostring(obs.obs_frontend_streaming_active()), tostring(obs.obs_frontend_recording_active()),
    tostring(obs.obs_frontend_virtualcam_active()), tostring(obs.obs_frontend_replay_buffer_active()), told_place, keys_json())
  send(STATE_EVENT, state_json)
  if not direct then
    relay()
  end
end

-- A scene that comes on air has the toast or the card elsewhere, and a source is dragged: the page must know before it enters.
-- One look takes about a tenth of a millisecond
local FOLLOW_MS = 100
local function follow()
  if place_json() ~= told_place then
    send_state()
  end
end

-- ---------------------------------------------------------------- buttons
-- Is this source the page we mean: a browser source on our own server whose "only" is what the button would set? A source of the same
-- name that is anything else (a picture, a camera, another widget, the other page) is somebody's own and is left alone.
local function is_ours(source, wants_card)
  if obs.obs_source_get_unversioned_id(source) ~= "browser_source" then
    return false
  end
  local url = url_of(source)
  local path = url:match("^[^?#]*")
  if path ~= BASE .. "/toast.html" and path ~= "http://localhost:" .. PORT .. "/toast.html" then
    return false
  end
  if param_of(url, "demo") or param_of(url, "embed") then -- fake tracks, the editor's preview
    return false
  end
  local only = only_of(url)
  if wants_card then
    return only == "card"
  end
  return only == nil or only == "" or only == "toast"
end

local function taken_by_other(name)
  return "Имя «" .. name .. "» занято другим источником (не страницей TunaToast). Ничего не добавлено: переименуйте тот источник и нажмите ещё раз."
end

-- The sources are boxes just big enough for their block (at a short side of 1080): the streamer drags them where they want them
local TOAST_BOX = { width = 640, height = 260, top = false }
local OLD_TOAST_BOX = { width = 900, height = 340 } -- what earlier versions added
local CARD_BOX = { width = 640, height = 520, top = true }

-- ---------------------------------------------------------------- the toast's box follows «Размер»
-- «Размер» and the plate's width from the saved settings; nil while there is no file (or half of one): nothing to follow
-- read once for each save the server has marked (saved.txt): the file can hold pictures. No mark yet: nothing to go by, read it
local look_mark, look_size, look_width
local function saved_look()
  local mark = read_file(appdata() .. "/obs-studio/tunatoast/saved.txt")
  if mark and mark == look_mark then
    return look_size, look_width
  end
  local text = read_file(appdata() .. "/obs-studio/tunatoast/settings.json")
  if not text or not text:match("^%s*{.*}%s*$") then
    return nil
  end
  local function number(key, low, high, default)
    local n = tonumber(text:match('"' .. key .. '"%s*:%s*([%d%.]+)'))
    return n and n >= low and n <= high and n or default
  end
  look_mark, look_size, look_width = mark, number("size", 0.7, 2, 1), number("width", 200, 760, 430)
  return look_size, look_width
end

-- the same sum as toastBox() in settings-preview.js
local function box_of(base, size, width)
  return math.floor(math.max(base.width, width + 100) * size + 0.5), math.floor(base.height * size + 0.5)
end

-- A frame that changed size stays at its edges of the canvas: the half it is in is the side it is held by
-- what to change on one item, as a function: everything is worked out before anything moves, so a place met twice
-- moves once
-- outer: the group the item is in. OBS fits a group around its items, so moving the item inside moves the group's edge
local function hold(item, w, h, nw, nh, canvas_w, canvas_h, outer)
  local W, H, W2, H2, bounds
  if obs.obs_sceneitem_get_bounds_type(item) ~= obs.OBS_BOUNDS_NONE then -- fitted into bounds: they grow instead
    bounds = obs.vec2()
    obs.obs_sceneitem_get_bounds(item, bounds)
    W, H = bounds.x, bounds.y
    W2, H2 = W * nw / w, H * nh / h
    bounds.x, bounds.y = W2, H2
  else
    local scale = obs.vec2()
    obs.obs_sceneitem_get_scale(item, scale)
    if scale.x < 0 or scale.y < 0 then
      return nil
    end
    W, H, W2, H2 = w * scale.x, h * scale.y, nw * scale.x, nh * scale.y
  end
  local function set_bounds()
    if bounds then
      obs.obs_sceneitem_set_bounds(item, bounds)
    end
  end
  if obs.obs_sceneitem_get_rot(item) ~= 0 then
    return set_bounds
  end
  local pos = obs.vec2()
  obs.obs_sceneitem_get_pos(item, pos)
  local align = obs.obs_sceneitem_get_alignment(item)
  local function keep(point, old, new, low, high, canvas, scale, shift) -- point: where the alignment puts the item
    local a = bit.band(align, low) ~= 0 and 0 or bit.band(align, high) ~= 0 and 1 or 0.5
    local start = point - a * old
    local off = shift + scale * (start + old / 2) - canvas / 2
    if math.abs(off) <= canvas / 20 then -- put in the middle by hand: it stays there
      start = start + (old - new) / 2
    elseif off > 0 then
      start = start + old - new
    end
    return start + a * new
  end
  pos.x = keep(pos.x, W, W2, 1, 2, canvas_w, outer.a, outer.x) -- OBS_ALIGN_LEFT, OBS_ALIGN_RIGHT
  pos.y = keep(pos.y, H, H2, 4, 8, canvas_h, outer.d, outer.y) -- OBS_ALIGN_TOP, OBS_ALIGN_BOTTOM
  return function()
    set_bounds()
    obs.obs_sceneitem_set_pos(item, pos)
  end
end

-- every place the source stands at, in every scene and group, and in the copy on air
local function hold_everywhere(name, w, h, nw, nh)
  local ovi = obs.obs_video_info()
  if not obs.obs_get_video_info(ovi) then
    return
  end
  local moves, lists = {}, {}
  local function walk(list, outer)
    if list == nil then
      return
    end
    lists[#lists + 1] = list
    for _, item in ipairs(list) do
      if obs.obs_sceneitem_is_group(item) then
        walk(obs.obs_sceneitem_group_enum_items(item), map_of(obs.obs_sceneitem_get_draw_transform, item))
      elseif obs.obs_source_get_name(obs.obs_sceneitem_get_source(item)) == name then
        moves[#moves + 1] = hold(item, w, h, nw, nh, ovi.base_width, ovi.base_height, outer or IN_FRAME)
      end
    end
  end
  local scenes = obs.obs_frontend_get_scenes()
  if scenes == nil then
    return
  end
  for _, scene in ipairs(scenes) do
    walk(obs.obs_scene_enum_items(obs.obs_scene_from_source(scene)))
  end
  local program = program_scene()
  if program ~= nil then
    local scene = obs.obs_scene_from_source(program)
    if scene ~= nil then
      walk(obs.obs_scene_enum_items(scene))
    end
  end
  for _, move in ipairs(moves) do
    move()
  end
  for _, list in ipairs(lists) do
    obs.sceneitem_list_release(list)
  end
  if program ~= nil then
    obs.obs_source_release(program)
  end
  obs.source_list_release(scenes)
end

-- Adds a source to the scene on air (in Studio Mode to the preview). A TunaToast source that exists is added again
-- (the same source, not a copy), so a hotkey still reaches one page. A scene that has it is left alone. A source of that name which is not
-- our page, in this scene or anywhere in the collection, stops the button: nothing is added, scaled or created.
local function add_source(name, url, box)
  local wants_card = only_of(url) == "card"
  local current
  if obs.obs_frontend_preview_program_mode_active() then
    current = obs.obs_frontend_get_current_preview_scene()
  else
    current = obs.obs_frontend_get_current_scene()
  end
  if current == nil then
    return "Нет сцены: добавлять некуда."
  end
  local scene = obs.obs_scene_from_source(current)
  if scene == nil then
    obs.obs_source_release(current)
    return "Текущий источник не сцена: добавлять некуда."
  end
  local here = obs.obs_scene_find_source_recursive(scene, name) -- an item, borrowed from the scene or a group in it
  if here ~= nil then
    local text = is_ours(obs.obs_sceneitem_get_source(here), wants_card) and "«" .. name .. "» уже есть в этой сцене."
      or taken_by_other(name)
    obs.script_log(obs.LOG_INFO, text)
    obs.obs_source_release(current)
    return text
  end
  local source = obs.obs_get_source_by_name(name)
  if source ~= nil and not is_ours(source, wants_card) then
    obs.script_log(obs.LOG_INFO, taken_by_other(name))
    obs.obs_source_release(source)
    obs.obs_source_release(current)
    return taken_by_other(name)
  end
  -- the page is laid out for a short side of 1080: scale the source to the canvas, so the toast keeps its size on air
  local k, canvas_w, canvas_h = 1, 1920, 1080
  local ovi = obs.obs_video_info()
  if obs.obs_get_video_info(ovi) then
    k = math.min(ovi.base_width, ovi.base_height) / 1080
    canvas_w, canvas_h = ovi.base_width, ovi.base_height
  end
  local width, height = box.width, box.height
  if source ~= nil then -- the one from another scene keeps its own box
    local s = obs.obs_source_get_settings(source)
    width, height = obs.obs_data_get_int(s, "width"), obs.obs_data_get_int(s, "height")
    obs.obs_data_release(s)
    if width <= 0 or height <= 0 then
      width, height = box.width, box.height
    end
  else
    local s = obs.obs_data_create()
    obs.obs_data_set_string(s, "url", url)
    obs.obs_data_set_int(s, "width", width)
    obs.obs_data_set_int(s, "height", height)
    if not wants_card then -- the box we made: ours to resize while nobody else has
      obs.obs_data_set_int(s, "tunatoast_w", width)
      obs.obs_data_set_int(s, "tunatoast_h", height)
    end
    obs.obs_data_set_bool(s, "shutdown", false)            -- keep running when hidden: hotkeys and timers
    obs.obs_data_set_bool(s, "restart_when_active", false)
    source = obs.obs_source_create("browser_source", name, s, nil)
    obs.obs_data_release(s)
    if source == nil then
      obs.obs_source_release(current)
      return "Не получилось создать «" .. name .. "»: OBS отказал. Нужен модуль браузера (obs-browser)."
    end
  end
  local item = obs.obs_scene_add(scene, source)
  local added = item ~= nil
  if added then
    local scale = obs.vec2()
    scale.x = k
    scale.y = k
    obs.obs_sceneitem_set_scale(item, scale)
    local pos = obs.vec2() -- a start: at the right wall, the toast at the bottom and the card at the top
    pos.x = canvas_w - width * k
    pos.y = box.top and 0 or canvas_h - height * k
    obs.obs_sceneitem_set_pos(item, pos)
  end
  obs.obs_source_release(source)
  obs.obs_source_release(current)
  return added and "«" .. name .. "» добавлен в сцену: перетащите его мышью на место." or "Не получилось добавить «" .. name .. "».", added
end

-- the line above the buttons: what the last press did, or why nothing will work
local NO_SERVER = "Сервер TunaToast не отвечает. Подождите 15 секунд и нажмите ещё раз. Если не помогло, "
  .. "запустите start.cmd из папки TunaToast: в его окне будет причина."
local STARTING = "Сервер запускается, это несколько секунд."
-- OBS redraws this line only after a press, so what it says while the server starts must stay true later
local GO_ON = " Эта строка сама не обновится: просто нажмите «Добавить тост в сцену»."
local OUTDATED = "Работает сервер прежней версии. Закройте OBS и окно start.cmd, если оно открыто, и запустите OBS снова."
-- what the server wrote before it quit, if it did so since this script was loaded
local function failure()
  local text = read_file(appdata() .. "/obs-studio/tunatoast/server-error.log") or ""
  local at, reason
  for stamp, line in text:gmatch("(%d%d%d%d%-%d%d%-%d%d %d%d:%d%d:%d%d) ([^\r\n]+)") do
    at, reason = stamp, line
  end
  return at and at >= os.date("%Y-%m-%d %H:%M:%S", started) and reason or nil
end
-- a start can take 15 s waiting for the port: no word of a failure before that has passed
local function no_server()
  local reason = failure()
  if reason then
    return "Сервер TunaToast не запустился. " .. reason
  end
  return os.time() - started < 20 and STARTING or NO_SERVER
end
if TUNATOAST_TEST then
  TUNATOAST_TEST.no_server = no_server
end
-- why nothing can come of a button now; nil when the server is there. In sys: a test puts its own in
function sys.trouble()
  return IS_WINDOWS and not server_alive() and no_server() or nil
end
-- Files replaced while OBS was open: the server is still the one that was started before. It writes its version behind the count
local function outdated()
  local running = (read_file(appdata() .. "/obs-studio/tunatoast/alive.txt") or ""):match("^%d+ %d+ %d+ ([%d.]+)")
  local here = (read_file(script_path() .. "app/server.ps1") or ""):match("%$Version = '([%d.]+)'")
  return running and here and running ~= here
end
if TUNATOAST_TEST then
  TUNATOAST_TEST.outdated = outdated
end
local function status_text()
  if not IS_WINDOWS then
    return "Сервер есть только для Windows."
  end
  local trouble = sys.trouble()
  if trouble then
    return trouble == STARTING and trouble .. GO_ON or trouble
  end
  return outdated() and OUTDATED or "Сервер работает."
end

local function say(props, text)
  local line = obs.obs_properties_get(props, "status")
  if line ~= nil then
    obs.obs_property_set_description(line, text)
  end
  return true -- redraw the window
end

-- A toast source follows while its box is the one that was made for it; a box set by hand is left alone
local function fit_boxes()
  local size, width = saved_look()
  if not size then
    return
  end
  local sources = obs.obs_enum_sources()
  if sources == nil then
    return
  end
  for _, source in ipairs(sources) do
    if is_ours(source, false) then
      local s = obs.obs_source_get_settings(source)
      local w, h = obs.obs_data_get_int(s, "width"), obs.obs_data_get_int(s, "height")
      local mine_w, mine_h = obs.obs_data_get_int(s, "tunatoast_w"), obs.obs_data_get_int(s, "tunatoast_h")
      local old = obs.obs_data_get_bool(s, "tunatoast_old")
      if mine_w == 0 then -- added before the box was remembered, or by hand: ours only at a size we hand out
        old = w == OLD_TOAST_BOX.width and h == OLD_TOAST_BOX.height
        local now_w, now_h = box_of(TOAST_BOX, size, width) -- dragged out of the editor: made for the «Размер» of now
        if old or (w == TOAST_BOX.width and h == TOAST_BOX.height) then
          mine_w, mine_h = w, h
        elseif w == now_w and h == now_h then
          mine_w, mine_h = w, h
          obs.obs_data_set_int(s, "tunatoast_w", w) -- remembered at once: the next «Размер» gives another pair
          obs.obs_data_set_int(s, "tunatoast_h", h)
        end
      end
      if w == mine_w and h == mine_h then
        local nw, nh = box_of(old and OLD_TOAST_BOX or TOAST_BOX, size, width)
        if nw ~= w or nh ~= h then
          hold_everywhere(obs.obs_source_get_name(source), w, h, nw, nh)
          obs.obs_data_set_int(s, "width", nw)
          obs.obs_data_set_int(s, "height", nh)
          obs.obs_data_set_int(s, "tunatoast_w", nw)
          obs.obs_data_set_int(s, "tunatoast_h", nh)
          obs.obs_data_set_bool(s, "tunatoast_old", old)
          obs.obs_source_update(source, s)
        end
      end
      obs.obs_data_release(s)
    end
  end
  obs.source_list_release(sources)
end

-- The page takes a new «Размер» within half a second: the box must not wait for the 2 s tick, or the plate is cut off till then.
-- The server marks every save in saved.txt. Not settings.json eight times a second: it can hold pictures, and the server
-- cannot replace a file that is open here
local LOOK_MS = 120
local seen_save
local function follow_save()
  local mark = read_file(appdata() .. "/obs-studio/tunatoast/saved.txt")
  if mark and mark ~= seen_save then
    seen_save = mark
    fit_boxes()
  end
end

local function open_settings(props)
  local trouble = sys.trouble()
  if trouble then
    return say(props, trouble)
  end
  shell_open(BASE .. "/", nil, 1)
  return false
end

-- one id per press; OBS 28 to 29.0 gets it through the file. Returns how many sources were told
local function press(cmd, extra)
  presses = presses + 1
  local id = started .. "-" .. presses
  local told = send(COMMAND_EVENT, string.format('{"cmd":"%s","id":"%s"%s}', cmd, id, extra or ""))
  if told > 0 and not direct then
    queued[#queued + 1] = string.format('{"n":%.0f,"cmd":"%s","id":"%s","t":%.0f%s}', started * 1000 + presses, cmd, id, now_ms(), extra or "")
    if #queued > 8 then
      table.remove(queued, 1)
    end
    relay()
  end
  return told
end

-- is there a toast source at all, and is one on screen here: the current scene or the Studio Mode preview,
-- nested scenes, groups and the «eye» taken into account
local function has_toast()
  local sources, found, showing = obs.obs_enum_sources(), false, false
  if sources == nil then
    return false, false
  end
  for _, source in ipairs(sources) do
    if is_toast(source) and only_of(url_of(source)) ~= "card" then
      found, showing = true, showing or obs.obs_source_showing(source)
    end
  end
  obs.source_list_release(sources)
  return found, showing
end

-- is anything being sent out or recorded
local function on_air()
  return obs.obs_frontend_streaming_active() or obs.obs_frontend_recording_active()
    or obs.obs_frontend_virtualcam_active() or obs.obs_frontend_replay_buffer_active()
end

-- the toast as it will look, to set the source up without waiting for a track. Off air it enters three times
-- ("again"): once is easy to miss behind the script window. Returns whether viewers can see it
local function run_sample()
  send_state()
  local out = on_air()
  press("toast.sample", out and "" or ',"again":true')
  return out
end

local function show_sample(props)
  local found, showing = has_toast()
  if not found then
    return say(props, "Тоста в OBS пока нет: сначала нажмите «Добавить тост в сцену».")
  end
  local trouble = sys.trouble()
  if trouble then
    return say(props, trouble)
  end
  local out = run_sample()
  if not showing then
    return say(props, "Тоста не видно: его нет в этой сцене или источник скрыт (значок «глаз»).")
  end
  return say(props, out and "Пример показан один раз: идёт эфир или запись. Если музыка играет, его увидят зрители, а без трека в эфире примера нет."
    or "Пример: тост появится три раза и постоит 15 секунд.")
end

-- a source just made needs a moment to load its page before it can hear
local function sample_later()
  obs.remove_current_callback()
  if not on_air() then
    run_sample()
  end
end

local function add_to_scene(props)
  local size, plate = saved_look()
  local width, height = box_of(TOAST_BOX, size or 1, plate or 430)
  local text, added = add_source(SOURCE_NAME, BASE .. "/toast.html?only=toast", { width = width, height = height, top = false })
  send_state()
  local trouble = sys.trouble()
  if added and not on_air() then -- never unasked in front of viewers
    obs.timer_add(sample_later, 3000)
    text = text .. " " .. (trouble or "Сейчас он покажется для примера.")
  elseif trouble then
    text = text .. " " .. trouble
  end
  return say(props, text)
end

-- a card without a link shows an example code for a while: there is something to put in place
local function card_sample_later()
  obs.remove_current_callback()
  if not on_air() then
    send_state()
    press("card.sample")
  end
end

-- the QR card is a source of its own, moved and scaled apart from the toast
local function add_card_to_scene(props)
  local text, added = add_source(SOURCE_NAME .. " QR", BASE .. "/toast.html?only=card", CARD_BOX)
  send_state()
  if added then
    text = text .. " Ссылку для QR впишите в настройках: без неё карточки в эфире нет."
  end
  local trouble = sys.trouble()
  if added and not on_air() then
    obs.timer_add(card_sample_later, 3000)
    text = text .. " " .. (trouble or "Сейчас карточка покажется для примера.")
  elseif trouble then
    text = text .. " " .. trouble
  end
  return say(props, text)
end

local function tick()
  send_state()
  fit_boxes()
  watch_start()
  watch_server()
end

-- ---------------------------------------------------------------- OBS script interface
function script_description()
  local start = IS_WINDOWS and "Сервер TunaToast запускается сам вместе с OBS, окно не нужно.<br>"
    or "<b>Не Windows:</b> сервер TunaToast пока есть только для Windows.<br>"
  -- the path goes in double quotes: a Windows path cannot hold them, an apostrophe it can
  return '<img src="' .. script_path() .. 'app/img/logo-full.svg" width="48" height="48"><br>'
    .. "<b>TunaToast: «Сейчас играет»</b><br>" .. start
    .. "1. Нажмите <b>«Добавить тост в сцену»</b> и перетащите источник мышью, куда нужно.<br>"
    .. "2. <b>«Показать тост для примера»</b> ещё раз покажет, как и где он появляется.<br>"
    .. "3. Нажмите <b>«Открыть настройки»</b>, выберите вид и нажмите там <b>«Применить в OBS»</b>.<br>"
    .. "4. Пульт внутри OBS: меню <b>«Док-панели» → «Пользовательские док-панели браузера»</b>, адрес возьмите из поля внизу."
end

function script_properties()
  local props = obs.obs_properties_create()
  obs.obs_properties_add_text(props, "status", status_text(), obs.OBS_TEXT_INFO)
  obs.obs_properties_add_button(props, "add", "Добавить тост в сцену", add_to_scene)
  obs.obs_properties_add_button(props, "sample", "Показать тост для примера", show_sample)
  local open = obs.obs_properties_add_button(props, "open", "Открыть настройки", open_settings)
  obs.obs_property_set_long_description(open, "Горячие клавиши: Настройки → Горячие клавиши, поиск «TunaToast».")
  obs.obs_properties_add_button(props, "addcard", "Добавить QR-карточку в сцену", add_card_to_scene)
  -- a field and not a line of text: from here the address can be copied
  local dock = obs.obs_properties_add_text(props, "dock", "Адрес пульта", obs.OBS_TEXT_DEFAULT)
  obs.obs_property_set_long_description(dock, "Пульт внутри OBS: Док-панели → Пользовательские док-панели браузера. Вставьте этот адрес в столбец URL.")
  return props
end

function script_defaults(settings)
  obs.obs_data_set_default_string(settings, "dock", BASE .. "/dock")
end

function script_load(settings)
  boot_pid = heartbeat_pid() or false -- the file of an earlier run, if any: a different process in it is the new server
  start_server()
  for _, entry in ipairs(COMMANDS) do
    local id, name, cmd = entry[1], entry[2], entry[3]
    local hotkey_id = obs.obs_hotkey_register_frontend(id, name, function(pressed)
      if not pressed then
        return
      end
      if press(cmd) == 0 then
        obs.script_log(obs.LOG_INFO, "клавиша ничего не сделала: в OBS нет источника с тостом")
      end
    end)
    hotkey_ids[id] = hotkey_id
    local saved = obs.obs_data_get_array(settings, id)
    obs.obs_hotkey_load(hotkey_id, saved)
    obs.obs_data_array_release(saved)
  end
  obs.timer_add(tick, STATE_MS)
  obs.timer_add(follow, FOLLOW_MS)
  obs.timer_add(follow_save, LOOK_MS)
end

function script_unload()
  -- no timer_remove here: OBS 28.0 crashes in it on closing, and OBS drops a script's timers itself
  if suspect then
    sys.drop(suspect.q)
    sys.close(suspect.h)
    suspect = nil
  end
  -- OBS drops a script's hotkeys when it unloads; obs_hotkey_unregister in Lua wants the callback, not an id
end

function script_save(settings)
  for id, hotkey_id in pairs(hotkey_ids) do
    local saved = obs.obs_hotkey_save(hotkey_id)
    obs.obs_data_set_array(settings, id, saved)
    obs.obs_data_array_release(saved)
  end
end
