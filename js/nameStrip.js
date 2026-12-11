/* =====================================================================
   nameStrip.js — the scrolling vertical name, drawn BEHIND the character
   ---------------------------------------------------------------------
   Goal: the white area OUTSIDE the character's blue outline becomes
   see-through, revealing the moving text; everything inside the outline
   (hair, face, eye — even white skin) stays in front.

   How, for every new video frame:
     1. Copy the left strip of the video frame into a canvas at the video's
        full resolution, and read its pixels.
     2. "Wall" pixels = the outline and anything coloured (blue, cyan, black).
        We thicken the wall by 1 px so tiny gaps in the outline can't leak.
     3. FLOOD FILL (like a paint bucket) from the strip's left edge through
        non-wall pixels. Everything the fill reaches is "outside him".
        White skin inside the outline is never reached, so it stays solid.
     4. Grow the filled area over the faint light-blue anti-aliasing pixels
        around the outline, so there's no white halo, then add a soft edge.
     5. That's the mask. Each animation frame we draw the scrolling text and
        keep only the parts inside the mask ("destination-in" compositing).

   KEEPING THE TEXT IN SYNC WITH THE VIDEO: reading a video frame's pixels
   is slow (15–20 ms on a laptop's built-in graphics), and the <video> on
   screen doesn't wait for us. If the text were drawn on top of the live
   <video>, it would often appear one screen refresh AFTER the frame it was
   cut from: moving hair would leave white slivers and the text would slip
   over the edge of his face. So we draw the video ourselves too: each new
   frame is copied into `still`, the mask is cut from that same copy, and
   the on-screen canvas (#bgcanvas, covering the <video>) shows that copy
   with the text on top. Picture and text can never disagree.
   (Only runs when a background video is set; otherwise the CSS version in
   style.css is used.)
   ===================================================================== */

(() => {
  if (!CONTENT.backgroundVideo) return;

  const W = 230, H = 900;       // strip size in stage pixels (matches .vname in CSS)
  const WALL = 200;             // a pixel is "wall" if any colour channel is below this
  const FRINGE = 140;           // light edge pixels (all channels above this) get covered by text
  const POCKET_MAX = 800;       // white pockets smaller than this (video px)...
  const POCKET_BLUE = 0.85;     // ...whose surroundings are at least 85% blue...
  const POCKET_HAIR = 0.3;      // ...and at least 30% saturated HAIR blue get text too
  const video = document.getElementById("bgvideo");
  document.body.classList.add("vname-canvas");

  // The visible canvas: the video picture plus the text, placed exactly over
  // the <video> elements (which keep playing underneath, hidden by it).
  const make = () => document.createElement("canvas");
  const screen = make();
  screen.id = "bgcanvas";
  screen.setAttribute("aria-hidden", "true");
  document.getElementById("bgintro").after(screen);
  const sctx = screen.getContext("2d");

  // Off-screen helpers. `still` holds the video frame being shown (full size);
  // the others are sized to the strip at VIDEO resolution.
  const still = make(), probe = make(), mask = make(), textLayer = make();
  const stctx = still.getContext("2d");
  const pctx = probe.getContext("2d", { willReadFrequently: true });
  const mctx = mask.getContext("2d"), tctx = textLayer.getContext("2d");
  let mw = 0, mh = 0, k = 1, maskData, minc, wall, grown, filled, queue, label;

  function setup() {
    k = video.videoWidth / 1600;                 // stage px → video px (1.2 for a 1080p video)
    mw = Math.round(W * k);
    mh = Math.round(H * k);
    [screen, still].forEach((c) => { c.width = video.videoWidth; c.height = video.videoHeight; });
    [probe, mask, textLayer].forEach((c) => { c.width = mw; c.height = mh; });
    resizeView();
    maskData = mctx.createImageData(mw, mh);
    minc = new Uint8Array(mw * mh);   // darkest colour channel of each pixel
    // Typed arrays: fast, fixed-size number arrays — one entry per pixel.
    wall = new Uint8Array(mw * mh);
    grown = new Uint8Array(mw * mh);
    filled = new Uint8Array(mw * mh);
    queue = new Int32Array(mw * mh);
    label = new Int32Array(mw * mh);
  }

  // Sit exactly where fitStage() (app.js) put the video: the stage's rectangle.
  function resizeView() {
    const { left, top, width, height } = video.style;
    Object.assign(screen.style, { left, top, width, height });
  }

  // The strip sits at the window's left edge, which may be part-way into
  // the stage when it's zoomed to fill the screen (stageCrop, from app.js).
  const stripX = () => Math.round(((window.stageCrop && window.stageCrop.x) || 0) * k);

  /* ---------- the mask (runs once per VIDEO frame) ------------------ */
  function buildMask() {
    pctx.drawImage(still, stripX(), 0, mw, mh, 0, 0, mw, mh);   // the frame on screen, not the live video
    let px;
    try { px = pctx.getImageData(0, 0, mw, mh).data; }
    catch { return false; }   // e.g. opened as file:// — browsers block reading pixels then
    const n = mw * mh;
    // One pass: store each pixel's darkest channel, so later steps just look it up.
    for (let p = 0, i = 0; p < n; p++, i += 4) {
      const r = px[i], g = px[i + 1], b = px[i + 2];
      minc[p] = r < g ? (r < b ? r : b) : (g < b ? g : b);
    }

    // 2. Wall pixels, then thicken by 1 px in every direction.
    for (let p = 0; p < n; p++) wall[p] = minc[p] < WALL ? 1 : 0;
    grown.set(wall);
    for (let y = 0; y < mh; y++) {
      for (let x = 0; x < mw; x++) {
        const p = y * mw + x;
        if (wall[p]) continue;
        if ((x > 0 && wall[p - 1]) || (x < mw - 1 && wall[p + 1]) ||
            (y > 0 && wall[p - mw]) || (y < mh - 1 && wall[p + mw])) grown[p] = 1;
      }
    }

    // 3. Flood fill from every open pixel on the left edge (breadth-first search).
    filled.fill(0);
    let head = 0, tail = 0;
    for (let y = 0; y < mh; y++) {
      const p = y * mw;
      if (!grown[p]) { filled[p] = 1; queue[tail++] = p; }
    }
    // (Neighbours written out by hand: creating a little array per pixel
    //  would mean ~300,000 throwaway arrays per frame for the garbage collector.)
    while (head < tail) {
      const p = queue[head++], x = p % mw;
      let q;
      if (x > 0 && !filled[q = p - 1] && !grown[q]) { filled[q] = 1; queue[tail++] = q; }
      if (x < mw - 1 && !filled[q = p + 1] && !grown[q]) { filled[q] = 1; queue[tail++] = q; }
      if (p >= mw && !filled[q = p - mw] && !grown[q]) { filled[q] = 1; queue[tail++] = q; }
      if (p < n - mw && !filled[q = p + mw] && !grown[q]) { filled[q] = 1; queue[tail++] = q; }
    }

    // 3b. White POCKETS trapped between hair spikes. Where two spikes touch,
    //     the white gap between them is sealed off, so the fill above can't
    //     reach it and it shows as a white line across the name. So: find
    //     every remaining white region, and fill it too if it is SMALL and
    //     surrounded mostly by hair BLUE. White areas inside his face/shirt
    //     are big, or bordered by dark outlines, lashes and grey shading, so
    //     they stay in front.
    //     Careful: his skin is shaded pale CYAN, which also counts as "blue",
    //     so white spots on his face (like the whites of his eye) would pass
    //     that test. Real hair is SATURATED blue (almost no red in it), so a
    //     pocket also needs some of that around it. And a pocket touching the
    //     strip's right edge may be his face cut off by the edge: we can't
    //     see what really surrounds it, so it stays in front to be safe.
    const blueish = (f) => px[f * 4 + 2] >= 120 && px[f * 4 + 2] - px[f * 4] >= 60;   // blue ≫ red
    const hairBlue = (f) => px[f * 4 + 2] >= 120 && px[f * 4] < 90;                    // blue, almost no red
    label.fill(-1);
    for (let s0 = 0, id = 0; s0 < n; s0++) {
      if (filled[s0] || grown[s0] || label[s0] >= 0) continue;
      // Collect one region (another breadth-first search), and look 3 px
      // beyond each of its edges to see what colour surrounds it.
      let h = 0, t = 0, ring = 0, blue = 0, hair = 0, atEdge = false;
      queue[t++] = s0; label[s0] = id;
      while (h < t) {
        const p = queue[h++], x = p % mw, y = (p - x) / mw;
        if (x === mw - 1) atEdge = true;
        for (let d = 0; d < 4; d++) {
          const dx = d === 0 ? 1 : d === 1 ? -1 : 0, dy = d === 2 ? 1 : d === 3 ? -1 : 0;
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= mw || ny >= mh) continue;
          const q = ny * mw + nx;
          if (!grown[q]) { if (label[q] < 0) { label[q] = id; queue[t++] = q; } continue; }
          const fx = x + 3 * dx, fy = y + 3 * dy;              // past the 1 px safety border
          if (fx < 0 || fy < 0 || fx >= mw || fy >= mh) continue;
          const f = fy * mw + fx;
          if (minc[f] < WALL) { ring++; if (blueish(f)) blue++; if (hairBlue(f)) hair++; }
        }
      }
      if (!atEdge && t <= POCKET_MAX && ring > 0 && blue / ring >= POCKET_BLUE && hair / ring >= POCKET_HAIR) {
        for (let i = 0; i < t; i++) filled[queue[i]] = 1;      // it's a hair gap: let the text through
      }
      id++;
    }

    // 4. Grow over light anti-aliasing pixels (2 passes), so text meets the outline.
    for (let pass = 0; pass < 2; pass++) {
      grown.set(filled);
      for (let p = 0; p < n; p++) {
        if (filled[p] || minc[p] <= FRINGE) continue;
        const x = p % mw;
        if ((x > 0 && filled[p - 1]) || (x < mw - 1 && filled[p + 1]) ||
            (p >= mw && filled[p - mw]) || (p < n - mw && filled[p + mw])) grown[p] = 1;
      }
      filled.set(grown);
    }

    // 5. Write alpha: inside = opaque, 1-pixel soft border, everything else clear.
    const out = maskData.data;
    for (let p = 0; p < n; p++) {
      let a = 0;
      if (filled[p]) a = 255;
      else {
        const x = p % mw;
        if ((x > 0 && filled[p - 1]) || (x < mw - 1 && filled[p + 1]) ||
            (p >= mw && filled[p - mw]) || (p < n - mw && filled[p + mw])) a = 110;
      }
      out[p * 4 + 3] = a;
    }
    mctx.putImageData(maskData, 0, 0);
    return true;
  }

  /* ---------- the scrolling text (runs every animation frame) -------
     Each column remembers `end`: the y position (stage px) of the BOTTOM
     end of its text. The text is drawn upward from there, repeated enough
     times to reach the top of the strip. Every frame `end` moves down by
     speed × time, so the name scrolls.

     THE DROP-IN: the text's resting place is LAND (below the strip's
     bottom, so the strip is full). dropIn() lifts it DROP px higher, i.e.
     just above the top edge, so the strip starts empty. Then the lift
     shrinks to 0 with an ease-out curve: fast at first, slowing into the
     normal scroll. The end of your name ("...HONG") falls in first.      */
  const LAND = H + 150;    // where the text's bottom end lands (900 = strip height)
  const DROP = LAND + 60;  // how far above that it starts (60 px above the top edge)
  const cols = [
    { x: -150, color: "#8c93a3", speed: 45, delay: 0.15, dur: 1.6 },   // grey echo: further left, slower, a beat later
    { x: 8,    color: "#05060f", speed: 70, delay: 0,    dur: 1.35 },  // main black column
  ];
  // Before any drop-in, start fully filled (drop already "finished").
  cols.forEach((c) => { c.end = LAND; c.t0 = -Infinity; });
  const easeOut = (p) => 1 - Math.pow(1 - p, 3);   // fast start, gentle stop

  function dropIn() {
    const now = performance.now();
    cols.forEach((c) => { c.end = LAND; c.t0 = now + c.delay * 1000; });
  }

  let lastMs = 0;
  function column(c, ms, dt) {
    const text = CONTENT.name + "  ";
    const unit = tctx.measureText(text).width;
    c.end += c.speed * dt;                                     // the normal scroll
    const p = Math.min(Math.max((ms - c.t0) / (c.dur * 1000), 0), 1);
    let y = c.end - DROP * (1 - easeOut(p));                   // lifted at first, settles onto the scroll
    if (p >= 1 && y > H + unit) { c.end -= unit; y -= unit; }  // wrap: the text repeats, so nobody sees this jump
    const copies = Math.max(1, Math.ceil(y / unit) + 1);       // enough copies to reach the top
    tctx.save();
    tctx.fillStyle = c.color;
    tctx.translate(c.x, y - copies * unit);
    tctx.rotate(Math.PI / 2);                    // sideways, reading top → bottom
    tctx.fillText(text.repeat(copies), 0, 0);
    tctx.restore();
  }

  const menuActive = () => document.getElementById("menu").classList.contains("active");
  const onTitle = () => document.body.classList.contains("on-title");

  // Copy a new picture only when the video shows a NEW frame (30 per second),
  // not on every screen refresh (60+ per second). requestVideoFrameCallback
  // tells us exactly when that happens; older browsers copy every frame.
  // While the drop-in intro plays it sits on top of the loop, so we show
  // (and cut the mask from) the intro's frames instead.
  const intro = document.getElementById("bgintro");
  const current = () => (document.body.classList.contains("intro-playing") ? intro : video);
  const hasVFC = "requestVideoFrameCallback" in video;
  let newFrame = true, stillId = 0, maskId = -1, stopped = false;
  if (hasVFC) {
    for (const v of [video, intro]) {
      const onVideoFrame = () => { if (v === current()) newFrame = true; v.requestVideoFrameCallback(onVideoFrame); };
      v.requestVideoFrameCallback(onVideoFrame);
    }
  }

  // Can't read the video's pixels (e.g. opened as file://)? Hand back to
  // the plain <video> and the CSS version of the name.
  function giveUp() {
    stopped = true;
    screen.remove();
    document.body.classList.remove("vname-canvas");
  }

  function frame(ms) {
    if (stopped) return;
    requestAnimationFrame(frame);
    if (!mw || onTitle()) {                          // hidden on the title screen
      lastMs = ms;
      newFrame = true;
      // Forget the old picture, so it can't flash up when the intro starts.
      if (stillId) { stillId = 0; maskId = -1; sctx.clearRect(0, 0, screen.width, screen.height); }
      return;
    }

    // 1. A new video frame? Keep a copy: this copy is what gets shown.
    const v = current();
    if ((newFrame || !hasVFC) && v.readyState >= 2) {
      stctx.drawImage(v, 0, 0, still.width, still.height);
      stillId++;
      newFrame = false;
    }
    if (!stillId) return;                            // nothing to show yet: the <video> shows through
    sctx.drawImage(still, 0, 0);

    if (!menuActive()) { lastMs = ms; return; }      // other screens: just the picture, no name
    // 2. Cut the mask from that same copy (once per copy).
    if (maskId !== stillId) {
      if (!buildMask()) return giveUp();
      maskId = stillId;
    }

    // 3. Draw the text in stage px, then cut it to the mask.
    tctx.globalCompositeOperation = "source-over";
    tctx.setTransform(1, 0, 0, 1, 0, 0);
    tctx.clearRect(0, 0, mw, mh);
    tctx.setTransform(k, 0, 0, k, 0, 0);
    tctx.font = "300px Anton, Impact, sans-serif";
    tctx.textBaseline = "alphabetic";
    const dt = Math.min((ms - lastMs) / 1000, 0.1);   // seconds since last frame (capped after a pause)
    lastMs = ms;
    cols.forEach((c) => column(c, ms, dt));
    tctx.setTransform(1, 0, 0, 1, 0, 0);
    tctx.globalCompositeOperation = "destination-in";   // keep text only where the mask is opaque
    tctx.drawImage(mask, 0, 0);

    // 4. Put the text on the picture, over the strip (both in video px).
    sctx.drawImage(textLayer, stripX(), 0);
  }

  addEventListener("resize", resizeView);
  resizeView();
  window.NameStrip = { dropIn };   // app.js calls this when the menu first appears

  // Wait for both the Anton font and the video's size before starting.
  const ready = new Promise((res) => (video.videoWidth ? res() : video.addEventListener("loadedmetadata", res, { once: true })));
  Promise.all([document.fonts.load("300px Anton"), ready]).then(() => { setup(); requestAnimationFrame(frame); });
})();
