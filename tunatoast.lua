--[[
TunaToast: the OBS side of the "now playing" toast.

Install: OBS > Tools (Сервис) > Scripts (Скрипты) > + > pick this file, in the TunaToast folder.
On Windows the script then starts the TunaToast server itself, hidden, and the server quits with OBS.
The buttons below the description add the toast to the current scene and open its settings.

Hotkeys (Settings > Hotkeys, search "TunaToast") send commands straight into every browser source whose
address contains "toast.html", through the browser source's own javascript_event call: no websocket,
password or network involved. Every two seconds the script also tells the page which scene is on air and
whether OBS is streaming or recording, so the toast can react to scenes and to going live.

Needs OBS 28 or newer.
]]

obs = obslua
local ffi = require("ffi")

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
  { "tunatoast_card_toggle", "TunaToast: карточка с QR, показать или спрятать", "card.toggle" },
  { "tunatoast_card_show", "TunaToast: карточка с QR, показать", "card.show" },
  { "tunatoast_card_hide", "TunaToast: карточка с QR, спрятать", "card.hide" },
  { "tunatoast_play_toggle", "TunaToast: Spotify, пауза или играть", "sp.toggle" },
  { "tunatoast_play_next", "TunaToast: Spotify, следующий трек", "sp.next" },
  { "tunatoast_play_prev", "TunaToast: Spotify, предыдущий трек", "sp.prev" },
  { "tunatoast_play_like", "TunaToast: Spotify, лайк (нужен Spicetify)", "sp.like" },
}

local hotkey_ids = {}
local presses = 0 -- with the start time: one id per press, so that two sources asking Spotify count once
local started = os.time()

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
    void* ShellExecuteW(void* hwnd, const wchar_t* op, const wchar_t* file, const wchar_t* params, const wchar_t* dir, int show);
  ]]
end

local function wide(s)
  local n = ffi.C.MultiByteToWideChar(65001, 0, s, -1, nil, 0)
  local buf = ffi.new("wchar_t[?]", n)
  ffi.C.MultiByteToWideChar(65001, 0, s, -1, buf, n)
  return buf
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
  local server = script_path() .. "server.ps1"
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

-- A hung server keeps its mutex. It counts in alive.txt every 5 s ("pid count"): a count that was seen to
-- move and then stands still for two looks in a row (60 s) means the process is stuck, so it is ended. One
-- still look is not enough: after the computer sleeps the first one can come before the server's turn.
local beat_pid, beat_count, moved, still = nil, nil, false, 0
local function server_stuck()
  local text = obs.os_quick_read_utf8_file(appdata() .. "/obs-studio/tunatoast/alive.txt") or ""
  local pid, count = text:match("^(%d+) (%d+)")
  if pid == nil then
    return nil
  end
  if pid ~= beat_pid then
    beat_pid, beat_count, moved, still = pid, count, false, 0
  elseif count ~= beat_count then
    beat_count, moved, still = count, true, 0
  elseif moved then
    still = still + 1
  end
  return still >= 2 and tonumber(pid) or nil
end

local function watch_server()
  checks = checks + 1
  if not IS_WINDOWS or checks % 15 ~= 0 then -- every 30 s: a start can take 15 s waiting for the port
    return
  end
  if server_alive() then
    restarts = 0
    local pid = server_stuck()
    if pid then
      local h = ffi.C.OpenProcess(1, 0, pid) -- PROCESS_TERMINATE
      if h ~= nil then
        obs.script_log(obs.LOG_WARNING, "сервер завис, останавливаю его")
        ffi.C.TerminateProcess(h, 1)
        ffi.C.CloseHandle(h)
        moved = false
      end -- the next look finds no mutex and starts it again
    end
  elseif restarts < 3 then
    restarts = restarts + 1
    obs.script_log(obs.LOG_WARNING, "сервер не отвечает, запускаю снова")
    start_server()
  end
end

-- ---------------------------------------------------------------- talking to the toast page
local function is_toast(source)
  if obs.obs_source_get_unversioned_id(source) ~= "browser_source" then
    return false
  end
  local settings = obs.obs_source_get_settings(source)
  local url = obs.obs_data_get_string(settings, "url")
  obs.obs_data_release(settings)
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
  local text = obs.os_quick_read_utf8_file(appdata() .. "/obs-studio/tunatoast/alive.txt") or ""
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
local function url_of(source)
  local settings = obs.obs_source_get_settings(source)
  local url = obs.obs_data_get_string(settings, "url")
  obs.obs_data_release(settings)
  return url
end

-- Where a scene shows the card alone (?only=card), the toast keeps its built-in card back, or the viewers
-- get two. The toast source is shared between scenes, so the page is told rather than its address changed.
local function has_card(scene, depth)
  local items, found = obs.obs_scene_enum_items(scene), false
  if items == nil then
    return false
  end
  for _, item in ipairs(items) do
    if not found and obs.obs_sceneitem_visible(item) then
      local source = obs.obs_sceneitem_get_source(item) -- borrowed from the item: not to be released
      local inner
      if obs.obs_sceneitem_is_group(item) then
        inner = obs.obs_sceneitem_group_get_scene(item)
      else
        inner = obs.obs_scene_from_source(source)
      end
      if inner ~= nil then
        found = depth < 8 and has_card(inner, depth + 1)
      else
        found = is_toast(source) and url_of(source):find("only=card", 1, true) ~= nil
      end
    end
  end
  obs.sceneitem_list_release(items)
  return found
end

local function send_state()
  local scene, card = "", false
  local current = obs.obs_frontend_get_current_scene()
  if current ~= nil then
    scene = obs.obs_source_get_name(current) or ""
    card = has_card(obs.obs_scene_from_source(current), 0)
    obs.obs_source_release(current)
  end
  state_json = string.format('{"v":1,"scene":%s,"streaming":%s,"recording":%s,"card":%s}', json_string(scene),
    tostring(obs.obs_frontend_streaming_active()), tostring(obs.obs_frontend_recording_active()), tostring(card))
  send(STATE_EVENT, state_json)
  if not direct then
    relay()
  end
end

-- versions before this one gave the toast source "?only=toast" for every scene: put our own change back
local function undo_split()
  local source = obs.obs_get_source_by_name(SOURCE_NAME)
  if source == nil then
    return
  end
  local settings = obs.obs_source_get_settings(source)
  if obs.obs_data_get_bool(settings, "tunatoast_split") and obs.obs_data_get_string(settings, "url") == BASE .. "/toast.html?only=toast" then
    obs.obs_data_set_string(settings, "url", BASE .. "/toast.html")
    obs.obs_data_set_bool(settings, "tunatoast_split", false)
    obs.obs_source_update(source, settings)
  end
  obs.obs_data_release(settings)
  obs.obs_source_release(source)
end

local function tick()
  send_state()
  undo_split() -- the scenes may load after the script
  watch_start()
  watch_server()
end

-- ---------------------------------------------------------------- buttons
-- Adds the toast to the scene on air (in Studio Mode to the preview), sized to the canvas. An existing TunaToast source is added again
-- (the same source, not a copy), so a hotkey still reaches one page. A scene that has it is left alone.
local function add_source(name, url)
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
  if obs.obs_scene_find_source(scene, name) ~= nil then
    obs.script_log(obs.LOG_INFO, name .. " уже есть в этой сцене, второй раз не добавляю")
    obs.obs_source_release(current)
    return "«" .. name .. "» уже есть в этой сцене."
  end
  -- the page is laid out for a short side of 1080: give the source the canvas's proportions at that
  -- size and scale it back, so a vertical canvas gets a vertical source and the corners stay corners
  local k, width, height = 1, 1920, 1080
  local ovi = obs.obs_video_info()
  if obs.obs_get_video_info(ovi) then
    k = math.min(ovi.base_width, ovi.base_height) / 1080
    width, height = math.floor(ovi.base_width / k + 0.5), math.floor(ovi.base_height / k + 0.5)
  end
  local source = obs.obs_get_source_by_name(name)
  if source == nil then
    local s = obs.obs_data_create()
    obs.obs_data_set_string(s, "url", url)
    obs.obs_data_set_int(s, "width", width)
    obs.obs_data_set_int(s, "height", height)
    obs.obs_data_set_bool(s, "shutdown", false)            -- keep running when hidden: hotkeys and timers
    obs.obs_data_set_bool(s, "restart_when_active", false)
    source = obs.obs_source_create("browser_source", name, s, nil)
    obs.obs_data_release(s)
  end
  local item = obs.obs_scene_add(scene, source)
  local added = item ~= nil
  if added then
    local scale = obs.vec2()
    scale.x = k
    scale.y = k
    obs.obs_sceneitem_set_scale(item, scale)
  end
  obs.obs_source_release(source)
  obs.obs_source_release(current)
  return added and "«" .. name .. "» добавлен в сцену." or "Не получилось добавить «" .. name .. "»."
end

-- the line above the buttons: what the last press did, or why nothing will work
local NO_SERVER = "Сервер TunaToast не отвечает. Подождите 15 секунд и нажмите ещё раз. Если не помогло, "
  .. "запустите start.cmd из папки TunaToast: в его окне будет причина."
local function status_text()
  if not IS_WINDOWS then
    return "Сервер есть только для Windows."
  end
  return server_alive() and "Сервер работает." or NO_SERVER
end

local function say(props, text)
  local line = obs.obs_properties_get(props, "status")
  if line ~= nil then
    obs.obs_property_set_description(line, text)
  end
  return true -- redraw the window
end

local function add_to_scene(props)
  local text = add_source(SOURCE_NAME, BASE .. "/toast.html")
  send_state()
  return say(props, text)
end

-- the QR card as a source of its own: it stays up while the source is on, and can be moved and scaled apart from the toast
local function add_card_to_scene(props)
  local text = add_source(SOURCE_NAME .. " QR", BASE .. "/toast.html?only=card")
  send_state()
  return say(props, text)
end

local function open_settings(props)
  if IS_WINDOWS and not server_alive() then
    return say(props, NO_SERVER)
  end
  shell_open(BASE .. "/", nil, 1)
  return false
end

-- ---------------------------------------------------------------- OBS script interface
function script_description()
  local start = IS_WINDOWS and "Сервер TunaToast запускается сам вместе с OBS, окно не нужно.<br>"
    or "<b>Не Windows:</b> сервер TunaToast пока есть только для Windows.<br>"
  return "<b>TunaToast: «Сейчас играет»</b><br>" .. start
    .. "1. Нажмите <b>«Добавить тост в сцену»</b>.<br>"
    .. "2. Нажмите <b>«Открыть настройки»</b>, выберите вид и нажмите там <b>«Применить в OBS»</b>.<br>"
    .. "Карточку с QR можно вынести отдельным источником: кнопка ниже.<br>"
    .. "Пульт внутри OBS: <b>Док-панели → Пользовательские док-панели браузера</b>, адрес <code>"
    .. BASE .. "/dock</code>.<br>"
    .. "Горячие клавиши: <b>Настройки → Горячие клавиши</b>, поиск «TunaToast». Сами они не назначены. "
    .. "Работают, пока источник с тостом добавлен в OBS."
end

function script_properties()
  local props = obs.obs_properties_create()
  obs.obs_properties_add_text(props, "status", status_text(), obs.OBS_TEXT_INFO)
  obs.obs_properties_add_button(props, "add", "Добавить тост в сцену", add_to_scene)
  obs.obs_properties_add_button(props, "addcard", "Добавить карточку QR отдельным источником", add_card_to_scene)
  obs.obs_properties_add_button(props, "open", "Открыть настройки", open_settings)
  return props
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
      presses = presses + 1
      local id = started .. "-" .. presses
      if send(COMMAND_EVENT, string.format('{"cmd":"%s","id":"%s"}', cmd, id)) == 0 then
        obs.script_log(obs.LOG_WARNING, "клавиша ничего не сделала: в OBS нет источника с тостом")
      elseif not direct then
        queued[#queued + 1] = string.format('{"n":%.0f,"cmd":"%s","id":"%s"}', started * 1000 + presses, cmd, id)
        if #queued > 8 then
          table.remove(queued, 1)
        end
        relay()
      end
    end)
    hotkey_ids[id] = hotkey_id
    local saved = obs.obs_data_get_array(settings, id)
    obs.obs_hotkey_load(hotkey_id, saved)
    obs.obs_data_array_release(saved)
  end
  obs.timer_add(tick, STATE_MS)
end

function script_unload()
  obs.timer_remove(tick)
  -- OBS drops a script's hotkeys when it unloads; obs_hotkey_unregister in Lua wants the callback, not an id
end

function script_save(settings)
  for id, hotkey_id in pairs(hotkey_ids) do
    local saved = obs.obs_hotkey_save(hotkey_id)
    obs.obs_data_set_array(settings, id, saved)
    obs.obs_data_array_release(saved)
  end
end
