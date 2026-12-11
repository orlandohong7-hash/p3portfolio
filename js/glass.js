/* =====================================================================
   glass.js — the breakable glass pane on the ABOUT screen
   ---------------------------------------------------------------------
   Glass.smash(pane, x, y)   breaks the pane, starting at (x, y): pixels
                             inside the pane, where it was clicked.
   Everything starts on the click itself, no waiting.

   WHAT HAPPENS IN ONE SMASH
     • flash + shockwave ring at the impact point
     • the pane is swapped for ~80 shards cut along a "spider web" of cracks
     • each shard flies off with real-ish physics (air drag + gravity),
       tumbles in 3D and catches the light (a glint) once on the way
     • a spray of tiny glass dust
     • the photo behind snaps into focus (the blur fades out)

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
   Each piece is a small <div>, cut to its shape with clip-path: polygon().
   ===================================================================== */

const Glass = (() => {
  // Tuning knobs -------------------------------------------------------
  const RAYS = [14, 18];                 // how many cracks shoot out (min, max)
  const RINGS = [0.05, 0.13, 0.26, 0.48];  // ring distances, as a share of the pane's size
  const SPEED = [500, 1300];             // shard launch speed, px/second (far, near the impact)
  const DRAG = 2.6;                      // air resistance: bigger = shards slow down sooner
  const GRAVITY = 1500;                  // px/second² pulling the shards down
  const LIFE = [0.9, 1.3];               // seconds each shard flies before it's gone
  const EDGE = 1.8;                      // width of each shard's bright edge, px
  const DUST = 28;                       // tiny glass specks sprayed from the impact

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
  const fx = (n) => n.toFixed(1);
  const polygon = (pts) => `polygon(${pts.map(([x, y]) => `${fx(x)}px ${fx(y)}px`).join(",")})`;
  const pathD = (pts) => "M" + pts.map(([x, y]) => `${fx(x)} ${fx(y)}`).join("L") + "Z";
  // The same shape, shrunk inward by d px (each corner pulled toward the middle).
  function shrink(pts, d) {
    const [cx, cy] = middle(pts);
    return pts.map(([x, y]) => {
      const len = Math.hypot(cx - x, cy - y) || 1, k = Math.min(d / len, 0.45);
      return [x + (cx - x) * k, y + (cy - y) * k];
    });
  }
  function el(cls, parent) {
    const e = document.createElement("i");
    e.className = cls;
    parent.append(e);
    return e;
  }

  // Physics, sampled into keyframes. With air drag, speed fades like
  // e^(-DRAG·t), so the distance travelled is v·(1 − e^(−DRAG·t)) / DRAG;
  // gravity adds ½·g·t² downward. Sampling 12 points and playing them with
  // "linear" easing gives a smooth, believable arc.
  function flight({ vx, vy, spin, tumbleX, tumbleY, scaleTo, life, sep = [0, 0] }) {
    const frames = [];
    const N = 12;
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * life;
      const glide = (1 - Math.exp(-DRAG * t)) / DRAG;          // how far "drag-limited" motion got
      const x = sep[0] + vx * glide, y = sep[1] + vy * glide + 0.5 * GRAVITY * t * t;
      const s = 1 + (scaleTo - 1) * (i / N);
      frames.push({
        transform: `perspective(700px) translate(${fx(x)}px,${fx(y)}px) rotate(${fx(spin * glide)}deg) ` +
                   `rotateX(${fx(tumbleX * t)}deg) rotateY(${fx(tumbleY * t)}deg) scale(${s.toFixed(3)})`,
        opacity: i / N < 0.6 ? 1 : 1 - (i / N - 0.6) / 0.4,     // solid most of the way, then fade
        offset: i / N,
      });
    }
    // The very first instant: the pieces only separate along the cracks.
    // (Same list of transform parts as the others, so the browser can blend them.)
    frames.splice(1, 0, {
      transform: `perspective(700px) translate(${fx(sep[0])}px,${fx(sep[1])}px) rotate(0deg) rotateX(0deg) rotateY(0deg) scale(1)`,
      opacity: 1, offset: 0.02,
    });
    return frames;
  }

  function smash(pane, x, y) {
    const w = pane.offsetWidth, h = pane.offsetHeight;
    const box = document.createElement("div");
    box.className = "gv-shards";
    pane.after(box);
    pane.style.visibility = "hidden";       // the shards take its place, in the same frame

    // Flash + shockwave ring at the impact point.
    for (const cls of ["gv-flash", "gv-ring"]) {
      const e = el(cls, box);
      e.style.left = `${x}px`; e.style.top = `${y}px`;
    }

    const maxDist = Math.hypot(w, h);
    const done = [];
    for (const raw of makePieces(makeWeb(w, h, x, y), x, y)) {
      const pts = clipToRect(raw, w, h);
      if (!pts.length) continue;
      // A small box around just this piece (much lighter for the browser
      // than ~80 pane-sized layers). Shapes are moved into its coordinates.
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      const L = Math.min(...xs), T = Math.min(...ys);
      const local = pts.map(([px, py]) => [px - L, py - T]);
      const [cx, cy] = middle(local);

      const s = el("gv-shard", box);
      Object.assign(s.style, {
        left: `${L}px`, top: `${T}px`, width: `${Math.max(...xs) - L}px`, height: `${Math.max(...ys) - T}px`,
        clipPath: polygon(local), transformOrigin: `${fx(cx)}px ${fx(cy)}px`,
      });
      // The frost is painted as if it covered the whole pane, then shifted so
      // each shard shows its own part of it (see .gv-shard in style.css).
      for (const [k, v] of Object.entries({ "--bw": w, "--bh": h, "--bx": -L, "--by": -T })) s.style.setProperty(k, `${v}px`);
      // Bright edge: the outline minus the shrunk outline ("evenodd" cuts the hole).
      el("gv-edge", s).style.clipPath = `path(evenodd, "${pathD(local)} ${pathD(shrink(local, EDGE))}")`;
      const glint = el("gv-glint", s);

      // Fly AWAY from the impact; pieces near it are faster and go first.
      const dx = L + cx - x, dy = T + cy - y, dist = Math.hypot(dx, dy) || 1;
      const near = 1 - Math.min(dist / maxDist, 1);
      const ang = Math.atan2(dy, dx) + rand(-0.25, 0.25);
      const v = (SPEED[0] + (SPEED[1] - SPEED[0]) * near * near) * rand(0.8, 1.2);
      const life = rand(...LIFE);
      const delay = dist * 0.04;   // a tiny ripple outward from the impact
      const sepK = rand(2, 5) / dist;
      done.push(s.animate(flight({
        vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - rand(0, 250),   // a little upward kick
        spin: rand(-500, 500), tumbleX: rand(-700, 700), tumbleY: rand(-700, 700),
        scaleTo: rand(0.65, 1.15), life, sep: [dx * sepK, dy * sepK],
      }), { duration: life * 1000, delay, easing: "linear", fill: "both" }).finished);

      // One glint: the shard catches the light at a random moment.
      const g = rand(0.1, 0.5);
      glint.animate([{ opacity: 0 }, { opacity: 0, offset: g }, { opacity: rand(0.6, 1), offset: g + 0.06 }, { opacity: 0, offset: g + 0.16 }, { opacity: 0 }],
        { duration: life * 1000, delay, fill: "both" });
    }

    // Glass dust: tiny bright specks sprayed fast in every direction.
    for (let i = 0; i < DUST; i++) {
      const d = el("gv-dust", box);
      const size = rand(2, 6);
      Object.assign(d.style, { left: `${x}px`, top: `${y}px`, width: `${size}px`, height: `${size}px` });
      const ang = rand(0, Math.PI * 2), v = rand(900, 2200), life = rand(0.45, 0.85);
      done.push(d.animate(flight({
        vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 300, spin: rand(-900, 900),
        tumbleX: 0, tumbleY: 0, scaleTo: 0.5, life,
      }), { duration: life * 1000, easing: "linear", fill: "both" }).finished);
    }

    // The frame jolts from the hit, and the photo pops into focus.
    const frame = pane.closest(".gv-frame");
    frame.animate([{ transform: "translate(0,0)" }, { transform: "translate(-6px,4px)" }, { transform: "translate(5px,-3px)" },
      { transform: "translate(-2px,1px)" }, { transform: "translate(0,0)" }], { duration: 220, easing: "ease-out" });
    frame.querySelector(".gv-photo")?.animate(
      [{ transform: "scale(1.08)", filter: "brightness(1.7) saturate(1.3)" }, { transform: "scale(1)", filter: "none" }],
      { duration: 550, easing: "cubic-bezier(.2,.8,.3,1)" });

    return Promise.all(done).catch(() => {}).then(() => box.remove());
  }

  return { smash };
})();
