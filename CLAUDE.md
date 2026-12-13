# CLAUDE.md

Personal portfolio styled after a game pause menu (Persona 3 Reload look).
Plain HTML/CSS/JS: no framework, no build step, no dependencies.

## Run

`py serve.py` → http://localhost:5173 (preview config: `.claude/launch.json`, name `portfolio`).
Never `py -m http.server`: it ignores HTTP Range requests, so videos can't seek and
the intro hand-off breaks. Never open as `file://`: canvas pixel reads get blocked.

## Files

- `js/content.js`: ALL user text, menu entries, links, playlist, media paths. Edit content here.
- `js/app.js`: stage fit, state machine (`title` → `intro` → `menu` ⇄ `screen`), input, wipes, intro.
- `js/screens.js`: one object per menu page (`init/render/count/hint/...`).
- `js/nameStrip.js`: draws the video AND the scrolling name onto `#bgcanvas` with a per-frame mask.
- `js/player.js`: music player (playlist, Fisher–Yates shuffle, volume drop-down).
- `js/audio.js`: Web Audio (`Sound`): synthesized SFX, song routing (`Song`), fallback synth music.
- `js/background.js`: WebGL water (title screen) + floating shards, `burst()`.
- `js/glass.js`: ABOUT's breakable photo glass (`Glass.smash` = crack, then shatter): crack web → clip-path shards.
  Photos live in `assets/about/`, listed per role in `content.js` (`photos: [{src, caption, pos?}]`).
  The frame is a polaroid with a SQUARE window (`.gv-window`), so phone photos are stored uncropped
  (short side ~1000 px) and `pos` (CSS object-position) picks what shows.
- `js/prefs.js`: `Prefs` display settings from SYSTEM (accent colors → `--red/--pink`, `html.calm`),
  saved as `displaySettings`. Loaded in `<head>` so the accent applies before first paint.
- `App.toast(text)`: short pop-up above the help text (`#toast`, outside `#screen` so redraws keep it).
- `css/style.css`: everything visual; tokens in `:root` (`--panel` = shared navy text panel).
- `LEARN.md`: the user's learning guide and challenges. `serve.py`: range-capable dev server.

## How the tricky parts work

- **Stage**: fixed 1600×900 design. `fitStage()` zooms it to COVER the window (capped by
  `MAX_ZOOM`) and slides it so his face (`FACE` = 265,650) keeps its 16:9 screen position.
  CSS vars: `--s` zoom, `--ox/--oy` offset, `--cl/--cr/--ct/--cb` stage px hidden per side,
  `--fit/--fx/--fy` shrink+centre `#screen` into the visible area.
  **Anything pinned to a window edge must add its side's crop var**, e.g. `right: calc(30px + var(--cr))`.
- **Video**: `assets/menu-loop.mp4` = seamless 20 s loop. `assets/menu-intro.mp4` = first 8 s of
  the source (white → splash → he drops in); it ends on the loop's 8.0 s frame, so the loop
  starts there. Title screen hides all video (`body.on-title`) so the drop-in is a surprise.
  Body classes: `has-video`, `on-title`, `intro-playing`, `vname-canvas`.
- **Name strip mask** (`buildMask`, once per video frame): "wall" = any channel < `WALL`,
  dilated 1 px → flood fill from the strip's left edge = "outside him" → also fill small white
  pockets ringed by saturated hair blue (`POCKET_*`; pockets touching the right edge stay) →
  grow over light anti-aliasing (`FRINGE`) → soft edge. The text is cut to that mask. Picture
  and text are drawn together from one copied frame so they never drift apart.
  Hot loop: typed arrays only, no per-pixel allocations. Keep ~60 fps.
- **Menu hover**: `listItemAt(ul, x, y)` hit-tests any tilted `.commands` list geometrically (undo
  the view's on-screen scale and the 9° tilt, use each item's resting row + its `--x`). Used by the
  main menu (`menuItemAt`) and SYSTEM. Their `li`s have `pointer-events: none`; don't go back to DOM hover.
- **Screen hook**: a screen may define `handle(action, st, ev)`; `act()` calls it first and stops if
  it returns true. ABOUT uses it so the glass animates without `renderScreen()` wiping it mid-flight
  (it calls `App.renderScreen()` / `App.updateHelp()` itself).
- **Audio**: starts only after the first key/click. Song gain = `LEVEL` (0.1) × slider
  (0..1, default 0.5, saved as `musicVolume`). Player keys P/N/B/H, ignored on the title.
- Italic gradient labels (`background-clip: text`) need padding + equal negative margin or
  the last letter gets clipped.

## Working with this user

- They are learning to code. Keep the friendly explanatory comments style, and explain
  changes in plain words (what was wrong, the fix, values they can tune).
- `🎯 YOUR TURN` stubs (Challenges 2–5 in screens.js, app.js, audio.js) are theirs:
  don't fill them in unless asked.
- Verify visual changes in the browser preview: menu AND title, and for layout changes
  several window shapes (e.g. 1280×640, 1280×800, 1024×768). Check console errors.
- Two laptops share this repo: `git pull` before starting, commit and `git push` when done.

## ⚠️ Copyright

The video, intro clip and `assets/music/color-your-night.mp3` are copyrighted game media.
The repo must stay **private**; never publish them (no public repo, artifact or deploy).
Swap in the user's own media before the site goes public.
