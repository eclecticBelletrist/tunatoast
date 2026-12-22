-- runs tunatoast.lua against a fake obslua: the buttons and the 2 s tick. luajit tests/stage0/buttons.lua (from the root)
local sources, items, canvas = {}, {}, { 1080, 1920 }
local obs = {}
obs.obs_frontend_get_current_scene = function() return { scene = true } end
local studio, previewed = false, 0
obs.obs_frontend_preview_program_mode_active = function() return studio end
obs.obs_frontend_get_current_preview_scene = function() previewed = previewed + 1; return { scene = true } end
obs.obs_scene_from_source = function(s) if s.scene or s.items then return s end end
obs.obs_scene_enum_items = function(s) return s.items or items end
obs.sceneitem_list_release = function() end
obs.obs_sceneitem_get_source = function(i) return i.source end
obs.obs_sceneitem_is_group = function(i) return i.group ~= nil end
obs.obs_sceneitem_group_get_scene = function(i) return i.group end
local written
local alive = "11 3"
obs.os_quick_read_utf8_file = function() return alive end
obs.os_quick_write_utf8_file_safe = function(path, text) written = { path = path, text = text } return true end
obs.obs_scene_find_source = function(_, name) for _, i in ipairs(items) do if i.source.name == name then return i end end end
obs.obs_get_source_by_name = function(name) for _, s in ipairs(sources) do if s.name == name then return s end end end
obs.obs_data_create = function() return {} end
obs.obs_data_set_string = function(d, k, v) d[k] = v end
obs.obs_data_set_int = obs.obs_data_set_string; obs.obs_data_set_bool = obs.obs_data_set_string
obs.obs_data_get_string = function(d, k) return d[k] or "" end
obs.obs_data_get_bool = function(d, k) return d[k] == true end
obs.obs_data_release = function() end
local failCreate = false
obs.obs_source_create = function(_, name, s) if failCreate then return nil end local src = { name = name, settings = s, updates = 0 }; table.insert(sources, src); return src end
obs.obs_source_release = function() end
obs.obs_source_update = function(src) src.updates = src.updates + 1 end
obs.obs_source_get_settings = function(src) return src.settings end
obs.obs_source_get_unversioned_id = function(src) return src.id or "browser_source" end
obs.obs_enum_sources = function() return sources end
obs.source_list_release = function() end
obs.obs_scene_add = function(_, src) assert(src ~= nil, "obs_scene_add got nil"); local i = { source = src }; table.insert(items, i); return i end
obs.obs_video_info = function() return {} end
obs.obs_get_video_info = function(o) o.base_width, o.base_height = canvas[1], canvas[2]; return true end
obs.vec2 = function() return {} end
obs.obs_sceneitem_set_scale = function(i, v) i.scale = v.x end
obs.obs_sceneitem_set_pos = function(i, v) i.pos = { x = v.x, y = v.y } end
obs.script_log = function() end; obs.LOG_INFO = 0; obs.LOG_WARNING = 1
local buttons, timer = {}, nil
obs.obs_properties_create = function() return {} end
obs.obs_properties_add_button = function(_, id, _, fn) buttons[id] = fn end
local said = {}
obs.obs_properties_add_text = function(_, _, text) said.text = text end
obs.obs_properties_get = function() return said end
obs.obs_property_set_long_description = function() end
obs.obs_property_set_description = function(p, text) p.text = text end
obs.obs_source_get_name = function(s) return s.name or "Сцена" end
obs.obs_scene_find_source_recursive = obs.obs_scene_find_source
obs.obs_sceneitem_visible = function(i) return i.visible ~= false end
obs.obs_source_get_proc_handler = function() end
obs.calldata_create = function() return {} end
obs.calldata_set_string = function() end; obs.calldata_destroy = function() end; obs.proc_handler_call = function() return true end
obs.obs_frontend_streaming_active = function() return false end
obs.obs_frontend_recording_active = function() return false end
obs.timer_add = function(fn) timer = fn end
local press = {}
obs.obs_hotkey_register_frontend = function(id, _, fn) press[id] = fn return 1 end
obs.obs_data_get_array = function() return {} end
local saved_keys = {}
obs.obs_hotkey_save = function() return saved_keys end
obs.obs_data_array_count = function(a) return #a end
obs.obs_data_array_item = function(a, i) return a[i + 1] end
obs.obs_hotkey_load = function() end; obs.obs_data_array_release = function() end
TUNATOAST_TEST = {}
obslua = obs
script_path = function() return "./" end
os.execute = function() end
dofile("tunatoast.lua")
local fails = 0
local function check(name, ok) print((ok and "ok   " or "FAIL ") .. name); if not ok then fails = fails + 1 end end
script_load({}); script_properties()
local B = "http://127.0.0.1:8787/toast.html"
buttons.add(); buttons.add()
check("the toast is added once", #items == 1)
check("the second press says it is there already", said.text:find("уже есть", 1, true) ~= nil)
check("a small source of its own, full scale on a vertical canvas", sources[1].settings.width == 900 and sources[1].settings.height == 340 and items[1].scale == 1)
check("the toast starts at the bottom right", items[1].pos.x == 180 and items[1].pos.y == 1580)
local sent
obs.calldata_set_string = function(_, k, v) if k == "jsonString" then sent = v end end
timer()
check("the toast source shows the toast alone", sources[1].settings.url == B .. "?only=toast")
buttons.addcard(); timer()
check("the card source is a second one, at the top right", #items == 2 and sources[2].settings.url == B .. "?only=card" and sources[2].settings.width == 640 and sources[2].settings.height == 520 and items[2].pos.x == 440 and items[2].pos.y == 0)
check("the toast source is left as it was", sources[1].updates == 0)
items, sources, canvas = {}, {}, { 1280, 720 }; buttons.add()
check("720p: the same box scaled down", sources[1].settings.width == 900 and sources[1].settings.height == 340 and math.abs(items[1].scale - 2 / 3) < 1e-9)
check("720p: still inside the canvas", math.abs(items[1].pos.x - 680) < 1e-9 and math.abs(items[1].pos.y - (720 - 340 * 2 / 3)) < 1e-9)
studio, previewed = true, 0; items, sources = {}, {}; buttons.add()
check("Studio Mode: added to the preview scene", previewed == 1 and #items == 1)
studio = false
local told = 0
obs.proc_handler_call = function() told = told + 1 end
sources = {}
for _, url in ipairs({ B, "http://localhost:8787/toast.html?only=card", "https://widgets.example/toast.html", "http://127.0.0.1:8787.evil.example/toast.html" }) do
  table.insert(sources, { name = url, settings = { url = url }, updates = 0 })
end
timer()
check("only our own pages are told the scene", told == 2)
obs.proc_handler_call = function() return true end
timer()
check("where the page can be told directly nothing is written", written == nil)
-- OBS 28 to 29.0: no javascript_event, the server passes it on
obs.proc_handler_call = function() return false end
timer()
check("without javascript_event the state is written for the server", written and written.path:find("obs-studio/tunatoast/script.json", 1, true) and written.text:find('"state":{"v":1', 1, true))
saved_keys = { { key = "OBS_KEY_F9", control = true } }
timer()
check("the set hotkeys are told to the page", written.text:find('"toast.toggle":"Ctrl+F9"', 1, true) ~= nil)
saved_keys = {}
timer()
check("no hotkeys: an empty list", written.text:find('"keys":{}', 1, true) ~= nil)
press.tunatoast_play_next(true); press.tunatoast_play_next(false); press.tunatoast_show(true)
local n1, n2 = written.text:match('"cmds":%[{"n":(%d+),"cmd":"sp.next".-{"n":(%d+),"cmd":"toast.show"')
check("and so are the presses, numbered", n1 and tonumber(n2) == tonumber(n1) + 1)
local stamp = written.text:match('"toast.show"[^}]-"t":(%d+)')
check("every press carries the time it was made", stamp and math.abs(tonumber(stamp) - os.time() * 1000) < 5000)
for _ = 1, 20 do press.tunatoast_show(true) end
check("only the last 8 are kept", select(2, written.text:gsub('"cmd":', "")) == 8)

-- a source of the same name is reused only when it is our page; otherwise nothing is added, scaled or created
local function fresh() items, sources, studio, previewed, failCreate, canvas = {}, {}, false, 0, false, { 1080, 1920 }; said.text = nil end
local function refused(name, what)
  check(what .. ": nothing added", #items == 0)
  check(what .. ": the reason names the source", said.text and said.text:find(name, 1, true) and said.text:find("занят", 1, true) ~= nil)
end
fresh(); sources = { { name = "TunaToast", id = "image_source", settings = {} } }
buttons.add(); refused("TunaToast", "a picture of the same name in another scene"); check("and no source was created", #sources == 1)
fresh(); sources = { { name = "TunaToast", settings = { url = "https://example.invalid/" } } }
buttons.add(); refused("TunaToast", "a foreign browser of the same name"); check("it was not scaled", items[1] == nil)
fresh(); sources = { { name = "TunaToast", settings = { url = B .. "?only=card" } } }
buttons.add(); refused("TunaToast", "the toast name with the card page")
fresh(); sources = { { name = "TunaToast QR", settings = { url = B .. "?only=toast" } } }
buttons.addcard(); refused("TunaToast QR", "the card name with the toast page")
fresh(); sources = { { name = "TunaToast QR", settings = { url = B .. "?x=only=card" } } }
buttons.addcard(); refused("TunaToast QR", "the card name with a look-alike query")
fresh(); sources = { { name = "TunaToast", id = "image_source", settings = {} } }; items = { { source = sources[1] } }
buttons.add(); check("a foreign source of that name already in this scene is not called ours", said.text:find("занят", 1, true) ~= nil and not said.text:find("уже есть", 1, true) and items[1].scale == nil and #items == 1)
fresh(); studio = true; sources = { { name = "TunaToast", id = "image_source", settings = {} } }
buttons.add(); refused("TunaToast", "Studio Mode"); check("Studio Mode: the preview scene was the one looked at", previewed == 1)
fresh(); sources = { { name = "TunaToast", settings = { url = B }, updates = 0 } }
buttons.add(); check("our shared source from another scene is added", #items == 1 and #sources == 1 and items[1].source == sources[1] and items[1].scale == 1)
buttons.add(); check("pressed again: it is there already", #items == 1 and said.text:find("уже есть", 1, true) ~= nil)
fresh(); sources = { { name = "TunaToast", settings = { url = "http://localhost:8787/toast.html?only=toast" }, updates = 0 } }
buttons.add(); check("an address set by hand (own page, only=toast) is ours", #items == 1)
fresh(); sources = { { name = "TunaToast QR", settings = { url = B .. "?only=card" }, updates = 0 } }
buttons.addcard(); check("the card source is ours with only=card", #items == 1 and #sources == 1)
-- a page that plays fake tracks, or a local file that only remembers our address, is not our source
for _, q in ipairs({ "?demo", "?only=toast&demo=1", "?embed", "?%64emo" }) do
  fresh(); sources = { { name = "TunaToast", settings = { url = B .. q } } }
  buttons.add(); refused("TunaToast", "the toast page with " .. q)
  fresh(); sources = { { name = "TunaToast", settings = { url = B .. q } } }; items = { { source = sources[1] } }
  buttons.add(); check("already in the scene with " .. q .. ": called taken, the scene untouched", said.text:find("занят", 1, true) ~= nil and #items == 1 and items[1].scale == nil)
end
fresh(); sources = { { name = "TunaToast QR", settings = { url = B .. "?only=card&demo" } } }
buttons.addcard(); refused("TunaToast QR", "the card page with demo")
fresh(); sources = { { name = "TunaToast", settings = { url = B, is_local_file = true, local_file = "C:/x.html" } } }
buttons.add(); refused("TunaToast", "a local file that kept the toast address")
fresh(); sources = { { name = "TunaToast", settings = { url = B, is_local_file = false }, updates = 0 } }
buttons.add(); check("the plain toast page is still ours", #items == 1 and #sources == 1)
obs.proc_handler_call = function() return true end
local localCard = { name = "l", settings = { url = B .. "?only=card", is_local_file = true }, updates = 0 }
sources, items = { localCard }, { { source = localCard } }; sent = nil; timer()
check("a local file is not told the scene and is no card source", sent == nil)
fresh(); failCreate = true; buttons.add()
check("a refused creation adds nothing and says so", #items == 0 and said.text:find("Не получилось", 1, true) ~= nil)
failCreate = false
-- the server comes up after the page tried to open: the toast pages are reloaded once, only for a new server
local clicked = 0
obs.obs_source_properties = function() return {} end
obs.obs_properties_get = function(_, id) return id == "refreshnocache" and { refresh = true } or said end
obs.obs_property_button_clicked = function(p) if p.refresh then clicked = clicked + 1 end end
obs.obs_properties_destroy = function() end
sources = { { name = "toast", settings = { url = B }, updates = 0 } }
script_load({})
timer()
check("a server that was already up does not reload the page", clicked == 0)
alive = "22 1"; timer(); timer()
check("a new server reloads it once", clicked == 1)
-- a suspect server is ended only when it is surely ours and surely not answering. One handle from the first look to the kill,
-- and a request that is never waited for: the answer is looked at on the next ticks
local T = TUNATOAST_TEST
local ended, opened, closed, asked, dropped, born, answer, kills = {}, 0, 0, 0, 0, nil, false, true
T.sys.open = function(pid) if born == nil then return nil end opened = opened + 1 return { pid = pid } end
T.sys.close = function() closed = closed + 1 end
T.sys.created = function() return born or nil end
T.sys.ask = function() asked = asked + 1 return {} end
T.sys.answered = function() return answer end -- true, false, nil: nothing yet
T.sys.drop = function() dropped = dropped + 1 end
T.sys.terminate = function(h) ended[#ended + 1] = h.pid return kills end
local looks
local function verdict(created_in_file, made, answers)
  born, answer, looks = made, answers, 0
  local v = T.judge(11, created_in_file)
  while v == "asking" and looks < 20 do v, looks = T.look(), looks + 1 end
  return v
end
alive = "11 3 1700000000000"
check("a hung server of ours that does not answer is ended", verdict(1700000000000, 1700000000500, false) == "end" and ended[#ended] == 11)
check("silence is given a few ticks before it counts", verdict(1700000000000, 1700000000000, nil) == "end" and looks == 3)
born, answer = 1700000000000, nil
check("asking does not wait: the first call returns at once", T.judge(11, 1700000000000) == "asking" and T.look() == "asking")
alive = "11 4 1700000000000"; answer = false
check("a count that moved while asking means it lives", T.look() == "answers")
alive = "11 3 1700000000000"
check("a number handed out again (another process, another birth) is left alone", verdict(1700000000000, 1700003600000, false) == "other")
local before = asked
check("another program's process is not even asked", verdict(1700000000000, 1700003600000, true) == "other" and asked == before)
check("two seconds between the birth times are still the same process", verdict(1700000000000, 1700000002000, false) == "end")
check("more is another one", verdict(1700000000000, 1700000002001, false) == "other")
check("a live server that only failed to write its count is left alone", verdict(1700000000000, 1700000000000, true) == "answers")
check("an older server with no birth time in its file is left alone", verdict(nil, 1700000000000, false) == "unsure")
check("a process that cannot be opened is left alone", verdict(1700000000000, nil, false) == "unsure")
check("a process whose birth cannot be read is left alone", verdict(1700000000000, false, false) == "unsure")
local asking = T.sys.ask
T.sys.ask = function() return nil end
check("a request that could not be made is not taken for silence", verdict(1700000000000, 1700000000000, false) == "answers")
T.sys.ask = asking
kills = false
check("a kill that Windows refused is not reported as done", verdict(1700000000000, 1700000000000, false) == "failed")
kills = true
check("every handle and every request is given back", opened == closed and asked == dropped)
-- the file: pid, count, birth. A count that moved and then stood still twice makes a suspect
alive = "11 3 1700000000000"
local p0 = T.stuck(); alive = "11 4 1700000000000"; local p1 = T.stuck(); local p2 = T.stuck(); local p3, c3 = T.stuck()
check("the count must move first, then stand still twice", p0 == nil and p1 == nil and p2 == nil and p3 == 11 and c3 == 1700000000000)
alive = "22 7"; T.stuck(); local q = T.stuck()
check("an old file without a birth time is read too", q == nil)
alive = "11 3"
-- the script reads ?only= like the page (tests/stage0/only-urls.txt, the page's side is only.test.mjs)
for line in io.lines("tests/stage0/only-urls.txt") do
  local want, url = line:match("^([^\t#][^\t]*)\t(.+)$")
  if want then
    check("only= in " .. url:gsub("^http://127.0.0.1:8787/toast.html", "…"), (T.only_of(url) == "card") == (want == "card"))
  end
end
-- OBS 28.0 crashes inside timer_remove called from script_unload; OBS drops a script's timers itself
local removed = 0
obs.timer_remove = function() removed = removed + 1 end
script_unload()
check("unloading does not call timer_remove", removed == 0)
os.exit(fails == 0 and 0 or 1)
