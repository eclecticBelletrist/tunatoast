-- runs tunatoast.lua against a fake obslua: the buttons and the 2 s tick. luajit tests/obs/buttons.lua (from the root)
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
local saved -- settings.json
local errors -- server-error.log
local mark -- saved.txt
local shipped -- app/server.ps1
obs.os_quick_read_utf8_file = function(path)
  if path:find("settings.json", 1, true) then return saved end
  if path:find("server-error.log", 1, true) then return errors end
  if path:find("saved.txt", 1, true) then return mark end
  if path:find("server.ps1", 1, true) then return shipped end
  return alive
end
obs.os_quick_write_utf8_file_safe = function(path, text) written = { path = path, text = text } return true end
obs.obs_scene_find_source = function(_, name) for _, i in ipairs(items) do if i.source.name == name then return i end end end
obs.obs_get_source_by_name = function(name) for _, s in ipairs(sources) do if s.name == name then return s end end end
obs.obs_data_create = function() return {} end
obs.obs_data_set_string = function(d, k, v) d[k] = v end
obs.obs_data_set_int = obs.obs_data_set_string; obs.obs_data_set_bool = obs.obs_data_set_string
obs.obs_data_get_string = function(d, k) return d[k] or "" end
obs.obs_data_get_bool = function(d, k) return d[k] == true end
obs.obs_data_get_int = function(d, k) return d[k] or 0 end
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
local loud, lines = 0, 0
obs.LOG_INFO = 300; obs.LOG_WARNING = 200; obs.script_log = function(level) lines = lines + 1; if level <= obs.LOG_WARNING then loud = loud + 1 end end
local buttons, timer = {}, nil
obs.obs_properties_create = function() return {} end
obs.obs_properties_add_button = function(_, id, _, fn) buttons[id] = fn end
local said = {}
obs.obs_properties_add_text = function(_, id, text) if id == "status" then said.text = text end end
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
obs.obs_frontend_virtualcam_active = function() return false end
obs.obs_frontend_replay_buffer_active = function() return false end
obs.obs_frontend_get_scenes = function() return { { scene = true } } end
obs.OBS_BOUNDS_NONE = 0
obs.obs_sceneitem_get_bounds_type = function(i) return i.bounds and 2 or 0 end
obs.obs_sceneitem_get_bounds = function(i, v) v.x, v.y = i.bounds.x, i.bounds.y end
obs.obs_sceneitem_set_bounds = function(i, v) i.bounds = { x = v.x, y = v.y } end
obs.obs_sceneitem_get_scale = function(i, v) v.x, v.y = i.scale or 1, i.scale or 1 end
obs.obs_sceneitem_get_rot = function(i) return i.rot or 0 end
obs.obs_sceneitem_get_pos = function(i, v) v.x, v.y = i.pos.x, i.pos.y end
obs.obs_sceneitem_get_alignment = function(i) return i.align or 5 end
obs.obs_sceneitem_group_enum_items = function(i) return i.group.items end
local later, follow, look
obs.timer_add = function(fn, ms) if ms == 3000 then later = fn elseif ms == 100 then follow = fn elseif ms == 120 then look = fn else timer = fn end end
-- an item's matrix is worked out from its place and size; «map» gives one directly: { xx, xy, yx, yy, tx, ty }
obs.matrix4 = function() return { x = {}, y = {}, t = {} } end
local function fill(m, v) m.x.x, m.x.y, m.y.x, m.y.y, m.t.x, m.t.y = v[1], v[2], v[3], v[4], v[5], v[6] end
obs.obs_source_get_width = function(s) return s.settings and s.settings.width or 0 end
obs.obs_sceneitem_get_box_transform = function(i, m)
  local s, k = i.source.settings, i.scale or 1
  fill(m, i.map or { (s.width or 0) * k, 0, 0, (s.height or 0) * k, i.pos and i.pos.x or 0, i.pos and i.pos.y or 0 })
end
obs.obs_sceneitem_get_draw_transform = function(i, m) fill(m, i.map or { 1, 0, 0, 1, 0, 0 }) end
obs.remove_current_callback = function() later = nil end
obs.obs_source_showing = function(src) return src.hidden ~= true end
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
check("a small source of its own, full scale on a vertical canvas", sources[1].settings.width == 640 and sources[1].settings.height == 260 and items[1].scale == 1)
check("the toast starts at the bottom right", items[1].pos.x == 440 and items[1].pos.y == 1660)
local sent
obs.calldata_set_string = function(_, k, v) if k == "jsonString" then sent = v end end
timer()
check("the toast source shows the toast alone", sources[1].settings.url == B .. "?only=toast")
buttons.addcard(); timer()
check("the card source is a second one, at the top right", #items == 2 and sources[2].settings.url == B .. "?only=card" and sources[2].settings.width == 640 and sources[2].settings.height == 520 and items[2].pos.x == 440 and items[2].pos.y == 0)
check("the toast source is left as it was", sources[1].updates == 0)
items, sources, canvas = {}, {}, { 1280, 720 }; buttons.add()
check("720p: the same box scaled down", sources[1].settings.width == 640 and sources[1].settings.height == 260 and math.abs(items[1].scale - 2 / 3) < 1e-9)
check("720p: still inside the canvas", math.abs(items[1].pos.x - (1280 - 640 * 2 / 3)) < 1e-9 and math.abs(items[1].pos.y - (720 - 260 * 2 / 3)) < 1e-9)

-- «Размер»: the box follows, the corner stays
local function added() items, sources, saved, canvas = {}, {}, nil, { 1920, 1080 }; buttons.add(); return sources[1].settings, items[1] end
local box, item = added(); saved = '{"size":1.5}'; look()
check("no mark from the server: the box waits for the tick", sources[1].updates == 0)
mark = "1 2"; look()
check("«Размер» saved: the box follows without waiting for the tick", box.width == 960 and sources[1].updates == 1)
saved = '{"size":2}'; look(); check("the same mark: settings.json is not opened", sources[1].updates == 1)
mark = "1 3"; look(); check("a new mark: followed again", box.width == 1280)
mark = nil
box, item = added()
timer()
check("no saved settings: the box is left alone", sources[1].updates == 0)
saved = '{"size":1.5,"width":400}'; timer(); timer()
check("a bigger size makes a bigger box, once", box.width == 960 and box.height == 390 and sources[1].updates == 1)
check("at the bottom right the corner stays", item.pos.x + 960 == 1920 and item.pos.y + 390 == 1080)
item.pos = { x = 0, y = 0 }; saved = '{"size":1,"width":760}'; timer()
check("a plate wider than the box widens it; at the top left it grows right and down", box.width == 860 and box.height == 260 and item.pos.x == 0 and item.pos.y == 0)
box.width = 1000; saved = '{"size":2}'; timer()
check("a box changed by hand is left alone", box.width == 1000 and box.height == 260)
saved = '{"size":'; box.width = 860; timer()
check("half a file changes nothing", box.width == 860)
sources = { { name = "TunaToast", settings = { url = "http://127.0.0.1:8787/toast.html?only=toast", width = 900, height = 340 }, updates = 0 } }
items = { { source = sources[1], pos = { x = 1020, y = 740 }, align = 5 } }
saved = '{"artistSize":14,"size":1.5}'; timer()
check("a box of an earlier version grows from its own measure", sources[1].settings.width == 1350 and sources[1].settings.height == 510 and items[1].pos.x == 570 and items[1].pos.y == 570)
added(); items[1].bounds = { x = 320, y = 130 }; items[1].pos = { x = 1600, y = 950 }
saved = '{"size":2}'; timer()
check("an item fitted into bounds: the bounds grow", items[1].bounds.x == 640 and items[1].bounds.y == 260 and items[1].pos.x == 1280 and items[1].pos.y == 820)
saved = '{"size":1.5}'; items, sources = {}, {}; buttons.add()
check("added after the size was chosen: the box is made for it", sources[1].settings.width == 960 and sources[1].settings.height == 390)
saved = nil

-- dragged out of the editor: the box of the current «Размер», nothing remembered about it yet
sources = { { name = "TunaToast", settings = { url = "http://127.0.0.1:8787/toast.html?only=toast", width = 960, height = 390 }, updates = 0 } }
items = { { source = sources[1], pos = { x = 960, y = 690 }, align = 5 } }
saved = '{"size":1.5}'; timer()
check("dragged in by hand at this «Размер»: taken as ours and remembered", sources[1].settings.tunatoast_w == 960 and sources[1].settings.tunatoast_h == 390 and sources[1].updates == 0)
saved = '{"size":1}'; timer()
check("and follows the next «Размер»", sources[1].settings.width == 640 and sources[1].settings.height == 260 and items[1].pos.x == 1280)
saved = nil

-- a source near the middle stays in the middle, not at its left edge
added(); items[1].pos = { x = 625, y = 820 }
saved = '{"size":1.5}'; timer()
check("a source near the middle grows both ways", items[1].pos.x == 465 and items[1].pos.y == 690)
-- in a group its place in the frame decides, not the one in the group: the item moves and OBS moves the group with it
added(); items[1].pos = { x = 0, y = 0 }
items = { { group = { items = { items[1] } }, source = { name = "g" }, map = { 1, 0, 0, 1, 1280, 820 } } }
saved = '{"size":1.5}'; timer()
check("in a group at the bottom right: it grows up and to the left", items[1].group.items[1].pos.x == -320 and items[1].group.items[1].pos.y == -130)
-- Studio Mode: the program shows a copy of the scene, its items move too
local program = {}
obs.obs_get_output_source = function() return { transition = true } end
obs.obs_transition_get_active_source = function() return { items = program } end
added(); program[1] = { source = sources[1], pos = { x = 1280, y = 820 }, align = 5 }
studio, saved = true, '{"size":1.5}'; timer()
check("Studio Mode: the copy on air keeps its corner", program[1].pos.x == 960 and program[1].pos.y == 690 and items[1].pos.x == 960)
added(); program = items
studio, saved = true, '{"size":1.5}'; timer()
check("Studio Mode without a copy: moved once", items[1].pos.x == 960 and items[1].pos.y == 690)
studio, saved = false, nil

-- where the toast stands, told to the page: the gaps to the edges of the frame, in the source's pixels
local cmds = {}
obs.calldata_set_string = function(_, k, v) if k == "jsonString" then cmds[#cmds + 1] = v end end
local function place(what, l, r, t, b, turned, w, h)
  follow()
  local want = string.format('"place":{"l":%d,"r":%d,"t":%d,"b":%d,"w":%d,"h":%d,"turned":%s}', l, r, t, b, w or 640, h or 260, tostring(turned or false))
  check(what, cmds[#cmds] ~= nil and cmds[#cmds]:find(want, 1, true) ~= nil)
end
added(); place("place: at the right and the bottom", 1280, 0, 820, 0)
local before = #cmds; follow()
check("place: nothing is sent while it stands still", #cmds == before)
items[1].pos = { x = -60, y = 400 }; place("place: out of the frame is below zero", -60, 1340, 400, 420)
items[1].pos, items[1].scale = { x = 1600, y = 950 }, 0.5; place("place: scaled, in the source's own pixels", 3200, 0, 1900, 0)
items[1].map = { 600, 200, -80, 240, 500, 300 }; place("place: rotated, no side is the frame's", 425, 830, 304, 344, true, 688, 445)
items[1].map = { -640, 0, 0, 260, 640, 0 }; place("place: mirrored", 0, 1280, 0, 820, true)
items[1].map = nil; items[1].scale = 1; items[1].pos = { x = 0, y = 0 }; items[2] = { source = sources[1], pos = { x = 1280, y = 0 } }
place("place: twice in one scene", 0, 1280, 0, 820, true)
items[2].visible = false; place("place: a hidden one does not count", 0, 1280, 0, 820)
local child = items[1]
items = { { group = { items = { child } }, source = { name = "g" }, map = { 1, 0, 0, 1, 1280, 820 } } }; place("place: inside a group", 1280, 0, 820, 0)
items = { { source = { name = "nested", items = { child } }, map = { 0.5, 0, 0, 0.5, 960, 0 } } }; place("place: inside a nested scene drawn at half size", 1920, 1280, 0, 1900)
items = {}; follow()
check("place: not in the scene", cmds[#cmds]:find('"place":null', 1, true) ~= nil)
-- the card's source is told beside it, each by its own size, wherever the other one is
added(); buttons.addcard(); items[1].pos = { x = 0, y = 820 }; items[2].pos, items[2].scale = { x = 1600, y = 0 }, 0.5; place("place: the toast, with the card in the scene", 0, 1280, 820, 0)
local function card_at(what, want) check(what, cmds[#cmds]:find('"cardPlace":' .. want, 1, true) ~= nil) end
card_at("place: and the card, scaled", '{"l":3200,"r":0,"t":0,"b":1640,"w":640,"h":520,"turned":false}')
items[1].visible = false; follow(); check("place: the card alone", cmds[#cmds]:find('"place":null,"cardPlace":{"l":3200', 1, true) ~= nil)
items[2].visible = false; follow(); card_at("place: neither", 'null')
-- Studio Mode: what is on air counts, not what is being edited; what is only in the preview counts when the program has none
added(); items[1].pos = { x = 0, y = 0 }; program = { { source = sources[1], pos = { x = 1280, y = 820 } } }; studio = true
place("place: Studio Mode, the program's", 1280, 0, 820, 0)
program = {}; place("place: Studio Mode, only in the preview", 0, 1280, 0, 820)
buttons.addcard(); program = { { source = sources[1], pos = { x = 1280, y = 820 } } }
place("place: Studio Mode, the toast is on air", 1280, 0, 820, 0); card_at("place: and the card only in the preview", '{"l":1280,"r":0,"t":0')
studio = false

-- the sample button
cmds = {}
sources, items = {}, {}; buttons.sample()
check("no toast source: the button says to add one", said.text:find("сначала", 1, true) ~= nil)
buttons.add(); cmds = {}; buttons.sample()
check("the sample is asked for, to enter again", cmds[#cmds]:find('"cmd":"toast.sample"', 1, true) and cmds[#cmds]:find('"again":true', 1, true))
sources[1].hidden = true; buttons.sample()
check("a toast that is not on screen here is not reported as shown", said.text:find("не видно", 1, true) ~= nil)
sources, items, cmds, later = {}, {}, {}, nil; buttons.add()
check("after adding, the sample waits for the page to load", #cmds == 0 or not cmds[#cmds]:find("toast.sample", 1, true))
later()
check("and then is asked for", cmds[#cmds]:find('"cmd":"toast.sample"', 1, true) ~= nil and later == nil)
later = nil; buttons.add()
check("a toast already there is not shown again by «Добавить»", later == nil)
sources, items, cmds, later = {}, {}, {}, nil; buttons.addcard()
check("the card: the button speaks of the link", said.text:find("Ссылку", 1, true) ~= nil and said.text:find("для примера", 1, true) ~= nil)
later(); check("and an example of the card is asked for", cmds[#cmds]:find('"cmd":"card.sample"', 1, true) ~= nil and later == nil)
later = nil; buttons.addcard(); check("a card already there: no example", later == nil)
obs.obs_frontend_streaming_active = function() return true end
buttons.sample()
local kept_sources, kept_items = sources, items
sources, items, later = {}, {}, nil; buttons.addcard()
check("on air: no example of the card", later == nil and not said.text:find("для примера", 1, true))
sources, items = kept_sources, kept_items; sources, items, cmds = {}, {}, {}; buttons.add(); buttons.sample()
check("on air: once, and the button says so", not cmds[#cmds]:find("again", 1, true) and said.text:find("эфир", 1, true) ~= nil)
sources, items, later = {}, {}, nil; buttons.add()
check("on air: nothing is shown unasked after adding", later == nil)
obs.obs_frontend_streaming_active = function() return false end
canvas = { 1280, 720 }
studio, previewed = true, 0; items, sources = {}, {}; buttons.add()
check("Studio Mode: added to the preview scene", previewed >= 1 and #items == 1)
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
buttons.sample()
check("off air the file asks for the sample to enter again", written.text:find('"cmd":"toast%.sample"[^}]-"again":true') ~= nil)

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
buttons.add(); refused("TunaToast", "Studio Mode"); check("Studio Mode: the preview scene was the one looked at", previewed >= 1)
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
alive = "33 1"
local early = 0
for _ = 1, 10 do if T.stuck() then early = early + 1 end end
check("a count that never moved: a new server gets 5 minutes, then it is a suspect", early == 0 and T.stuck() == 33)
-- the script reads ?only= like the page (tests/obs/only-urls.txt, the page's side is only.test.mjs)
for line in io.lines("tests/obs/only-urls.txt") do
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
-- why the server is not there, in the script window: only what it wrote since the script was loaded
local function stamp(ago) return os.date("%Y-%m-%d %H:%M:%S", os.time() - ago) end
errors = nil
check("no log: still starting", TUNATOAST_TEST.no_server():find("запускается", 1, true) ~= nil)
errors = stamp(3600) .. " старая причина\r\nplace\r\n"
check("a failure of an earlier run is not shown", not TUNATOAST_TEST.no_server():find("старая", 1, true))
errors = errors .. stamp(-1) .. " первая\r\nplace\r\n" .. stamp(-2) .. " порт занят\r\nAt server.ps1:1 char:1\r\n+ code\r\n"
local told = TUNATOAST_TEST.no_server()
check("the last reason is shown, without the place in the code", told:find("не запустился. порт занят", 1, true) ~= nil and not told:find("server.ps1", 1, true))
errors = nil
-- a server that is not there: the buttons say so and promise nothing
local real = T.sys.trouble
T.sys.trouble = function() return "Сервер молчит." end
items, sources, canvas = {}, {}, { 1920, 1080 }; buttons.add()
check("adding without a server: added, and the trouble is named", #items == 1 and said.text:find("добавлен", 1, true) ~= nil and said.text:find("Сервер молчит.", 1, true) ~= nil and not said.text:find("покажется", 1, true))
buttons.sample()
check("a sample without a server promises nothing", said.text == "Сервер молчит.")
buttons.addcard()
check("the card says it too", #items == 2 and said.text:find("Сервер молчит.", 1, true) ~= nil and not said.text:find("покажется", 1, true))
T.sys.trouble = real
-- files replaced while OBS was open
shipped = "$Version = '1.0.1'\n"
alive = "11 3 1700000000000 1.0.0"; check("a server of another version is noticed", T.outdated() == true)
alive = "11 3 1700000000000 1.0.1"; check("the same version is not", not T.outdated())
alive = "11 3 1700000000000"; check("nor a file without a version", not T.outdated())
shipped = nil
-- at a warning OBS opens its script log window over whatever is on screen
items, sources = {}, {}; press.tunatoast_show(true)
check("the log is written, and never as a warning", lines > 0 and loud == 0)
os.exit(fails == 0 and 0 or 1)
