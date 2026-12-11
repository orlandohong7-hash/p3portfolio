/* =====================================================================
   glass.js — the breakable glass pane on the ABOUT screen
   ---------------------------------------------------------------------
   Glass.smash(pane, x, y)   breaks the pane, starting at (x, y): pixels
                             inside the pane, where it was clicked.
   Everything starts on the click itself, no waiting.

   WHAT HAPPENS IN ONE SMASH
     • flash + shockwave ring at the impact point
     • the pane is swapped for ~75 shards cut along a "spider web" of cracks
     • each shard flies off with real-ish physics (air drag + gravity),
       tumbles in 3D and catches the light (a glint) once on the way
     • a spray of tiny glass dust
     • the photo behind snaps into focus (a quick blur → sharp)

   WHY A <canvas>?
   An earlier version made every shard its own <div> (~230 elements, each
   cut out with clip-path). Looked great, but the browser had to juggle
   hundreds of layers at once: the screen froze for ~0.2 s on every smash.
   Now ALL of it is drawn onto ONE canvas, like a game does: each frame we
   wipe it and paint every shard in its new spot. Same look, smooth 60 fps.

   HOW THE SHARDS ARE CUT
   Real glass breaks like a spider web: straight cracks shoot out from the
   impact point (the "rays"), and rings of cracks join them. So:
     1. pick ~16 angles around the impact point = the rays
     2. on each ray, mark points at growing distances (the rings), a bit
        randomly so the rings look wobbly; rings are closer together near
        the impact, so the pieces there are small, like real glass
     3. between two neighbouring rays, those points make the pieces: a
        triangle at the centre, then four-sided pieces going outward
     4. cut every piece to the pane's rectangle (pieces at the edge get
        clipped so they tile the pane exactly, with no gaps)
   ===================================================================== */

const Glass = (() => {
  // Tuning knobs -------------------------------------------------------
  const RAYS = [14, 18];                 // how many cracks shoot out (min, max)
  const RINGS = [0.05, 0.13, 0.26, 0.48];  // ring distances, as a share of the pane's size
  const SPEED = [500, 1300];             // shard launch speed, px/second (far, near the impact)
  const DRAG = 2.6;                      // air resistance: bigger = shards slow down sooner
  const GRAVITY = 1500;                  // px/second² pulling the shards down
  const LIFE = [0.9, 1.3];               // seconds each shard flies before it's gone
  const EDGE = 1.6;                      // width of each shard's bright edge, px
  const DUST = 28;                       // tiny glass specks sprayed from the impact
  const MAX_RES = 2;                     // canvas sharpness cap (higher = crisper but slower)
  // How far around the pane the canvas reaches (shards outside it aren't drawn).
  const ROOM = { left: 700, right: 700, top: 500, bottom: 900 };

  const rand = (a, b) => a + Math.random() * (b - a);

  // Steps 1 + 2: the web of rays. Returns one list of points per ray.
  function makeWeb(w, h, px, py) {
    const n = Math.round(rand(...RAYS));
    const size = Math.max(w, h), far = Math.hypot(w, h) * 1.5;
    const rays = [];
    for (let i = 0; i < n; i++) {
      // Even spacing + some wobble, so no two breaks look the same.
      const a = ((i + rand(0.15, 0.85)) / n) * Math.PI * 2;
      const at = (r) => [px + Math.cos(a) * r, py + Math.sin(a) * r];
      rays.push([...RINGS.map((k) => at(size * k * rand(0.7, 1.3))), at(far)]);
    }
    return rays;
  }

  // Step 3: the pieces between each pair of neighbouring rays.
  function makePieces(web, px, py) {
    const pieces = [];
    web.forEach((a, i) => {
      const b = web[(i + 1) % web.length];
      pieces.push([[px, py], a[0], b[0]]);                       // centre triangle
      for (let k = 0; k < a.length - 1; k++) pieces.push([a[k], a[k + 1], b[k + 1], b[k]]);
    });
    return pieces;
  }

  // Step 4: cut a shape to the rectangle 0..w × 0..h ("Sutherland–Hodgman":
  // trim it against one side of the rectangle at a time).
  function clipToRect(pts, w, h) {
    const cutX = (a, b, x) => [x, a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1])];
    const cutY = (a, b, y) => [a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]), y];
    const sides = [
      [(p) => p[0] >= 0, (a, b) => cutX(a, b, 0)], [(p) => p[0] <= w, (a, b) => cutX(a, b, w)],
      [(p) => p[1] >= 0, (a, b) => cutY(a, b, 0)], [(p) => p[1] <= h, (a, b) => cutY(a, b, h)],
    ];
    for (const [inside, cut] of sides) {
      const out = [];
      pts.forEach((cur, i) => {
        const prev = pts[(i + pts.length - 1) % pts.length];
        if (inside(cur)) { if (!inside(prev)) out.push(cut(prev, cur)); out.push(cur); }
        else if (inside(prev)) out.push(cut(prev, cur));
      });
      pts = out;
      if (pts.length < 3) return [];
    }
    return pts;
  }

  const middle = (pts) => [pts.reduce((t, p) => t + p[0], 0) / pts.length, pts.reduce((t, p) => t + p[1], 0) / pts.length];

  // Physics: where a flying thing is after t seconds. With air drag, speed
  // fades like e^(−DRAG·t), so the distance travelled is v·(1 − e^(−DRAG·t))/DRAG;
  // gravity adds ½·g·t² downward. "glide" is also used for the spin, so
  // spinning slows down together with the flight.
  function fly(p, t) {
    const glide = (1 - Math.exp(-DRAG * t)) / DRAG;
    return [p.vx * glide, p.vy * glide + 0.5 * GRAVITY * t * t, glide];
  }

  // --- The glass "texture" ---------------------------------------------
  // Each shard is filled with a piece of this picture, so together they look
  // like the frosted pane did: milky tint + frosty grain + two glare streaks
  // + bright bevelled edges. Painted ONCE per smash, then reused every frame.

  // A CSS-style angled gradient ("125deg") on a w×h box.
  function angled(ctx, deg, w, h, stops) {
    const a = (deg * Math.PI) / 180, dx = Math.sin(a), dy = -Math.cos(a);
    const half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2;
    const g = ctx.createLinearGradient(w / 2 - dx * half, h / 2 - dy * half, w / 2 + dx * half, h / 2 + dy * half);
    for (const [at, color] of stops) g.addColorStop(at, color);
    return g;
  }

  let grain = null;   // a 128×128 tile of random white specks, made once
  function grainTile() {
    if (grain) return grain;
    grain = document.createElement("canvas");
    grain.width = grain.height = 128;
    const g = grain.getContext("2d"), img = g.createImageData(128, 128);
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.random() ** 2 * 120;      // mostly faint, a few brighter specks
    }
    g.putImageData(img, 0, 0);
    return grain;
  }

  function paneTexture(w, h, res) {
    const c = document.createElement("canvas");
    c.width = Math.ceil(w * res); c.height = Math.ceil(h * res);
    const g = c.getContext("2d");
    g.scale(res, res);
    g.fillStyle = angled(g, 125, w, h, [[0, "rgba(255,255,255,.6)"], [0.42, "rgba(190,235,255,.32)"], [0.58, "rgba(255,255,255,.18)"], [1, "rgba(255,255,255,.5)"]]);
    g.fillRect(0, 0, w, h);
    g.fillStyle = g.createPattern(grainTile(), "repeat");
    g.fillRect(0, 0, w, h);
    g.fillStyle = angled(g, 115, w, h, [[0.18, "rgba(255,255,255,0)"], [0.19, "rgba(255,255,255,.5)"], [0.23, "rgba(255,255,255,.5)"],
      [0.24, "rgba(255,255,255,0)"], [0.29, "rgba(255,255,255,0)"], [0.30, "rgba(255,255,255,.3)"], [0.315, "rgba(255,255,255,.3)"], [0.325, "rgba(255,255,255,0)"]]);
    g.fillRect(0, 0, w, h);
    // bevel, like the pane's: bright top-left edge, cooler bottom-right edge
    g.fillStyle = "rgba(255,255,255,.95)"; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h);
    g.fillStyle = "rgba(120,190,255,.6)";  g.fillRect(0, h - 2, w, 2); g.fillRect(w - 2, 0, 2, h);
    return c;
  }

  // --- The smash -------------------------------------------------------
  function smash(pane, x, y) {
    const w = pane.offsetWidth, h = pane.offsetHeight;
    // How big the pane really is on screen (the stage is scaled to fit the
    // window), so the canvas has just enough pixels to look sharp.
    const shown = pane.getBoundingClientRect().width / w;
    const res = Math.min(MAX_RES, shown * (window.devicePixelRatio || 1));

    const cv = document.createElement("canvas");
    cv.className = "gv-shards";
    const cw = w + ROOM.left + ROOM.right, ch = h + ROOM.top + ROOM.bottom;
    Object.assign(cv.style, { left: `${-ROOM.left}px`, top: `${-ROOM.top}px`, width: `${cw}px`, height: `${ch}px` });
    cv.width = Math.ceil(cw * res); cv.height = Math.ceil(ch * res);
    pane.after(cv);
    pane.style.visibility = "hidden";       // the shards take its place, in the same frame
    const ctx = cv.getContext("2d");

    const tex = ctx.createPattern(paneTexture(w, h, res), "no-repeat");
    tex.setTransform(new DOMMatrix().scale(1 / res));   // texture pixels → pane px

    // Build the shards (positions are in pane px; 0,0 = pane's top-left).
    const maxDist = Math.hypot(w, h);
    const shards = [];
    for (const raw of makePieces(makeWeb(w, h, x, y), x, y)) {
      const pts = clipToRect(raw, w, h);
      if (!pts.length) continue;
      const [cx, cy] = middle(pts);
      // Fly AWAY from the impact; pieces near it are faster and go first.
      const dx = cx - x, dy = cy - y, dist = Math.hypot(dx, dy) || 1;
      const near = 1 - Math.min(dist / maxDist, 1);
      const ang = Math.atan2(dy, dx) + rand(-0.25, 0.25);
      const v = (SPEED[0] + (SPEED[1] - SPEED[0]) * near * near) * rand(0.8, 1.2);
      const sep = rand(2, 5) / dist;     // the first instant: pieces part along the cracks
      shards.push({
        pts, cx, cy,                     // corners, and the middle it spins around
        vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - rand(0, 250),   // a little upward kick
        sx: dx * sep, sy: dy * sep,
        spin: rand(-9, 9), tumbleX: rand(-12, 12), tumbleY: rand(-12, 12),   // radians/second
        shrink: rand(0.65, 1.15), life: rand(...LIFE),
        delay: dist * 0.00008,           // a tiny ripple outward from the impact
        glint: rand(0.1, 0.5), glintMax: rand(0.6, 1),
      });
    }
    // Glass dust: tiny bright specks sprayed fast in every direction.
    const dust = [];
    for (let i = 0; i < DUST; i++) {
      const ang = rand(0, Math.PI * 2), v = rand(900, 2200);
      dust.push({ vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 300, size: rand(2, 6), spin: rand(-16, 16), life: rand(0.45, 0.85) });
    }

    // Draws one frame, t seconds after the hit. Returns false once all done.
    function draw(t) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      // From here on we draw in pane px: scale by res, shift by the room.
      const base = new DOMMatrix().scale(res).translate(ROOM.left, ROOM.top);
      let alive = false;

      for (const s of shards) {
        const tf = Math.max(0, t - s.delay);          // this shard's own flight time
        const k = tf / s.life;
        if (k >= 1) continue;
        alive = true;
        const [ox, oy, glide] = fly(s, tf);
        const part = Math.min(1, t / 0.025);          // parting along the cracks
        ctx.setTransform(base);
        ctx.translate(s.cx + s.sx * part + ox, s.cy + s.sy * part + oy);
        ctx.rotate(s.spin * glide);
        // Fake 3D tumble: squash the shard on each axis by cos(angle), so it
        // looks like it turns edge-on and back.
        const size = 1 + (s.shrink - 1) * k;
        ctx.scale(Math.cos(s.tumbleY * tf) * size, Math.cos(s.tumbleX * tf) * size);
        ctx.translate(-s.cx, -s.cy);                  // so the texture lines up with the pane

        ctx.globalAlpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;   // solid most of the way, then fade
        ctx.beginPath();
        for (const [px, py] of s.pts) ctx.lineTo(px, py);
        ctx.closePath();
        ctx.fillStyle = tex;
        ctx.fill();
        // The shard catches the light once (a short bright flash).
        const gl = 1 - Math.abs(k - s.glint) / 0.07;
        if (gl > 0) { ctx.fillStyle = `rgba(255,255,255,${(gl * s.glintMax).toFixed(3)})`; ctx.fill(); }
        // Bright cut edge.
        ctx.lineWidth = EDGE;
        ctx.strokeStyle = "rgba(235,252,255,.95)";
        ctx.stroke();
      }

      // Dust.
      ctx.fillStyle = "#fff";
      for (const d of dust) {
        const k = t / d.life;
        if (k >= 1) continue;
        alive = true;
        const [ox, oy, glide] = fly(d, t);
        ctx.setTransform(base);
        ctx.translate(x + ox, y + oy);
        ctx.rotate(d.spin * glide);
        ctx.globalAlpha = 1 - k;
        const r = d.size / 2;
        ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r, r * 0.6); ctx.lineTo(-r, r); ctx.closePath();
        ctx.fill();
      }

      // Flash + shockwave ring at the impact point.
      ctx.setTransform(base);
      const f = t / 0.32;
      if (f < 1) {
        alive = true;
        const r = 12 + 250 * (1 - (1 - f) ** 2);
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, "#fff"); g.addColorStop(0.28, "#fff");
        g.addColorStop(0.45, "rgba(210,248,255,.75)"); g.addColorStop(0.7, "rgba(210,248,255,0)");
        ctx.globalAlpha = 1 - f;
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
      const q = t / 0.5;
      if (q < 1) {
        alive = true;
        const r = 5 + 345 * (1 - (1 - q) ** 3);     // races out fast, then eases
        ctx.globalAlpha = 1 - q;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.lineWidth = 10; ctx.strokeStyle = "rgba(190,240,255,.25)"; ctx.stroke();   // soft glow
        ctx.lineWidth = 2;  ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.stroke();    // thin bright line
      }
      ctx.globalAlpha = 1;
      return alive;
    }

    // The frame jolts from the hit, and the photo snaps into focus.
    const frame = pane.closest(".gv-frame");
    frame.animate([{ transform: "translate(0,0)" }, { transform: "translate(-6px,4px)" }, { transform: "translate(5px,-3px)" },
      { transform: "translate(-2px,1px)" }, { transform: "translate(0,0)" }], { duration: 220, easing: "ease-out" });
    frame.querySelector(".gv-photo")?.animate(
      [{ transform: "scale(1.08)", filter: "blur(12px) brightness(1.7) saturate(1.3)" }, { transform: "scale(1)", filter: "blur(0) brightness(1) saturate(1)" }],
      { duration: 450, easing: "cubic-bezier(.2,.8,.3,1)" });

    // The animation loop: one draw per screen refresh until everything's gone
    // (or the page re-rendered and the canvas was removed).
    return new Promise((done) => {
      const start = performance.now();
      draw(0);   // first frame right now: no blank gap after the click
      const tick = (now) => {
        // "now" is when this screen frame STARTED, which can be a few ms
        // before the click, so the time could come out slightly negative
        // (and a negative ring size is an error). Math.max keeps it at 0+.
        const t = Math.max(0, (now - start) / 1000);
        let more = false;
        try { more = cv.isConnected && draw(t); }
        finally {   // even if drawing ever fails, never leave a frozen canvas behind
          if (more) requestAnimationFrame(tick);
          else { cv.remove(); done(); }
        }
      };
      requestAnimationFrame(tick);
    });
  }

  return { smash };
})();
