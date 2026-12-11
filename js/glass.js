/* =====================================================================
   glass.js — the breakable glass pane on the ABOUT screen
   ---------------------------------------------------------------------
   Glass.smash(pane, x, y)  → one hit: a flash of cracks, then it shatters
   Glass.crack(pane, x, y)  → (the first half) cracks spreading from (x, y)
   Glass.shatter(pane)      → (the second half) flying shards
   (x, y) are pixels inside the pane, where it was hit.

   HOW THE SHARDS ARE MADE
   Real glass breaks like a spider web: straight cracks shoot out from the
   impact point (the "rays"), and rings of cracks join them. We do the same:
     1. pick ~12 angles around the impact point = the rays
     2. on each ray, mark 3 points at growing distances (+ a far point
        outside the pane), a bit randomly so the rings look wobbly
     3. between two neighbouring rays, the points make 4 pieces:
        a triangle at the centre, then 3 four-sided pieces going outward
   Each piece is a <div> covering the whole pane, cut to its shape with
   clip-path: polygon(...). Then each one gets its own flight animation.
   ===================================================================== */

const Glass = (() => {
  // Tuning knobs -------------------------------------------------------
  const RAYS = [11, 15];          // how many cracks shoot out (min, max)
  const RINGS = [0.1, 0.3, 0.6];  // ring distances, as a share of the pane's size
  const FLY = 650;                // how far the shards fly (px)
  const GRAVITY = 420;            // how far they drop while flying (px)
  const CRACK_TIME = 120;         // ms the cracks show before it bursts (smash)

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

  const poly = (pts) => `polygon(${pts.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(",")})`;

  // The crack lines, as SVG. Each ray is its own <path>, so they all grow
  // out from the impact at the same time; the rings join in a moment later.
  // pathLength="1" lets the CSS "draw" each line from 0 to 100% (.gv-cracks).
  function crackSVG(web, px, py, w, h) {
    const pt = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;
    const lines = web.map((ray) => `M${px} ${py}` + ray.map((p) => `L${pt(p)}`).join(""));
    let rings = "";
    web.forEach((ray, i) => {
      const next = web[(i + 1) % web.length];
      ray.slice(0, 3).forEach((p, k) => {             // inner rings crack more often than outer ones
        if (Math.random() < [0.95, 0.7, 0.45][k]) rings += `M${pt(p)}L${pt(next[k])}`;
      });
    });
    if (rings) lines.push(rings);
    const paths = (cls) => lines.map((d, i) =>
      `<path class="${cls}${i === web.length ? " ring" : ""}" d="${d}" pathLength="1"/>`).join("");
    return `<svg class="gv-cracks" viewBox="0 0 ${w} ${h}" aria-hidden="true">${paths("shadow")}${paths("line")}</svg>`;
  }

  // HIT 1: crack the pane and give it a shake. The web is remembered on the
  // pane (pane._glass) so the shatter breaks along the SAME cracks.
  function crack(pane, x, y) {
    const w = pane.offsetWidth, h = pane.offsetHeight;
    const web = makeWeb(w, h, x, y);
    pane._glass = { web, x, y };
    pane.insertAdjacentHTML("beforeend", crackSVG(web, x, y, w, h));
    pane.classList.add("cracked");
    pane.animate(
      [{ transform: "translate(0,0)" }, { transform: "translate(-7px,4px)" }, { transform: "translate(6px,-3px)" },
       { transform: "translate(-3px,2px)" }, { transform: "translate(0,0)" }],
      { duration: 260, easing: "ease-out" });
  }

  // HIT 2: replace the pane with shards and throw them outward.
  // Returns a Promise that finishes when the last shard is gone.
  function shatter(pane) {
    const w = pane.offsetWidth, h = pane.offsetHeight;
    const g = pane._glass || { x: w / 2, y: h / 2 };
    const web = g.web || makeWeb(w, h, g.x, g.y);
    const box = document.createElement("div");
    box.className = "gv-shards";
    pane.after(box);
    pane.style.visibility = "hidden";   // the shards take its place

    const maxDist = Math.hypot(w, h);
    const flights = makePieces(web, g.x, g.y).map((pts) => {
      const s = document.createElement("div");
      s.className = "gv-shard";
      s.style.clipPath = poly(pts);
      // Spin each shard around its own middle (the average of its corners).
      const cx = pts.reduce((t, p) => t + p[0], 0) / pts.length;
      const cy = pts.reduce((t, p) => t + p[1], 0) / pts.length;
      s.style.transformOrigin = `${cx}px ${cy}px`;
      box.append(s);

      // Fly AWAY from the impact; pieces near it fly fastest and go first.
      const dx = cx - g.x, dy = cy - g.y, dist = Math.hypot(dx, dy) || 1;
      const near = 1 - Math.min(dist / maxDist, 1);
      const speed = FLY * (0.35 + near * 0.9) * rand(0.8, 1.2);
      const tx = (dx / dist) * speed, ty = (dy / dist) * speed;
      const spin = rand(-140, 140), tilt = rand(-70, 70);
      return s.animate([
        { transform: "translate(0,0) rotate(0) rotateX(0)", opacity: 1 },
        { transform: `translate(${tx * 0.55}px,${ty * 0.55 + GRAVITY * 0.1}px) rotate(${spin * 0.5}deg) rotateX(${tilt * 0.5}deg)`, opacity: 1, offset: 0.35 },
        { opacity: 0.9, offset: 0.7 },   // stay solid most of the way, THEN fade
        { transform: `translate(${tx}px,${ty + GRAVITY}px) rotate(${spin}deg) rotateX(${tilt}deg) scale(.85)`, opacity: 0 },
      ], { duration: rand(850, 1250), delay: dist * 0.12, easing: "cubic-bezier(.2,.6,.45,1)", fill: "both" }).finished;
    });
    return Promise.all(flights).catch(() => {}).then(() => box.remove());
  }

  // One click = crack, and a split second later, shatter along those cracks.
  function smash(pane, x, y) {
    crack(pane, x, y);
    return new Promise((done) => setTimeout(() => shatter(pane).then(done), CRACK_TIME));
  }

  return { smash, crack, shatter };
})();
