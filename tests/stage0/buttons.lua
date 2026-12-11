-- runs tunatoast.lua against a fake obslua: the buttons and the 2 s tick. luajit tests/stage0/buttons.lua (from the root)
local sources, items, canvas = {}, {}, { 1080, 1920 }
local obs = {}
obs.obs_frontend_get_current_scene = function() return { scene = true } end
local studio, previewed = false, 0
obs.obs_frontend_preview_program_mode_active = function() return studio end
obs.obs_frontend_get_current_preview_scene = function() previewed = previewed + 1; return { scene = true } end
obs.obs_scene_from_source = function(s) return s end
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
obs.obs_source_get_name = function() return "Сцена" end
obs.obs_source_get_proc_handler = function() end
obs.calldata_create = function() return {} end
obs.calldata_set_string = function() end; obs.calldata_destroy = function() end; obs.proc_handler_call = function() end
obs.obs_frontend_streaming_active = function() return false end
obs.obs_frontend_recording_active = function() return false end
obs.timer_add = function(fn) timer = fn end
obs.obs_hotkey_register_frontend = function() return 1 end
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
check("without a card source the toast shows the card", sources[1].settings.url == B)
buttons.addcard()
check("a card source takes the card from the toast", sources[1].settings.url == B .. "?only=toast")
local updates = sources[1].updates; timer(); check("the tick leaves it alone", sources[1].updates == updates)
table.remove(sources, 2); timer()
check("a removed card source gives the card back", sources[1].settings.url == B)
sources[1].settings.url = B .. "?only=toast"; sources[1].settings.tunatoast_split = false; timer()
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
os.exit(fails == 0 and 0 or 1)
