/* =====================================================================
   player.js — the music player (top-right box) with shuffle
   ---------------------------------------------------------------------
   One <audio> element plays the songs from CONTENT.playlist.
   audio.js plugs that element into the mixer, so the SYSTEM screen's
   MUSIC toggle and VOLUME work on it too.

   SHUFFLE: instead of picking a random song every time (which can repeat
   the same song twice in a row), we shuffle the whole ORDER once, like a
   deck of cards, and play through it. When the deck runs out, we shuffle
   again. The algorithm is called the Fisher–Yates shuffle.

   Keyboard: P = play/pause, N = next, B = previous, H = shuffle on/off
   ===================================================================== */

const Player = (() => {
  const tracks = CONTENT.playlist || [];
  const el = new Audio();              // the built-in <audio> element, created in JS
  el.preload = "auto";
  if (!tracks.length) return { el, handleKey: () => false };

  let order = tracks.map((_, i) => i);  // play order, as track numbers: [0, 1, 2, ...]
  let pos = 0;                          // where we are in `order`
  let shuffle = localStorage.getItem("shuffle") === "1";

  /* ---------- shuffling ------------------------------------------- */
  // Fisher–Yates: walk backwards, swap each item with a random earlier one.
  // Every possible order is equally likely.
  function shuffled(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];       // swap two items in one line
    }
    return a;
  }

  // Rebuild the order, keeping the CURRENT song at the front so turning
  // shuffle on/off doesn't interrupt what's playing.
  function rebuildOrder() {
    const current = order[pos];
    const rest = tracks.map((_, i) => i).filter((i) => i !== current);
    order = [current, ...(shuffle ? shuffled(rest) : rest.sort((a, b) => a - b))];
    pos = 0;
  }

  /* ---------- playback -------------------------------------------- */
  const isOn = () => Sound.settings.music;

  function load(newPos) {
    pos = (newPos + order.length) % order.length;
    el.src = tracks[order[pos]].src;
    el.loop = tracks.length === 1;       // a single song just loops
    // Only auto-play once the audio engine is running (after the first key press).
    if (isOn() && Sound.isReady()) el.play().catch(() => {});
    render();
  }

  function play() {
    Sound.init();                         // creates the audio engine on first use
    if (!isOn()) Sound.set("music", true);
    else el.play().catch(() => {});
    render();
  }
  function pause() { Sound.set("music", false); render(); }
  function toggle() { isOn() && !el.paused ? pause() : play(); }

  function next() {
    // End of a shuffled run? Deal a fresh shuffle for the next lap.
    if (shuffle && pos === order.length - 1) {
      const last = order[pos];
      order = shuffled(order);
      if (order[0] === last && order.length > 1) [order[0], order[1]] = [order[1], order[0]];  // no instant repeat
      return load(0);
    }
    load(pos + 1);
  }
  function prev() {
    // Like most players: if we're more than 3 s in, restart the song instead.
    if (el.currentTime > 3) { el.currentTime = 0; return; }
    load(pos - 1);
  }
  function toggleShuffle() {
    shuffle = !shuffle;
    localStorage.setItem("shuffle", shuffle ? "1" : "0");
    rebuildOrder();
    render();
  }

  el.addEventListener("ended", next);    // when a song finishes, go to the next one

  /* ---------- the on-screen box ----------------------------------- */
  const ICON = {   // small inline SVG icons (they scale and recolor with CSS)
    prev: '<svg viewBox="0 0 24 24"><path d="M6 5h3v14H6zM20 5v14L9 12z"/></svg>',
    next: '<svg viewBox="0 0 24 24"><path d="M15 5h3v14h-3zM4 5v14l11-7z"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',
    shuffle: '<svg viewBox="0 0 24 24"><path d="M16 4h4v4l-1.5-1.5L14 11l-1.4-1.4 4.5-4.5zM4 6h3.5l10.9 10.9L20 15.5V20h-4l1.5-1.5L6.6 8H4zm0 10h2.6l2.6-2.6 1.4 1.4L7.4 18H4z"/></svg>',
    // Speaker icons: muted, quiet (one wave), loud (two waves).
    volMute: '<svg viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3zM15 9.4l1.4-1.4 2.1 2.1 2.1-2.1 1.4 1.4-2.1 2.1 2.1 2.1-1.4 1.4-2.1-2.1-2.1 2.1-1.4-1.4 2.1-2.1z"/></svg>',
    volLow: '<svg viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3zM14.5 8.5a5 5 0 0 1 0 7l-1.4-1.4a3 3 0 0 0 0-4.2z"/></svg>',
    volHigh: '<svg viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3zM14.5 8.5a5 5 0 0 1 0 7l-1.4-1.4a3 3 0 0 0 0-4.2zM17.4 5.6a9 9 0 0 1 0 12.8L16 17a7 7 0 0 0 0-10z"/></svg>',
  };

  const box = document.createElement("div");
  box.id = "player";
  // One compact row: equalizer · song info · icon buttons, with a hairline
  // progress bar along the bottom edge.
  box.innerHTML = `
    <span class="pl-eq"><i></i><i></i><i></i><i></i></span>
    <span class="pl-info"><span class="pl-title"></span><span class="pl-artist"></span></span>
    <button data-pl="prev" title="Previous (B)">${ICON.prev}</button>
    <button data-pl="toggle" class="pl-main" title="Play / Pause (P)"></button>
    <button data-pl="next" title="Next (N)">${ICON.next}</button>
    <button data-pl="shuffle" class="pl-shuffle" title="Shuffle (H)">${ICON.shuffle}</button>
    <span class="pl-vol">
      <button data-pl="vol" class="pl-vol-btn" title="Song volume"></button>
      <span class="pl-vol-pop"><span class="pl-vol-track"><i></i><b></b></span><span class="pl-vol-num"></span></span>
    </span>
    <span class="pl-bar"><i></i></span>`;
  document.getElementById("stage").appendChild(box);
  const $ = (sel) => box.querySelector(sel);

  const fmt = (s) => (isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "0:00");

  function render() {
    const t = tracks[order[pos]];
    const playing = isOn() && !el.paused;
    $(".pl-title").textContent = t.title;
    $(".pl-artist").textContent = t.artist || "";
    $(".pl-main").innerHTML = playing ? ICON.pause : ICON.play;
    box.classList.toggle("playing", playing);
    box.classList.toggle("shuffle-on", shuffle);
  }
  function renderTime() {
    $(".pl-bar i").style.width = (el.duration ? (el.currentTime / el.duration) * 100 : 0) + "%";
    // Time shows as a tooltip when you hover the bar, instead of taking up space.
    $(".pl-bar").title = `${fmt(el.currentTime)} / ${fmt(el.duration)} · click to seek`;
  }
  ["play", "pause"].forEach((ev) => el.addEventListener(ev, render));
  ["timeupdate", "loadedmetadata"].forEach((ev) => el.addEventListener(ev, renderTime));

  // Buttons. preventDefault on mousedown stops the button from taking
  // keyboard focus, so Enter/Space keep driving the menu, not the button.
  box.addEventListener("mousedown", (e) => e.preventDefault());
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-pl]");
    if (b) {
      Sound.sfx.cursor();
      ({ prev, next, toggle, shuffle: toggleShuffle, vol: toggleVolume })[b.dataset.pl]();
    }
    // Click the progress bar to jump to that point in the song.
    const bar = e.target.closest(".pl-bar");
    if (bar && el.duration) {
      const r = bar.getBoundingClientRect();
      el.currentTime = ((e.clientX - r.left) / r.width) * el.duration;
    }
  });

  /* ---------- volume drop-down ------------------------------------
     Opens when you hover the speaker (CSS), or click it to pin it open.
     The slider is a plain <span> "track" we drag ourselves:
     setPointerCapture() keeps sending us pointermove events even if the
     pointer slides off the track while the button is held down.        */
  const vol = $(".pl-vol"), track = $(".pl-vol-track");
  function renderVolume() {
    const v = Sound.getSongVolume();
    $(".pl-vol-track i").style.width = v * 100 + "%";
    $(".pl-vol-track b").style.left = v * 100 + "%";
    $(".pl-vol-num").textContent = Math.round(v * 100);
    $(".pl-vol-btn").innerHTML = v === 0 ? ICON.volMute : v < 0.5 ? ICON.volLow : ICON.volHigh;
  }
  function volumeFromPointer(e) {
    const r = track.getBoundingClientRect();
    Sound.setSongVolume((e.clientX - r.left) / r.width);   // 0 at the left end, 1 at the right
    renderVolume();
  }
  track.addEventListener("pointerdown", (e) => {
    track.setPointerCapture(e.pointerId);
    vol.classList.add("dragging");                         // keep it open while dragging
    volumeFromPointer(e);
  });
  track.addEventListener("pointermove", (e) => { if (track.hasPointerCapture(e.pointerId)) volumeFromPointer(e); });
  track.addEventListener("pointerup", () => vol.classList.remove("dragging"));
  // Clicking anywhere else closes a pinned drop-down.
  document.addEventListener("pointerdown", (e) => { if (!vol.contains(e.target)) vol.classList.remove("open"); });
  const toggleVolume = () => vol.classList.toggle("open");
  renderVolume();

  // Called by app.js for every key press. Returns true if it used the key.
  function handleKey(key) {
    const action = { p: toggle, n: next, b: prev, h: toggleShuffle }[key];
    if (!action) return false;
    Sound.sfx.cursor();
    action();
    return true;
  }

  // Start: shuffle order if shuffle was on last visit, then load the first song.
  if (shuffle) order = shuffled(order);
  load(0);

  return { el, play, pause, toggle, next, prev, toggleShuffle, handleKey };
})();
