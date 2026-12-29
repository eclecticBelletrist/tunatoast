<h1 align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="app/img/logo-wide-dark.svg">
  <img src="app/img/logo-wide.svg" alt="TunaToast" width="420">
</picture>
</h1>

<p align="center">Shows your viewers what is playing in your Spotify: title, artist and cover. For OBS on Windows.</p>

<p align="center"><b>English</b> · <a href="README.ru.md">Русский</a></p>

<p align="center">
  <picture>
    <source type="image/avif" srcset="docs/hero.avif">
    <img src="docs/hero.webp" width="800" alt="The OBS window. The TunaToast dock is pulled out of its panel next to the toast: “Next” is pressed three times, the toast is hidden and shown, the QR card comes out and goes">
  </picture>
</p>

<p align="center">The dock inside OBS skips the track, hides the toast and brings up the QR card.</p>

- Works with free Spotify. No Premium, no signing in through TunaToast, no developer keys.
- Needs Windows 10 or 11, OBS 28 or newer and the Spotify desktop app. The web player will not do.
- **The interface is in Russian only.** This page translates every button you need.
- Free, open source.

**[Install](#install)** · [Templates](#templates) · [QR card](#qr-card) · [Not working?](#not-working)

## Install

1. **Download the archive:** open the [latest release](https://github.com/eclecticBelletrist/tunatoast/releases/latest) and press `TunaToast-….zip` under “Assets”. You do not need “Source code”.
2. **Unblock it:** right-click the archive → Properties, tick “Unblock” at the bottom, press OK. No such box, skip this step.
3. **Extract the whole archive** to a permanent folder, for example `Documents\TunaToast`. Do not run it from inside the archive.
4. **Add the script:** in OBS open Tools → Scripts, press “+” and pick `tunatoast.lua` from that folder.
5. **Add the toast:** in the script window press “Добавить тост в сцену” (Add the toast to the scene). A sample shows up even when no music is playing.
6. **Put it in place:** drag the source to a corner of the frame.
7. **Play a track in Spotify.**

You should see: the toast comes when the track changes, stays for 6 seconds and leaves. While the track stays the same the screen is empty, and that is not a fault. You can change this under “Когда показывать” (When to show).

The TunaToast server starts with OBS, without a window, and closes with it.

<details>
<summary>What the sample does and how to choose the place</summary>

After “Добавить тост в сцену” the toast comes three times and stays for 15 seconds. “Показать тост для примера” (Show a sample) repeats that. If you move the source meanwhile, the toast comes once more, in its new place.

While you stream or record, adding the toast shows no sample, and the button shows it once. The virtual camera counts as being live.

TunaToast picks the side by the nearest edge of the frame. Put the source right against the edge, and a toast that slides in will come from behind it.

</details>

<details>
<summary>OBS 28 and 29.0</summary>

- OBS 28.0 does not load a script from a path with Cyrillic letters. Use a folder like `C:\TunaToast`.
- In OBS 28 to 29.0 hotkeys act with a delay of up to half a second.

</details>

<details>
<summary>Without the OBS script (Streamlabs Desktop, Meld)</summary>

TunaToast has not been tested in these programs. This way is for any program that has a browser source:

1. Run `start.cmd` and keep its window open.
2. Add a browser source with the address `http://127.0.0.1:8787/toast.html?only=toast`, size 640 × 260.
3. For the QR card add another one: `http://127.0.0.1:8787/toast.html?only=card`, size 640 × 520.
4. The settings are at `http://127.0.0.1:8787/`.

Windows may ask about `start.cmd` or say “Windows protected your PC”: the file is not signed. Press “Run”, or in the second case “More info → Run anyway”. If there is only “OK”, it is Smart App Control: close the window, tick “Unblock” in the properties of `start.cmd` and run it again.

There are no hotkeys in this mode: the OBS script registers them. The same goes for a scene collection without the script: every collection has its own list of scripts.

</details>

## Templates

There are 15 templates: Спокойный (Calm), Плеер (Player), Стекло (Glass), Без фона (No background), Строка (Line), Титры (Credits), В цвет обложки (Cover colour), Газета (Newspaper), Неон (Neon), Бунт (Riot), Комикс (Comic), Беллетрист (Belletrist), Матч (Match), Пиксели (Pixels), Код (Code).

<p align="center">
  <img src="docs/wall.webp" width="800" alt="The templates in rows: different colours, fonts, covers and progress bars">
</p>

## Changing the look

<p align="center">
  <picture>
    <source type="image/avif" srcset="docs/editor.avif">
    <img src="docs/editor.webp" width="720" alt="The TunaToast editor: templates are tried on, the Comic one is picked, the preview background and the fill colour are changed, “Apply in OBS” is pressed">
  </picture>
</p>

<p align="center">Pick a template, change the colour, press “Применить в OBS” (Apply in OBS).</p>

In the script window press “Открыть настройки” (Open settings): an editor with a live preview opens in your browser. Changes reach OBS after “Применить в OBS” (`Ctrl+S`), and nothing has to be restarted.

- **“Просто” (Simple):** template, side, when to show, size, cover, progress bar, fonts, colours and the QR card.
- **“Всё” (Everything):** all the other settings, search and folding sections.

<details>
<summary>Your own templates</summary>

- Hover over a template, and the preview shows it without applying.
- “Сохранить как шаблон” (Save as a template) puts your look under “Мои” (Mine). The “⋯” menu on its thumbnail updates, renames, exports or deletes it. A deletion can be undone while the template panel is open and nothing else has been done to the templates.
- Your own header text and uploaded pictures survive a change of template: the template decides whether there is a header or a picture and how it looks.
- “Экспорт” (Export) saves all your templates to one file. “Импорт” (Import) or dropping the file on the panel brings them back; a plain `settings.json` works too. Only settings the toast knows are taken from a file.
- The QR link, the card texts, scene names, your header text and your pictures are not exported.

</details>

<details>
<summary>When to show</summary>

| Option | What happens |
|---|---|
| Смена (Change) | comes when the track changes, then leaves |
| До обложки (To the cover) | then folds down to the cover and stays |
| Тускло (Dim) | then stays half-transparent |
| Всегда (Always) | stays while music plays |
| По клавише (By hotkey) | never comes by itself |

- Also: after a long pause, on a timer, halfway through a track of two minutes or longer, when the stream starts, when a scene goes live.
- It can stay away on quiet scenes and off air, and hide on pause.
- A quiet scene is written with its full name. `Game*` means every scene that starts with “Game”.
- Spotify ads are hidden: the box “Рекламу Spotify” (Spotify ads) under “Не показывать” (Do not show).
- “Если не успевает” (If there is not enough time) is for a long title that cannot scroll to its end: keep the toast longer (up to twice the set time), scroll faster or leave it as is.

</details>

<details>
<summary>Place, side and size</summary>

- **The side “Авто” (Auto)** follows the edge of the frame the source stands at, from scene to scene too. In a corner the toast slides in from the side. If the source is not at an edge, there is a short shift with a fade instead. A small drawing of the OBS frame next to the choice shows where the source is and which edge the toast comes from.
- A side chosen by hand is always obeyed. “Авто” is on in new installations; older settings keep their side. It needs the OBS script: without it the side is the right one.
- By default the toast is held to the same side of its source. In “Всё” the position and the side are set separately.
- **“Размер” (Size)** scales the whole toast (below 100% the title and artist stop shrinking at 12 px). After “Применить в OBS” the script resizes the source and keeps it at the same edges. It leaves a size you set by hand alone. Without the script change the width and height yourself: “Подключить” (Connect) shows them.
- **“Куда уходит” (Where it leaves)** in “Всё”: “Обратно” (Back) or “Дальше по ходу” (Onward), the same movement with a fade. The source does not need to be stretched for it.
- **“Плавность движения” (Smoothness)** in “Всё”: 30 frames a second (default) or 60. It is about scrolling text, the record, the wave and backgrounds. Coming and leaving are always smooth. 60 shows only if OBS runs at 60 too, and loads the computer more.

</details>

<details>
<summary>The preview</summary>

- The canvas shows the toast and the QR card: side by side, or one under the other if that makes them larger. Click either to replay its animation; “Повторить анимацию” (Replay) plays both, with `Shift` four times slower. The pause between leaving and coming is half a second in the preview.
- “Направляющие” (Guides) show the sources in the same proportions as in OBS (640 × 260 and 640 × 520), the size of the toast and the card, their place inside and where they come from. A dashed line shows leaving “onward”. Hold the space bar to hide the guides.
- “1:1” switches between the real size and fitting the window. If you crop or scale the source in OBS, the preview does not know: check in the scene.
- The preview background: graphite, light, checkerboard, a bright gradient or your own colour. The background, the guides and the buttons under the preview do not affect the stream.
- Among the samples are a long track, to check how text wraps, and an ad: it is shown even if ads are hidden on air.

</details>

<details>
<summary>Colours and editing</summary>

- Click a colour square for the palette: saturation and brightness, hue, HEX, the colours of the current style and up to 14 recent ones (kept in the browser). The eyedropper takes a colour from the screen if the browser can (Chrome, Edge, Brave).
- “Авто” for text turns it black or white when it blends into the fill, outline or backing.
- Undo and redo: `Ctrl+Z` and `Ctrl+Shift+Z`. If a value differs from the template, hovering shows an arrow that puts it back.
- Change numbers with the arrow keys (`Shift`: ×10) or by dragging the icon on the left.

</details>

## QR card

The QR code leads to your link, and with Spicetify also to the track, album or artist that is playing.

1. In the script window press “Добавить QR-карточку в сцену” (Add the QR card to the scene).
2. Enter your link in the settings. Until then the card does not show on air.

You should see: the card stays all the time. To make it leave, set “Висит” (Stays); to bring it back, set “Повторять каждые” (Repeat every).

<details>
<summary>When the card shows, its look and place</summary>

- If there is no link yet and you are off air, the card shows a sample code for 15 seconds after it is added.
- The card is hidden by a quiet scene, by “Вне эфира и записи” (Off air), and when the QR leads to Spotify but Spotify has given no link.
- To show the card only by hotkey or from the dock, set “Висит” and no repeat. With “всегда” (always) the card stays after it is first shown. Without a schedule, hiding such a card by hand lasts until the source reloads.
- “Только вместе с тостом” (Only with the toast): the card comes and leaves with the toast and has no schedule; “Висит” then only counts for showing it by hotkey or from the dock.
- Six looks: like the toast, ticket, sticker, no background, corners, capsule. Colours and fonts come from the toast unless you set your own. In a capsule with text the code is 60% of the chosen size.
- The side of the card also sets the edge it stands at. “Авто” takes it from the place of the source in the frame.
- With “Авто”, a card and a toast put in the same place share it: the card moves towards the middle while the toast is there, then returns. If both do not fit, the card hides while the toast is visible; if the toast is always there, the card stays where it is. A side chosen by hand turns this off.

</details>

## Control from OBS

- **Hotkeys:** Settings → Hotkeys, search for “TunaToast”. There are the toast (show, hide, toggle, pin), the card, pause, next and previous track, like. None is assigned at first. The Spotify keys work while OBS has a source with the toast. “Hide” lasts until the next track.
- **A dock inside OBS:** Docks → Custom Browser Docks, address `http://127.0.0.1:8787/dock`. You can copy it from the field “Адрес пульта” (Dock address) in the script window.

<details>
<summary>What the dock and the journal show</summary>

- The dock shows the track with its cover, buttons for Spotify, the toast and the card, pinning, and says why the toast or the card is visible or not. With Spicetify it also shows the next track, which never goes on air.
- A button changes as soon as it is pressed; “previous” and “next” glow until the track changes. The dock writes a message only when something fails.
- The gear opens the editor in a window of its own. Click the track title to read all of it. When the dock is low, ordinary messages are folded under “Состояние” (Status).
- “Показать тост” (Show the toast) in the dock and the hotkey show the toast once, for the time in the settings. If there is no track and you are off air, it carries a sample title.
- “Журнал” (Journal) in the settings shows the last 15 minutes. The downloaded file also has all errors and a count of ads since the server started.

</details>

## Spicetify (optional)

Without Spicetify TunaToast reads the track from Windows. If you have [Spicetify](https://spicetify.app), the extension takes the data straight from Spotify and adds:

- the exact position in the track;
- reliable detection of ads;
- a large cover;
- links to the track, album and artist for the QR code;
- liking a track by hotkey;
- the next track in the dock.

To install it, open the Marketplace tab in Spotify, find TunaToast and press Install. The extension updates itself. If there is no such tab, [install Marketplace](https://spicetify.app/docs/customization/marketplace).

<details>
<summary>Without Marketplace, and after Spotify updates</summary>

Put `tunatoast-spicetify.js` from the `spicetify` folder into the `Extensions` folder (inside the folder that `spicetify config-dir` opens) and run in PowerShell:

```
spicetify config extensions tunatoast-spicetify.js
spicetify apply
```

If Spicetify says it needs a backup, run `spicetify backup apply`. A copy installed by hand does not update itself: after updating TunaToast replace the file and run `spicetify apply` again. You do not need it together with the one from Marketplace.

Every Spotify update wipes the changes made by Spicetify. Start Spotify with `spicetify auto` (in the shortcut, instead of the path to Spotify): it applies Spicetify when needed. If Spicetify does not support your version of Spotify yet, TunaToast switches to Windows by itself; the QR links, liking and exact ad detection are gone until then.

</details>

## Data for bots

| Where | What it gives |
|---|---|
| `http://127.0.0.1:8787/api/song` | artist and title in one line, with Spicetify also the link |
| `http://127.0.0.1:8787/api/now` | the whole state as JSON |
| `%APPDATA%\obs-studio\tunatoast\now-playing.txt` | a file for a text source, updated when the track changes |

`/api/song` suits a `!song` command in bots on the same computer, such as Streamer.bot or Mix It Up. Cloud bots (Nightbot, StreamElements) cannot reach it.

## What it touches and what it cannot do

- It listens only on `127.0.0.1:8787`, that is, on this computer. It accepts changes of settings only from its own pages.
- It writes to `%APPDATA%\obs-studio\tunatoast`: settings, your templates and their backups, a font cache, `now-playing.txt`, the service files `saved.txt` and `script.json`, and `server-error.log` with the reason if the server crashed.
- There is no telemetry. The network is used in three cases: the open editor asks GitHub once a day for the number of the latest release; a font that is not bundled is downloaded from Google Fonts; the large cover with Spicetify comes from Spotify's servers. Every font in the editor's list is bundled.
- The interface is in Russian only. There is no macOS or Linux version, and no player other than Spotify is supported.
- There is one port per computer: two Windows users cannot run TunaToast at the same time.
- The project is not connected with the Tuna plugin for OBS or with Spotify.

## Not working?

Open the settings and press “Журнал” (Journal): it shows what the server found and why the toast is hidden. To collect everything into one file for the developer, press `F8` or “Сообщить” (Report) at the bottom of the editor: the archive goes to Downloads and is not sent anywhere by itself. “Открыть GitHub” (Open GitHub) then starts a message to the developer: drag the archive into it. You need a GitHub account, and everyone can see the message and the archive.

- **The toast is not visible.** It shows for a few seconds when the track changes. It is also hidden by a quiet scene, “Вне эфира и записи” (Off air), pause and ads: the dock and the journal say why.
- **“Spotify не найден” (Spotify not found).** Start the Spotify app (not the web player) and play any track.
- **Changes did not reach the stream.** Press “Применить в OBS”.
- **No QR card.** Add its source, enter the link and check “Висит” and “Повторять каждые”.
- **The settings do not open.** Wait 15 seconds and reload the page. If that does not help, open Tools → Scripts and select `tunatoast.lua`: the first line says whether the server is running, and if not, why. Without the script the reason is in the `start.cmd` window.
- **Nothing in another scene collection.** Add the script there too.

<details>
<summary>Rarer cases</summary>

- **The toast in OBS does not respond.** Check that the source is added and visible. In its properties turn off “Shutdown source when not visible”. If the card resets when scenes change, check “Refresh browser source when scene becomes active” too.
- **The dock opened with an error page.** The server was still starting: click the retry link on it.
- **A track appears only after 12 seconds.** The recording has no album name, and without Spicetify TunaToast waits to see whether it is an ad.
- **No cover.** Spotify does not always give one; TunaToast keeps trying for a minute.
- **The animation stutters under a game.** The graphics card is busy, and OBS has no time to draw frames. Run OBS as administrator: there will be fewer stutters, though some remain. The TunaToast server started from OBS then gets administrator rights too, and so do the scripts in the TunaToast folder: any program that can write to that folder gets the same rights.
- **The antivirus removed a file.** In Windows Security open “Virus & threat protection → Protection history”, pick the entry about a file from the TunaToast folder and restore it under “Actions”. Do this only if you downloaded the archive from this page. If the file does not come back, extract the archive again. You can [send a false detection to Microsoft](https://www.microsoft.com/en-us/wdsi/filesubmission). In another antivirus, look in its quarantine.
- **An old track stays in the text source.** The file is cleared when OBS closes normally. If the server is killed or its window is closed, the text stays until the next start.
- **An empty source that mentions a local file.** Untick “Local file” in the source properties and enter `http://127.0.0.1:8787/toast.html?only=toast` (for the card `?only=card`).
- **Port 8787 is taken.** If TunaToast is already running (from the OBS script and from `start.cmd` at once), one is enough. If another program holds the port, close it.

</details>

## Updating and removing

**Updating:** close OBS (and the `start.cmd` window), delete everything in the program folder and extract the new version there. Do not rename or move the folder: OBS remembers the path to `tunatoast.lua`. Your settings and templates stay, they are kept elsewhere.

<details>
<summary>Removing</summary>

1. Delete the TunaToast sources from your scenes, the dock from Custom Browser Docks and the script from Tools → Scripts.
2. If you installed the Spicetify extension, remove it in Marketplace. If you installed it by hand, run these commands and delete `tunatoast-spicetify.js` from the `Extensions` folder:

   ```
   spicetify config extensions tunatoast-spicetify.js-
   spicetify apply
   ```

3. Close OBS. Delete the program folder and `%APPDATA%\obs-studio\tunatoast`.

</details>

## Licenses and credits

TunaToast is under the GNU GPL, version 3 or any later version; the text is in [LICENSE](LICENSE).

- Reading Windows media sessions in `app/server.ps1` is based on the code of the plugin lingeriegoat/OBSSpotifyPlugin (GPL-2.0 or later).
- Fonts from Google Fonts are in `app/fonts` under their own licenses (SIL Open Font License 1.1 and Ubuntu Font Licence 1.0). Icons in `app/icons.js` come from Lucide (ISC), Tabler and Phosphor (MIT) and Material Symbols (Apache 2.0). License texts and authors: [app/fonts/LICENSES.md](app/fonts/LICENSES.md) and [app/licenses](app/licenses).
- The dock, the toast, the card and the editor in the pictures are recordings of the real programs; the OBS window around them is a screenshot. The landscape with the train, the camera moves and the pointer were added in editing.
- The tracks in the pictures and among the editor's samples are made-up parodies with pictures of their own.
