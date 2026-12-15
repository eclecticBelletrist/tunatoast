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
obs.obs_source_create = function(_, name, s) local src = { name = name, settings = s, updates = 0 }; table.insert(sources, src); return src end
obs.obs_source_release = function() end
obs.obs_source_update = function(src) src.updates = src.updates + 1 end
obs.obs_source_get_settings = function(src) return src.settings end
obs.obs_source_get_unversioned_id = function() return "browser_source" end
obs.obs_enum_sources = function() return sources end
obs.source_list_release = function() end
obs.obs_scene_add = function(_, src) local i = { source = src }; table.insert(items, i); return i end
obs.obs_video_info = function() return {} end
obs.obs_get_video_info = function(o) o.base_width, o.base_height = canvas[1], canvas[2]; return true end
obs.vec2 = function() return {} end
obs.obs_sceneitem_set_scale = function(i, v) i.scale = v.x end
obs.script_log = function() end; obs.LOG_INFO = 0; obs.LOG_WARNING = 1
local buttons, timer = {}, nil
obs.obs_properties_create = function() return {} end
obs.obs_properties_add_button = function(_, id, _, fn) buttons[id] = fn end
local said = {}
obs.obs_properties_add_text = function(_, _, text) said.text = text end
obs.obs_properties_get = function() return said end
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
obs.obs_hotkey_load = function() end; obs.obs_data_array_release = function() end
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
check("a vertical canvas gets a vertical source at full scale", sources[1].settings.width == 1080 and sources[1].settings.height == 1920 and items[1].scale == 1)
local sent
obs.calldata_set_string = function(_, k, v) if k == "jsonString" then sent = v end end
timer()
check("without a card source the toast keeps its card", sources[1].settings.url == B and sent:find('"card":false', 1, true) ~= nil)
buttons.addcard(); timer()
check("a card source in the scene is told to the toast", sent:find('"card":true', 1, true) ~= nil)
check("the toast source keeps its address", sources[1].settings.url == B and sources[1].updates == 0)
items[2].visible = false; timer()
check("a hidden card source does not count", sent:find('"card":false', 1, true) ~= nil)
table.remove(items, 2); timer()
check("a scene without the card source keeps the card", sent:find('"card":false', 1, true) ~= nil)
sources[1].settings.url = B .. "?only=toast"; sources[1].settings.tunatoast_split = true; timer()
check("the old split is undone", sources[1].settings.url == B)
sources[1].settings.url = B .. "?only=toast"; timer()
check("an address set by hand is kept", sources[1].settings.url == B .. "?only=toast")
items, sources, canvas = {}, {}, { 1280, 720 }; buttons.add()
check("720p: a 1920x1080 source scaled down", sources[1].settings.width == 1920 and sources[1].settings.height == 1080 and math.abs(items[1].scale - 2 / 3) < 1e-9)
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
-- the card source inside a scene that is itself in the scene on air, or inside a group
local card = { name = "qr", settings = { url = B .. "?only=card" }, updates = 0 }
local inner = { name = "inner", settings = {}, updates = 0, items = { { source = card } } }
sources, items = { card, inner }, { { source = inner } }
obs.proc_handler_call = function() return true end
timer()
check("a card source in a nested scene counts", sent:find('"card":true', 1, true) ~= nil)
items[1].visible = false; timer()
check("but not in a hidden nested scene", sent:find('"card":false', 1, true) ~= nil)
items = { { source = { name = "group", settings = {} }, group = { items = { { source = card } } } } }; timer()
check("a card source in a group counts", sent:find('"card":true', 1, true) ~= nil)
check("where the page can be told directly nothing is written", written == nil)
-- OBS 28 to 29.0: no javascript_event, the server passes it on
obs.proc_handler_call = function() return false end
timer()
check("without javascript_event the state is written for the server", written and written.path:find("obs-studio/tunatoast/script.json", 1, true) and written.text:find('"state":{"v":1', 1, true))
press.tunatoast_play_next(true); press.tunatoast_play_next(false); press.tunatoast_show(true)
local n1, n2 = written.text:match('"cmds":%[{"n":(%d+),"cmd":"sp.next".-{"n":(%d+),"cmd":"toast.show"')
check("and so are the presses, numbered", n1 and tonumber(n2) == tonumber(n1) + 1)
for _ = 1, 20 do press.tunatoast_show(true) end
check("only the last 8 are kept", select(2, written.text:gsub('"cmd":', "")) == 8)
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
os.exit(fails == 0 and 0 or 1)
