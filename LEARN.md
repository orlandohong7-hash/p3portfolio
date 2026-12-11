# Learn by building: your underwater game-menu portfolio

This guide walks through how the site works, in the order that makes sense to learn it,
and gives you **challenges** to code yourself. Everything is plain HTML, CSS and JavaScript:
no frameworks, no build step. That way you can see every moving part.

---

## 0. Running it

Browsers block some features (like loading scripts in certain ways) when you just double-click
an HTML file, so run a tiny local web server from this folder:

```powershell
py serve.py
```

(`serve.py` is a small upgrade of Python's built-in `py -m http.server`: it also
answers "Range" requests, which browsers need to jump around inside a video.
Without them the intro can't hand off to the loop. See the comment in serve.py.)

Then open http://localhost:5173. After you edit a file, save it and refresh the page.

**Tool tip:** Open the browser DevTools (F12). The **Elements** tab lets you live-edit CSS,
and the **Console** tab shows errors. If something breaks, look there first.

---

## 1. The map: what each file does

| File | Concept | What it does |
|---|---|---|
| `index.html` | Structure | The layers: water canvas → shards canvas → UI stage |
| `css/style.css` | Styling and animation | Colors, the slanted menu, the selection wedge, layouts |
| `js/content.js` | Data | **Your info.** The only file you *need* to edit |
| `js/screens.js` | Rendering | Turns data into HTML for each screen |
| `js/app.js` | State and input | Keyboard/mouse, which screen is open, transitions |
| `js/background.js` | Graphics | WebGL water shader and floating shards |
| `js/audio.js` | Sound | Every sound effect and the music, synthesized live |

**Suggested reading order:** `content.js` → `index.html` → `style.css` (sections 1–4) →
`app.js` → `screens.js` → `audio.js` → `background.js`.

---

## 2. What I took from your video, and how each part was built

| In the video | How it's built here | Where |
|---|---|---|
| Cyan → deep-blue water, light ripples at the top | A WebGL fragment shader draws a gradient plus "caustics" | `background.js` → `FRAG` |
| Floating pink, cyan and white glass shards | 38 random polygons drifting on a 2D canvas | `background.js` → `makeShard` |
| Stacked, slanted, heavy italic commands | Barlow Condensed 900 italic, the list rotated `-7deg`, a per-item `--x` nudge | `style.css` §4 |
| Selected item: black text, white wedge, red stripe, pink edge | Three `clip-path: polygon()` shapes behind the text | `style.css` → `.w-pink/.w-white/.w-red` |
| Giant vertical word scrolling on the left | `writing-mode: vertical-rl` plus a looping `translateY` animation | `.vname` |
| Money box top-left | Reused as your status ("Open to work") | `.wallet` |
| Bottom-right help with a line and button hints | `.help`, updated by `setHelp()` | `app.js` |
| Circle wipe between screens | Web Animations API animating `clip-path: circle()` | `app.js` → `wipe()` |
| Item list, quest table, party bars, social cards, calendar, system | One render function per layout | `screens.js` |
| Short bright cursor blip (~1.4 kHz), rising confirm, swooshes | Oscillators plus filtered noise with fast envelopes | `audio.js` → `sfx` |
| Laid-back ~95 BPM groove, minor key, muffled | An original C♯-minor loop with a lookahead scheduler and a low-pass filter | `audio.js` → `Music` |

> The game's art, music and sound effects are copyrighted, so nothing is copied.
> The site recreates the *style* with original shapes and sounds. Put in your own photo
> (`portrait` in `content.js`) and it gets an automatic duotone filter to match.

---

## 3. Concepts to look for as you read

1. **Data vs. code.** `content.js` is just an object, and `screens.js` turns it into HTML.
   You can add a project without touching any logic.
2. **CSS variables.** `--cyan`, `--red` and the rest at the top of `style.css`. Change one and the whole site updates.
3. **A fixed design stage.** The UI is designed at 1600×900 and scaled with `transform: scale()`,
   the way game HUDs work. Every pixel number in the CSS can be read straight off a screenshot.
4. **clip-path.** Cuts any element into a shape: wedges, slanted bars, cards.
5. **State machine.** `state.mode` is `"title"`, `"menu"` or `"screen"`. Input changes state, then we re-render.
6. **Event delegation.** One listener on a parent handles clicks for every row, even rows created later.
7. **A shared interface.** Every screen object has `init/render/count/hint`, so `app.js` treats them all alike.
8. **Web Audio graph.** Sources → gain/filter → speakers. Envelopes (fast attack, decay) make "blips".
9. **Shaders.** A tiny program run for every pixel, every frame, on the GPU.

---

## 4. 🎯 Your challenges

Search the code for `🎯 YOUR TURN` to find each one. The site works before you solve them;
you'll just see the feature improve once you do. After each one, refresh and test.

### Challenge 1: Make it yours (easy, `js/content.js`)
Replace the placeholder name, roles, skills, projects and links with your real ones.
Then **add a new skill tab** called "Game Dev" with two items.
*You'll learn:* objects, arrays, and how data drives the UI.

### Challenge 2: Roman numerals (easy, `js/screens.js` → `toRoman`)
The Social Link cards should say I, II, III, IV… instead of 1, 2, 3, 4.
*You'll learn:* loops, arrays of pairs, building strings.
Test it in the Console: `toRoman(14)` should give `"XIV"`.

### Challenge 3: Number-key shortcuts (medium, `js/app.js`)
Pressing `1`–`8` on the main menu jumps to that item.
*You'll learn:* keyboard events, regular expressions, bounds checking.

### Challenge 4: Mouse-wheel navigation (medium, `js/app.js`)
Scrolling moves the selection. The tricky part is **throttling**: a trackpad fires dozens of events per flick.
*You'll learn:* timing with `Date.now()` and why throttling matters.

### Challenge 5: Design your own sound (harder, `js/audio.js` → `sfx.tab`)
Make the tab-switch sound your own using `tone()`, `noise()` and `bubbles()`.
*You'll learn:* oscillators, frequency, envelopes, layering sounds.

### Bonus challenges
- **CSS:** Change the selection wedge colors (`.w-white`, `.w-red`, `.w-pink`) to a red/black
  theme. Then try a different `polygon()` shape.
- **CSS:** Make the menu items wobble slightly while idle. Hint: a `@keyframes` with a tiny `rotate`.
- **JS:** Add a brand-new menu screen (for example "GALLERY"): add an entry to `CONTENT.menu`,
  then a matching object in `Screens`. Copy `social` as a starting point.
- **Shader:** In `background.js`, change the `top`/`mid`/`bot` colors in `FRAG` to make a sunset ocean.
- **Audio:** Change `BPM` or the `CHORDS` in the music and hear what happens.
- **Mobile:** The stage is 16:9, so phones in portrait get a small view. Design a portrait layout
  with a `@media (orientation: portrait)` block.

---

## 5. When you get stuck

- Check the **Console** (F12) for red errors. They tell you the file and line.
- Add `console.log(something)` to see a value while the code runs.
- Undo your last change and try a smaller step.
- Ask me. Paste the error or describe what you expected and what happened instead, and I'll help
  you find it. I'll explain the bug rather than just fixing it, unless you want the fix.
