/* =====================================================================
   app.js — the "brain": state, input, and transitions
   ---------------------------------------------------------------------
   The whole site is a tiny STATE MACHINE. At any moment we're in one
   mode:   "title"  →  "menu"  →  "screen"
   Input (keys, mouse) changes the state, then we re-draw what changed.
   That "state → render" loop is the same idea frameworks like React use.
   ===================================================================== */

const App = (() => {
  const $ = (id) => document.getElementById(id);

  const state = {
    mode: "title",
    menuIdx: 0,
    screenId: null,   // e.g. "projects"
    screen: null,     // that screen's own state ({ idx, tab, ... })
    busy: false,      // true while a transition animation plays (ignore input)
  };

  /* ---------- 1. Scale the 1600×900 stage to FILL the window ----------
     Screens come in many shapes (16:9, 16:10, a browser window minus its
     toolbars...). Shrinking the stage until it fits ("contain") leaves
     empty bars at the sides. Instead we grow it until it covers the whole
     window ("cover"), and part of it hangs off the edges.

     WHICH part hangs off is chosen around his FACE: we slide the stage so
     the face lands at the same fraction of the window it has in the
     original 16:9 frame (17% across, 72% down), as far as we can without
     uncovering an edge. So the face stays put on every window shape.

     Then CSS gets how many stage px are hidden on each side:
       --cl / --cr / --ct / --cb  (left, right, top, bottom)
     and adds them to anything pinned to that edge (title text, status box,
     hints, music player), so it moves inward and stays visible.
       --fit  shrinks the section pages so their whole 1600×900 layout fits
              in the visible part; --fx/--fy move them to its centre.
     MAX_ZOOM stops a very tall or narrow window from zooming in so far that
     most of the picture is lost; past that it shows bars again.          */
  const MAX_ZOOM = 1.35;
  const FACE = { x: 265, y: 650 };   // his face in stage px (measured on the video)
  function fitStage() {
    const w = innerWidth, h = innerHeight;
    const rw = w / 1600, rh = h / 900;
    const s = Math.min(Math.max(rw, rh), Math.min(rw, rh) * MAX_ZOOM);
    const sw = 1600 * s, sh = 900 * s;                        // stage size on screen
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    // Where the stage's top-left corner goes. If the stage is bigger than the
    // window that way, slide it so the face hits its target (but never so far
    // that the stage stops covering an edge). If smaller, just centre it.
    const ox = sw > w ? clamp((FACE.x / 1600) * w - FACE.x * s, w - sw, 0) : (w - sw) / 2;
    const oy = sh > h ? clamp((FACE.y / 900) * h - FACE.y * s, h - sh, 0) : (h - sh) / 2;
    const cl = Math.max(0, -ox / s), cr = Math.max(0, (ox + sw - w) / s);   // hidden stage px per side
    const ct = Math.max(0, -oy / s), cb = Math.max(0, (oy + sh - h) / s);
    const st = $("stage").style;
    st.setProperty("--s", s);
    st.setProperty("--ox", ox + "px");
    st.setProperty("--oy", oy + "px");
    for (const [k, v] of Object.entries({ cl, cr, ct, cb })) st.setProperty("--" + k, v + "px");
    st.setProperty("--fit", Math.min((1600 - cl - cr) / 1600, (900 - ct - cb) / 900));
    st.setProperty("--fx", (cl - cr) / 2 + "px");
    st.setProperty("--fy", (ct - cb) / 2 + "px");
    window.stageCrop = { x: cl, y: ct };                       // nameStrip.js reads this
    // Pin the background video to the stage's on-screen rectangle so it
    // scales and moves together with the menu (exactly like in the game).
    const r = $("stage").getBoundingClientRect();
    for (const id of ["bgvideo", "bgintro"]) {
      Object.assign($(id).style, {
        left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px",
      });
    }
  }

  /* ---------- 2. Portrait: your photo, or the built-in illustration --- */
  function portraitHTML() {
    if (CONTENT.portrait) return `<img src="${esc(CONTENT.portrait)}" alt="">`;
    // An original figure, drawn UPRIGHT inside <g>, then the whole group is
    // rotated 172° so it floats head-down like the clip's menu screen.
    // Drawing upright and rotating afterwards is much easier than drawing
    // upside-down! Colors: N = ink outline, C = cyan shade, H = hair.
    const N = "#0a145c", C = "#9af1ff", H = "#1650e6";
    return `
    <svg viewBox="0 0 640 980" aria-hidden="true">
      <g transform="rotate(172 320 490)" stroke-linejoin="round" stroke-linecap="round">
        <!-- body / coat -->
        <path d="M-40 1400 L-10 720 C 40 610 170 570 262 562 L 402 562 C 520 582 600 660 650 780 L 700 1400 Z" fill="#fff" stroke="${N}" stroke-width="5"/>
        <path d="M-10 720 C 40 640 120 600 200 585 L 170 1400 L -40 1400 Z" fill="${C}" opacity=".7"/>
        <path d="M120 800 C 140 900 130 1000 150 1100 M 560 760 C 540 880 560 980 540 1100" stroke="#3fc8ff" stroke-width="4" fill="none"/>
        <path d="M230 575 L 300 760 L 250 1000 M 434 575 L 364 760 L 414 1000" stroke="${N}" stroke-width="4" fill="none"/>
        <path d="M262 562 L 332 690 L 402 562 Z" fill="#e9fbff" stroke="${N}" stroke-width="4"/>
        <!-- neck -->
        <path d="M285 425 L 378 425 L 388 575 L 275 575 Z" fill="#fff" stroke="${N}" stroke-width="4"/>
        <path d="M285 425 L 320 440 L 315 575 L 275 575 Z" fill="${C}"/>
        <!-- head (scaled up 1.25× around its center so it reads at this size) -->
        <g transform="translate(330 300) scale(1.25) translate(-330 -300)">
        <ellipse cx="330" cy="300" rx="118" ry="142" fill="#fff" stroke="${N}" stroke-width="5"/>
        <path d="M214 300 C 215 400 270 440 330 442 C 265 410 236 360 232 290 Z" fill="${C}"/>
        <ellipse cx="268" cy="378" rx="17" ry="6" fill="#ff5fa2" opacity=".35"/>
        <ellipse cx="394" cy="378" rx="17" ry="6" fill="#ff5fa2" opacity=".35"/>
        <!-- eyes: white almond, cyan iris, dark pupil, tiny highlight, thick lash line -->
        <path d="M252 338 Q 285 318 318 336 Q 288 350 252 338 Z" fill="#fff"/>
        <circle cx="288" cy="337" r="12" fill="#2fb8ff"/><circle cx="288" cy="337" r="5.5" fill="${N}"/><circle cx="292" cy="333" r="3" fill="#fff"/>
        <path d="M247 336 Q 284 310 322 332" stroke="${N}" stroke-width="6" fill="none"/>
        <path d="M342 336 Q 375 318 408 338 Q 372 350 342 336 Z" fill="#fff"/>
        <circle cx="372" cy="337" r="12" fill="#2fb8ff"/><circle cx="372" cy="337" r="5.5" fill="${N}"/><circle cx="376" cy="333" r="3" fill="#fff"/>
        <path d="M338 332 Q 376 310 413 336" stroke="${N}" stroke-width="6" fill="none"/>
        <path d="M332 368 l -4 12 M 318 405 Q 332 411 346 404" stroke="${N}" stroke-width="3" fill="none"/>
        <!-- hair shadow on the forehead, so skin between the bangs isn't stark white -->
        <path d="M212 292 Q 330 226 450 292 L 450 322 Q 330 300 212 322 Z" fill="#4fb6ee"/>
        <!-- hair: one jagged shape, plus loose locks drifting in the water -->
        <path d="M200 200 L 120 140 L 196 270 Z M 468 215 L 548 160 L 472 290 Z M 230 140 L 190 70 L 270 120 Z" fill="${H}" stroke="${N}" stroke-width="4"/>
        <path d="M196 330 C 170 170 245 100 335 100 C 435 100 500 170 470 330 L 462 440 L 440 330 L 425 300 L 405 312 L 392 262 L 372 305 L 352 255 L 334 300 L 312 252 L 292 304 L 270 262 L 252 310 L 232 300 L 220 340 L 205 440 Z" fill="${H}" stroke="${N}" stroke-width="5"/>
        <path d="M265 150 L 250 215 M 300 135 L 292 190 M 352 190 L 350 240 M 410 210 L 405 260" stroke="#5fe0ff" stroke-width="7" fill="none"/>
        </g>
      </g>
      <!-- black ribbons and a cyan strand floating up from the neck (not rotated) -->
      <path d="M300 470 C 280 380 340 300 300 200 C 270 120 320 60 300 -30" stroke="#05060f" stroke-width="14" fill="none" stroke-linecap="round"/>
      <path d="M318 470 C 350 390 300 310 360 220 C 400 150 370 70 400 -30" stroke="#05060f" stroke-width="9" fill="none" stroke-linecap="round"/>
      <path d="M290 470 C 230 400 260 320 220 240" stroke="#05060f" stroke-width="6" fill="none" stroke-linecap="round"/>
      <path d="M330 470 C 380 380 360 300 420 200" stroke="#5fe0ff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".8"/>
      <path d="M150 600 l 30 -14 l -6 30 Z M 470 520 l 24 6 l -18 18 Z" fill="#ff5fa2" opacity=".85"/>
    </svg>`;
  }

  /* ---------- 3. Build the title and menu from CONTENT --------------- */
  function buildStatic() {
    document.title = `${CONTENT.name} — Portfolio`;
    $("titleName").textContent = CONTENT.name;
    $("titleRole").textContent = CONTENT.role;
    $("statusValue").textContent = CONTENT.status;
    $("statusLabel").textContent = CONTENT.statusLabel;
    // Repeat the name so the scrolling vertical text loops seamlessly.
    const rep = (CONTENT.name + "  ").repeat(8);
    $("vname1").textContent = rep;
    $("vname2").textContent = rep;
    $("portrait").innerHTML = portraitHTML();

    // Background video: if one is set, load it and flag <body> so CSS can
    // swap layers. play() returns a Promise; .catch() ignores browsers that
    // refuse to autoplay (the water shader shows instead).
    if (CONTENT.backgroundVideo) {
      const v = $("bgvideo"), fill = $("bgfill");
      v.src = fill.src = CONTENT.backgroundVideo;
      document.body.classList.add("has-video");
      v.play().catch(() => {});
      fill.play().catch(() => {});
      // Keep the blurred copy in step with the sharp one if they drift apart.
      v.addEventListener("timeupdate", () => {
        if (Math.abs(fill.currentTime - v.currentTime) > 0.25) fill.currentTime = v.currentTime;
      });
      if (CONTENT.introVideo) $("bgintro").src = $("bgintrofill").src = CONTENT.introVideo;   // preload it
    }

    $("commands").innerHTML = CONTENT.menu.map((m, i) => `
      <li role="menuitem" data-idx="${i}" style="--size:${m.size};--x:${m.x};--i:${i}">
        <span class="w w-pink"></span><span class="w w-white"></span><span class="w w-red"></span>
        <span class="lbl" data-t="${esc(m.label)}">${esc(m.label)}</span>
      </li>`).join("");

    // An SVG filter for photos: maps dark→navy, mid→cyan, light→white,
    // in 4 hard steps ("posterize"), which reads like anime cel shading.
    document.body.insertAdjacentHTML("beforeend", `
      <svg width="0" height="0" style="position:absolute"><filter id="duotone">
        <feColorMatrix type="matrix" values=".33 .33 .33 0 0  .33 .33 .33 0 0  .33 .33 .33 0 0  0 0 0 1 0"/>
        <feComponentTransfer>
          <feFuncR type="discrete" tableValues="0.04 0.25 0.6 1"/>
          <feFuncG type="discrete" tableValues="0.08 0.55 0.94 1"/>
          <feFuncB type="discrete" tableValues="0.36 0.92 1 1"/>
        </feComponentTransfer>
      </filter></svg>`);
  }

  /* ---------- 4. Rendering ------------------------------------------ */
  function show(viewId) {
    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === viewId));
    document.body.classList.toggle("on-title", viewId === "title");   // CSS hides the video on the title
  }

  function renderMenu() {
    document.querySelectorAll("#commands li").forEach((li, i) => li.classList.toggle("sel", i === state.menuIdx));
    setHelp(CONTENT.menu[state.menuIdx].hint, "Command", [["⏎", "Confirm"], ["Esc", "Close"]]);
  }

  function renderScreen(entering = false) {
    const scr = Screens[state.screenId];
    const el = $("screen");
    el.classList.toggle("entering", entering);   // entrance animations only on first draw
    el.innerHTML = scr.render(state.screen);
    updateHelp();
  }

  // A short pop-up message ("Copied!") just above the help text. The #toast
  // box lives in #stage, OUTSIDE #screen, so a screen redraw can't wipe it.
  // Any screen can call App.toast("text").
  let toastTimer = 0;
  function toast(text) {
    const el = $("toast");
    el.textContent = text;
    el.classList.remove("show");
    void el.offsetWidth;                       // forces a reflow, so the slide-in replays every time
    el.classList.add("show");
    clearTimeout(toastTimer);                  // a second toast restarts the timer
    toastTimer = setTimeout(() => el.classList.remove("show"), 1800);
  }

  // Just the bottom-right help, without redrawing the screen. Screens that
  // animate things themselves (ABOUT's glass) call this via App.updateHelp().
  function updateHelp() {
    const scr = Screens[state.screenId];
    const keys = [["⏎", "Confirm"], ["Esc", "Back"]];
    if (scr.tabCount && scr.tabCount(state.screen) > 1) keys.unshift(["Q/E", "Switch"]);
    setHelp(scr.hint(state.screen), "Guide", keys);
  }

  function setHelp(text, kind, keys) {
    $("helpText").textContent = text;
    $("helpKind").textContent = kind;
    $("helpKeys").innerHTML = keys
      .map(([k, label]) => `<span data-key="${k}"><kbd>${k}</kbd>${label}</span>`).join("");
  }

  /* ---------- 5. Transitions ---------------------------------------- */
  // A circle grows from (x, y) to cover the stage, we swap what's
  // underneath, then the circle shrinks away somewhere else.
  // element.animate() is the Web Animations API: CSS keyframes from JS.
  async function wipe(x, y, swap, color = "linear-gradient(160deg,#1a6cff,#0a1fb0)") {
    state.busy = true;
    const w = $("wipe");
    w.style.background = color;
    Background.burst(...stageToScreen(x, y));
    await w.animate(
      [{ clipPath: `circle(0% at ${x}px ${y}px)` }, { clipPath: `circle(120% at ${x}px ${y}px)` }],
      { duration: 280, easing: "cubic-bezier(.6,0,.4,1)", fill: "forwards" }
    ).finished;
    swap();
    const ox = 1600 - x * 0.6, oy = 900 - y * 0.4;
    await w.animate(
      [{ clipPath: `circle(120% at ${ox}px ${oy}px)` }, { clipPath: `circle(0% at ${ox}px ${oy}px)` }],
      { duration: 320, easing: "cubic-bezier(.6,0,.4,1)", fill: "forwards" }
    ).finished;
    state.busy = false;
  }

  // Convert stage coordinates (1600×900) to window pixels (for the shard burst).
  function stageToScreen(x, y) {
    const r = $("stage").getBoundingClientRect();
    return [r.left + (x / 1600) * r.width, r.top + (y / 900) * r.height];
  }

  // Where is the selected menu item, in stage coordinates?
  function selectedPoint() {
    const li = document.querySelector("#commands li.sel");
    const st = $("stage").getBoundingClientRect(), r = li.getBoundingClientRect();
    const k = 1600 / st.width;
    return [(r.left + r.width / 2 - st.left) * k, (r.top + r.height / 2 - st.top) * k];
  }

  function toMenu() {
    state.mode = "menu";
    show("menu");
    const m = $("menu");
    m.classList.remove("entering");
    void m.offsetWidth;                // force reflow so the animation restarts
    m.classList.add("entering");
    renderMenu();
  }

  function openScreen() {
    const id = CONTENT.menu[state.menuIdx].id;
    if (!Screens[id]) return;
    Sound.sfx.confirm();
    Sound.sfx.open();
    const [x, y] = selectedPoint();
    wipe(x, y, () => {
      state.mode = "screen";
      state.screenId = id;
      state.screen = Screens[id].init();
      show("screen");
      renderScreen(true);
    });
  }

  function closeScreen() {
    Sound.sfx.back();
    wipe(1500, 820, toMenu, "#ffffff");
  }

  function startFromTitle() {
    if (state.busy) return;
    Sound.init();
    Sound.sfx.start();
    // With an intro video: the white wipe covers the screen, and under it the
    // intro starts on its own white frames, so the wipe blends straight into it.
    wipe(800, 450, CONTENT.backgroundVideo && CONTENT.introVideo ? playIntro : enterMenu, "#ffffff");
  }

  // Coming from the title (not back from a screen): the menu flies in AND
  // the vertical name falls into its strip (see dropIn in nameStrip.js).
  function enterMenu() {
    toMenu();
    if (window.NameStrip) NameStrip.dropIn();
  }

  /* ---------- The drop-in intro ---------------------------------------
     Timeline of the intro clip (measured from the source video):
       0.0 – 0.9 s  plain white
       0.9 – 1.6 s  water splash, he drops in from the top
       1.6 – 6 s    settles into the usual scene
       8.0 s        ends on the SAME frame the loop shows at 8.0 s
     So: start the intro at 0.7 s (still white, matching the wipe), show the
     menu once he has landed, and when the intro ends, start the loop at
     8.0 s underneath and remove the intro. Nobody can see the cut.        */
  const INTRO_START = 0.7;   // seconds into the clip to begin (skips most of the white)
  const MENU_AT = 1.55;      // when the menu flies in (he has just landed)

  function playIntro() {
    state.mode = "intro";    // act() ignores input in this mode
    show(null);              // hide the title; nothing on top while he drops
    setHelp("", "", []);
    const intro = $("bgintro"), introFill = $("bgintrofill");
    const loop = $("bgvideo"), loopFill = $("bgfill");

    // Park the loop on the hand-off frame, ready to continue from there.
    const handoff = (intro.duration || 8) % (loop.duration || 20);
    for (const v of [loop, loopFill]) { v.pause(); v.currentTime = handoff; }

    for (const v of [intro, introFill]) { v.currentTime = INTRO_START; v.play().catch(() => {}); }
    document.body.classList.add("intro-playing");

    let menuShown = false;
    const finish = () => {
      if (!menuShown) { menuShown = true; enterMenu(); }
      // Start the loop; hide the intro only once the loop has a frame on screen.
      // (An ended <video> keeps showing its last frame, so there's no gap.)
      for (const v of [loop, loopFill]) v.play().catch(() => {});
      const hide = () => document.body.classList.remove("intro-playing");
      "requestVideoFrameCallback" in loop ? loop.requestVideoFrameCallback(hide) : setTimeout(hide, 100);
    };
    // Watch the clock every animation frame to bring the menu in on time.
    (function watch() {
      if (!document.body.classList.contains("intro-playing")) return;
      if (!menuShown && intro.currentTime >= MENU_AT) { menuShown = true; enterMenu(); }
      if (!intro.ended) requestAnimationFrame(watch);
    })();
    intro.addEventListener("ended", finish, { once: true });
    intro.addEventListener("error", finish, { once: true });   // missing file? just go to the menu
  }

  function toTitle() {
    Sound.sfx.back();
    wipe(800, 450, () => {
      stopIntro();
      state.mode = "title"; show("title"); setHelp("", "", []);
    });
  }

  // Back to the title while the intro is still playing? Stop it and let the
  // loop carry on from the same moment (it's hidden on the title anyway).
  function stopIntro() {
    if (!document.body.classList.contains("intro-playing")) return;
    const intro = $("bgintro");
    for (const v of [intro, $("bgintrofill")]) v.pause();
    for (const v of [$("bgvideo"), $("bgfill")]) { v.currentTime = intro.currentTime; v.play().catch(() => {}); }
    document.body.classList.remove("intro-playing");
  }

  /* ---------- 6. Input ---------------------------------------------- */
  // Map many keys to a few ACTIONS, so WASD, arrows and Enter/Space all work.
  const KEYMAP = {
    ArrowUp: "up", w: "up", ArrowDown: "down", s: "down",
    ArrowLeft: "left", a: "left", ArrowRight: "right", d: "right",
    Enter: "ok", " ": "ok", z: "ok",
    Escape: "back", Backspace: "back", x: "back",
    q: "prevTab", e: "nextTab",
  };

  // `ev` is only there when a click caused this (so screens know WHERE).
  function act(action, ev) {
    if (state.busy) return;
    if (state.mode === "title") return startFromTitle();

    if (state.mode === "menu") {
      const n = CONTENT.menu.length;
      if (action === "up" || action === "down") {
        state.menuIdx = (state.menuIdx + (action === "down" ? 1 : -1) + n) % n;   // wraps around
        Sound.sfx.cursor();
        renderMenu();
      } else if (action === "ok") openScreen();
      else if (action === "back") toTitle();
      return;
    }

    // mode === "screen"
    const scr = Screens[state.screenId], st = state.screen;
    // A screen can take an action over first (ABOUT's photo glass does).
    // handle() returns true when it dealt with it, and then we stop here.
    if (scr.handle && scr.handle(action, st, ev)) return;
    const dirs ={ up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    if (dirs[action] && scr.move && scr.move(st, ...dirs[action])) {
      if (state.screenId === "calendar") Sound.sfx.cursor();
      return renderScreen();
    }
    if (action === "up" || action === "down") {
      const n = scr.count(st);
      if (!n) return;
      st.idx = (st.idx + (action === "down" ? 1 : -1) + n) % n;
      Sound.sfx.cursor();
      renderScreen();
    } else if (["left", "right", "prevTab", "nextTab"].includes(action)) {
      const dir = action === "left" || action === "prevTab" ? -1 : 1;
      if (scr.changeTab) scr.changeTab(st, dir);
      else {
        const n = scr.tabCount ? scr.tabCount(st) : 0;
        if (n < 2) return;
        st.tab = (st.tab + dir + n) % n;
        st.idx = 0;
      }
      Sound.sfx.tab();
      renderScreen();
    } else if (action === "ok") {
      if (scr.confirm) { Sound.sfx.confirm(); scr.confirm(st); if (state.mode === "screen") renderScreen(); }
    } else if (action === "back") closeScreen();
  }

  addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;

    // 🎯 YOUR TURN (Challenge 3) ---------------------------------------------
    // Make the number keys 1–8 jump straight to that menu item (only while
    // state.mode === "menu"). Pressing "3" should select the 3rd item.
    // Steps:
    //   1. Check the key is a digit:  /^[1-9]$/.test(key)
    //   2. Turn it into an index:      Number(key) - 1
    //   3. Make sure that index exists in CONTENT.menu
    //   4. Set state.menuIdx, play Sound.sfx.cursor(), call renderMenu()
    //   5. return; so the code below doesn't also run
    // Bonus: open the screen immediately with openScreen().

    // Music player shortcuts (P, N, B, H) work on every screen.
    // (Not on the title, where ANY key should start the site.)
    if (state.mode !== "title" && Player.handleKey(key)) { e.preventDefault(); return; }

    if (state.mode === "title") { e.preventDefault(); return act("ok"); }
    const action = KEYMAP[key];
    if (action) { e.preventDefault(); act(action); }
  });

  // 🎯 YOUR TURN (Challenge 4) -----------------------------------------------
  // Let the mouse wheel move the selection up and down (menu AND screens).
  // e.deltaY > 0 means "scrolled down". You can reuse act("down") / act("up").
  // Watch out: one flick of a trackpad fires dozens of wheel events!
  // Only allow one move every ~120 ms. Hint: store the time of the last
  // move (Date.now()) in a variable and compare against it.
  addEventListener("wheel", (e) => {
    // your code here
  }, { passive: true });

  // Mouse: hovering selects, clicking confirms. One listener on a parent
  // handles every child ("event delegation"), even ones created later.
  // `mouseActive` stops items that ANIMATE under a still cursor from
  // stealing the selection: hover only counts after the mouse really moves.
  let mouseActive = false;
  addEventListener("mousemove", () => (mouseActive = true));
  addEventListener("keydown", () => (mouseActive = false));

  // MENU HIT-TESTING. We don't ask the browser "which element is under the
  // mouse?" here, because the menu words overlap: the list is tilted 9°, the
  // lines are packed tight, and the selected word is scaled up 1.3× with its
  // slashes drawn on top of its neighbours. Instead we do the geometry
  // ourselves, using each word's RESTING row, which never overlaps:
  //   1. window pixels → view pixels (undo the stage's scale, and on
  //      sub-screens also the --fit shrink: we measure the view itself)
  //   2. view pixels → the list's own un-tilted coordinates (undo the 9°)
  //   3. find the row whose top/bottom contains that y.
  // It works for ANY tilted .commands list: the main menu, and SYSTEM, which
  // reuses the same look. `ul` = the <ul>; returns the item number, or -1.
  function listItemAt(ul, clientX, clientY) {
    const box = ul.offsetParent.getBoundingClientRect();     // #menu or #screen, as drawn on screen
    const sx = (clientX - box.left) * 1600 / box.width;      // 1. view coords (1600×900)
    const sy = (clientY - box.top) * 900 / box.height;
    const m = new DOMMatrix(getComputedStyle(ul).transform);  // the list's rotation
    const dx = sx - ul.offsetLeft, dy = sy - ul.offsetTop;   // relative to its top-left pivot
    const x = m.a * dx + m.b * dy, y = -m.b * dx + m.a * dy;  // 2. rotate back (inverse of a rotation)
    const lis = ul.children;
    for (let i = 0; i < lis.length; i++) {                    // 3. which row?
      const li = lis[i];
      const left = li.offsetLeft + (parseFloat(li.style.getPropertyValue("--x")) || 0);   // + its nudge (--x)
      if (y >= li.offsetTop && y < li.offsetTop + li.offsetHeight &&
          x >= left - 30 && x <= left + li.offsetWidth + 40) return i;
    }
    return -1;
  }
  const menuItemAt = (clientX, clientY) => listItemAt($("commands"), clientX, clientY);
  $("menu").addEventListener("mousemove", (e) => {
    if (!mouseActive || state.busy || state.mode !== "menu") return;
    const i = menuItemAt(e.clientX, e.clientY);
    $("menu").style.cursor = i >= 0 ? "pointer" : "";
    if (i >= 0 && i !== state.menuIdx) { state.menuIdx = i; Sound.sfx.cursor(); renderMenu(); }
  });
  $("menu").addEventListener("click", (e) => {
    if (state.busy || state.mode !== "menu") return;
    const i = menuItemAt(e.clientX, e.clientY);
    if (i < 0) return;
    if (i !== state.menuIdx) { state.menuIdx = i; renderMenu(); }
    act("ok");
  });

  $("screen").addEventListener("mouseover", (e) => {
    const row = e.target.closest("[data-idx]");
    if (!row || !mouseActive || state.busy) return;
    const i = Number(row.dataset.idx);
    if (i !== state.screen.idx) { state.screen.idx = i; Sound.sfx.cursor(); renderScreen(); }
  });
  // SYSTEM's tilted list: same geometry trick as the main menu.
  const screenList = () => $("screen").querySelector("ul.commands");
  $("screen").addEventListener("mousemove", (e) => {
    const ul = screenList();
    if (!ul) { $("screen").style.cursor = ""; return; }       // other screens: normal cursor
    if (!mouseActive || state.busy || state.mode !== "screen") return;
    const i = listItemAt(ul, e.clientX, e.clientY);
    $("screen").style.cursor = i >= 0 ? "pointer" : "";
    if (i >= 0 && i !== state.screen.idx) { state.screen.idx = i; Sound.sfx.cursor(); renderScreen(); }
  });
  $("screen").addEventListener("click", (e) => {
    if (state.busy || state.mode !== "screen") return;
    const ul = screenList();
    if (ul) {
      const i = listItemAt(ul, e.clientX, e.clientY);
      if (i < 0) return;
      if (i !== state.screen.idx) { state.screen.idx = i; renderScreen(); }
      act("ok", e);
      return;
    }
    const t = e.target.closest("[data-idx],[data-act],[data-day]");
    if (!t) return;
    if (t.dataset.act) return act(t.dataset.act, e);
    if (t.dataset.day) { state.screen.d = Number(t.dataset.day); Sound.sfx.cursor(); return renderScreen(); }
    // Select the row that was CLICKED before confirming. Before, a click
    // confirmed whatever was already selected, which was wrong whenever
    // hover hadn't caught up (e.g. the first click after the page opened).
    const i = Number(t.dataset.idx);
    if (i !== state.screen.idx) { state.screen.idx = i; Sound.sfx.cursor(); renderScreen(); }
    act("ok", e);
  });
  $("title").addEventListener("pointerdown", () => act("ok"));
  $("help").addEventListener("click", (e) => {
    const k = e.target.closest("[data-key]")?.dataset.key;
    if (k === "Esc") act("back");
    if (k === "⏎") act("ok");
    if (k === "Q/E") act("nextTab");
  });

  /* ---------- 7. Start ---------------------------------------------- */
  buildStatic();
  fitStage();
  addEventListener("resize", fitStage);

  // Everything other files are allowed to use:
  return { portraitHTML, toTitle, renderScreen: () => renderScreen(), updateHelp, toast };
})();
