/* =====================================================================
   background.js — the underwater world behind the UI
   ---------------------------------------------------------------------
   Two layers:
   1. WATER (WebGL). A "fragment shader" is a tiny program that runs on
      the GPU once PER PIXEL, every frame, in parallel. It gets the pixel's
      position and the time, and returns a color. That's how we can afford
      animated caustics (the rippling light patterns) on every pixel.
   2. SHARDS (Canvas 2D). Floating glass fragments drawn with plain
      JavaScript. Fewer objects, so the CPU can handle it easily.
   ===================================================================== */

const Background = (() => {
  /* ------------------------------------------------------------------
     1. WATER SHADER
     ------------------------------------------------------------------ */
  const canvas = document.getElementById("water");
  const gl = canvas.getContext("webgl");

  const VERT = `
    attribute vec2 pos;
    void main() { gl_Position = vec4(pos, 0.0, 1.0); }
  `;

  // GLSL is C-like. vec2/vec3 are 2D/3D vectors; mix(a,b,t) blends a→b;
  // smoothstep(a,b,x) makes a soft 0→1 ramp. Try changing the colors!
  const FRAG = `
    precision mediump float;
    uniform float t;
    uniform vec2 res;
    #define TAU 6.28318530718

    // Classic caustic pattern: a few loops of sines feeding into each other.
    float caustic(vec2 uv, float time) {
      vec2 p = mod(uv * TAU, TAU) - 250.0;
      vec2 i = p;
      float c = 1.0, inten = 0.005;
      for (int n = 0; n < 5; n++) {
        float tt = time * (1.0 - (3.5 / float(n + 1)));
        i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
        c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten)));
      }
      c /= 5.0;
      c = 1.17 - pow(c, 1.4);
      return pow(abs(c), 8.0);
    }

    // Signed distance to an arched window: negative inside, positive outside.
    float arch(vec2 p, vec2 c, vec2 s) {
      vec2 d = abs(p - c) - s;
      float box = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
      float top = length(p - (c + vec2(0.0, s.y))) - s.x;
      return min(box, top);
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / res;      // 0..1, y goes UP in WebGL
      float y = 1.0 - uv.y;                 // flip: 0 = top of screen
      float aspect = res.x / res.y;

      // Base gradient: bright cyan near the surface → deep blue below.
      vec3 top = vec3(0.30, 0.86, 1.00);
      vec3 mid = vec3(0.07, 0.42, 0.96);
      vec3 bot = vec3(0.03, 0.10, 0.66);
      vec3 col = mix(top, mid, smoothstep(0.0, 0.45, y));
      col = mix(col, bot, smoothstep(0.40, 1.0, y));

      // Sunken church windows in the distance (very faint).
      vec2 q = vec2(uv.x * aspect, y);
      float w = min(arch(q, vec2(0.66 * aspect, 0.30), vec2(0.045, 0.10)),
                    arch(q, vec2(0.86 * aspect, 0.26), vec2(0.035, 0.08)));
      float bars = step(0.85, fract(q.x * 60.0)) + step(0.9, fract(q.y * 25.0));
      float inside = 1.0 - smoothstep(0.0, 0.006, w);
      col = mix(col, col * 1.12 + vec3(0.0, 0.05, 0.08), inside * (0.35 - 0.15 * bars));

      // Caustics: strongest near the top, fading with depth.
      vec2 cuv = vec2(uv.x * aspect * 0.55, y * 1.4);
      float c = caustic(cuv, t * 0.32);
      col += vec3(0.60, 0.95, 1.0) * c * smoothstep(0.55, 0.0, y) * 0.85;

      // Soft god-rays slanting down from the surface.
      float a = (uv.x - 0.62) + y * 0.35;
      float rays = (sin(a * 18.0 + sin(t * 0.3) * 1.5) * 0.5 + 0.5) * (sin(a * 7.0 - t * 0.2) * 0.5 + 0.5);
      col += vec3(0.4, 0.8, 1.0) * pow(rays, 3.0) * smoothstep(0.9, 0.0, y) * 0.12;

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  let prog, uT, uRes;
  if (gl) {
    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
      return s;
    };
    prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);

    // One big triangle pair covering the screen; the shader colors it.
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "pos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    uT = gl.getUniformLocation(prog, "t");
    uRes = gl.getUniformLocation(prog, "res");
  }

  /* ------------------------------------------------------------------
     2. SHARDS
     ------------------------------------------------------------------ */
  const sc = document.getElementById("shards");
  const ctx2 = sc.getContext("2d");
  const COLORS = ["#ff5fa2", "#9af1ff", "#ffffff", "#8a5cff", "#3f8cff", "#ff8fd0"];
  let shards = [];
  let W = 0, H = 0, DPR = 1;

  function makeShard(burst) {
    // 1 in 5 shards is a big, faint pane of glass; the rest are small chips.
    const big = Math.random() < 0.2;
    const size = (big ? 30 + Math.random() * 45 : 6 + Math.random() * 20) * DPR;
    const pts = [];
    const corners = 3 + Math.floor(Math.random() * 2);       // triangle or quad
    for (let k = 0; k < corners; k++) {
      const ang = (k / corners) * Math.PI * 2 + Math.random() * 0.8;
      const r = size * (0.5 + Math.random() * 0.5);
      pts.push([Math.cos(ang) * r, Math.sin(ang) * r * 0.6]);
    }
    return {
      x: Math.random() * W, y: Math.random() * H,
      vx: (Math.random() - 0.5) * 0.15 * DPR, vy: (-0.08 - Math.random() * 0.2) * DPR,
      rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.01,
      sway: Math.random() * 6.28, pts,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      alpha: big ? 0.12 + Math.random() * 0.2 : 0.3 + Math.random() * 0.5,
      life: burst ? 1 : Infinity,
    };
  }

  // Called by app.js during transitions: shards explode out from a point.
  function burst(x, y, n = 22) {
    for (let i = 0; i < n; i++) {
      const s = makeShard(true);
      const a = Math.random() * Math.PI * 2, sp = (4 + Math.random() * 10) * DPR;
      Object.assign(s, { x: x * DPR, y: y * DPR, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vr: (Math.random() - 0.5) * 0.3, alpha: 0.9 });
      shards.push(s);
    }
  }

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = sc.width = innerWidth * DPR;
    H = sc.height = innerHeight * DPR;
    // Render the water at half resolution: it's blurry anyway, and 4× cheaper.
    canvas.width = innerWidth * 0.5;
    canvas.height = innerHeight * 0.5;
    if (gl) gl.viewport(0, 0, canvas.width, canvas.height);
    shards = Array.from({ length: 60 }, () => makeShard(false));
  }

  function frame(ms) {
    const t = ms / 1000;
    // Skip the shader when a background video covers it (saves GPU/battery).
    // It still runs on the title screen, where the video is hidden.
    const bc = document.body.classList;
    if (gl && (!bc.contains("has-video") || bc.contains("on-title"))) {
      gl.uniform1f(uT, t);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    ctx2.clearRect(0, 0, W, H);
    shards = shards.filter((s) => s.life > 0);
    for (const s of shards) {
      s.sway += 0.01;
      s.x += s.vx + Math.sin(s.sway) * 0.15 * DPR;
      s.y += s.vy;
      s.rot += s.vr;
      if (s.life !== Infinity) { s.life -= 0.016; s.vx *= 0.94; s.vy *= 0.94; }
      // wrap around the edges so the field never empties
      if (s.y < -40) s.y = H + 40;
      if (s.x < -40) s.x = W + 40;
      if (s.x > W + 40) s.x = -40;

      ctx2.save();
      ctx2.translate(s.x, s.y);
      ctx2.rotate(s.rot);
      ctx2.globalAlpha = s.alpha * Math.min(1, s.life);
      ctx2.fillStyle = s.color;
      ctx2.beginPath();
      s.pts.forEach(([px, py], k) => (k ? ctx2.lineTo(px, py) : ctx2.moveTo(px, py)));
      ctx2.closePath();
      ctx2.fill();
      ctx2.restore();
    }
    requestAnimationFrame(frame);
  }

  addEventListener("resize", resize);
  resize();
  requestAnimationFrame(frame);

  return { burst };
})();
