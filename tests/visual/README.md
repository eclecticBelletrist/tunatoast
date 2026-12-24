# TunaToast visual tests

Run from the project root on Linux with Node 22.4+ (WebSocket), Chromium and FFmpeg with libx264. Use a new output directory per run. Make sure the destination has room for both recordings and comparisons. The shell wrapper limits resource use with systemd. Without systemd, run the corresponding Node script directly (run.mjs, workflows.mjs or parity.mjs). Set FFMPEG if the binary is outside PATH.

## Check preview motion against the sources

```bash
bash tests/visual/run.sh --parity
```

`--part=1/2` and `--part=2/2` split the scenes into halves that can run side by side.

Every 40 ms, this compares both previews with the matching source pages. It checks geometry, opacity, visibility, clipping, idle transforms, QR background width and the top of the code. For staggered transitions it also checks the opacity and vertical offset of the cover and text. A mismatch prints the first differing sample in each affected scene and sets a nonzero exit code. No video is encoded.

Both sides are shown and hidden directly. The editor's replay button is not pressed: it works by a message and timers, and `tests/stage0/canvas.test.mjs` checks it.

## Record repeatable checkpoints

```bash
bash tests/visual/run.sh --out=/tmp/tt-before
bash tests/visual/run.sh --out=/tmp/tt-fixed --before=/tmp/tt-before
bash tests/visual/run.sh --out=/tmp/tt-optimized --before=/tmp/tt-fixed
```

Add --quick to every command for a smaller set covering the fall, two QR reveals, the flip and the glint. Keep the test, OS, browser version, fonts and scale fixed. If the test changes, capture the baseline again. The fixture seeks CSS transitions and animations directly. Revisit time control if motion moves to per-frame JavaScript.

- motion.mp4 shows a scaled 1440×900 editor on the left and two source pages on the right. A local fixture serves a fixed track, cover and bundled fonts independently of OBS and user settings.
- chapters.txt lists scene start times. In before-after.mp4 the previous version is above the current version. Report differences by scene and time within the scene.
- run.json stores the configuration, file hashes, timing and samples. Objects 0–3 are the editor toast, editor QR, source toast and source QR. Each row contains x, y, width, height, opacity, visibility, clip-path, inner transform, background width and QR top. Coordinates are CSS pixels local to each source.
- In changes.json, motion lists measurement changes by object and scene time, pixels compares JPEG frames before encoding and ui compares PNGs. Even a single changed pixel can trigger a difference. Review these results manually. Exit status zero means the capture completed.
- The PNG checkpoints cover simple mode, backgrounds, guides, actual size, expert mode, QR, toast, track selection, narrowing and restoring the window. Track position is fixed at 15 seconds and scrolling text starts at zero. DOM clicks bypass pointer hit testing. Check pointer and Tab behavior separately.

Exit lasts 360 ms. A 500 ms pause follows, as in the editor's replay. Entry starts at 860 ms and lasts 520 ms. Live use does not require this pause. The motion fixture disables track progress and fixes idle speed and repeat delay. Sampling every 40 ms can take longer than playback. Measure frame timing separately in OBS.

## Record the editor and dock

```bash
bash tests/visual/run.sh --workflows --out=/tmp/ui-before
bash tests/visual/run.sh --workflows --out=/tmp/ui-after --before=/tmp/ui-before
```

settings.mp4 covers templates, history, backgrounds, zoom, palette, track selection, QR search, width, saving and the journal. dock.mp4 covers track details, playback, toast and QR visibility, pinning and a missing acknowledgement. The browser intercepts commands and simulates playback and saves. The red circle marks the click.

Each matching JSON file gives the step start in video seconds, capture time in elapsedMs and the result in ok. A null result needs visual review. A false result sets a nonzero exit code. Comparison requires the same plan and browser version. In settings-compare.mp4 the baseline is above the new recording. In dock-compare.mp4 it is on the left. Check for overlaps, missing controls and incorrect state. Step lengths are normalized at 12 fps, so playback cannot establish latency or smoothness.

## Record in real time

```bash
node tests/visual/server.mjs 8799
```

Open either URL in a browser or a dedicated 1400×720 OBS Browser Source. For a remote server use a reverse SSH tunnel. Use only one fixture on this port.

```text
http://127.0.0.1:8799/visual.html?live
http://127.0.0.1:8799/visual.html?live&quick
```

Start recording the test scene, reload the page and stop recording at «Конец прогона». Reload to repeat. Close the test source and stop the server with Ctrl+C. Preparation time varies between scenes. Align recordings by the scene label and milliseconds shown at the top.

This scene renders the editor and both source pages together. To measure individual sources, alternate builds over multiple runs with identical OBS settings. Record the OBS version, frame rate, resolution and load. Check render and encoding skips, repeated frames during motion and an ordinary scene. Test Lua, real dock commands, Spotify and scene changes separately.
