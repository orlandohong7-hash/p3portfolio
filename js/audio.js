/* =====================================================================
   audio.js — every sound is SYNTHESIZED in code (no audio files!)
   ---------------------------------------------------------------------
   The Web Audio API works like a modular synthesizer:
     sources (oscillators, noise) → effects (gain, filter, delay) → speakers
   You create "nodes" and connect() them together.

   What the clip sounded like (measured from its audio track):
     • cursor move  : very short, bright blip (energy around 1.4 kHz), ~60 ms
                      (we now default to a lower "pop": see CURSOR_STYLE)
     • confirm      : brighter, rising, with an airy "whoosh"
     • background   : a laid-back groove, ~95 BPM, minor key, muffled/underwater
   The game's actual music and SFX are copyrighted, so everything here is
   an ORIGINAL sound made to match that *feel*.

   Browsers only allow audio after the user interacts with the page, which
   is why the site starts on a "PRESS ANY KEY" title screen.
   ===================================================================== */

const Sound = (() => {
  let ctx = null;              // the AudioContext (created on first key press)
  let master, sfxBus, musicBus, reverb, noiseBuf;

  // Saved settings survive a page refresh thanks to localStorage.
  const settings = Object.assign(
    { music: true, sfx: true, volume: 0.7 },
    JSON.parse(localStorage.getItem("audioSettings") || "{}")
  );
  const save = () => localStorage.setItem("audioSettings", JSON.stringify(settings));

  function init() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();

    // Signal chain: sfxBus + musicBus → master → compressor → speakers
    const comp = ctx.createDynamicsCompressor();
    master = ctx.createGain();
    master.gain.value = settings.volume;
    master.connect(comp).connect(ctx.destination);

    sfxBus = ctx.createGain();
    sfxBus.gain.value = settings.sfx ? 0.55 : 0;
    sfxBus.connect(master);

    musicBus = ctx.createGain();
    musicBus.gain.value = settings.music ? 0.32 : 0;

    // "Underwater" = cut the high frequencies with a low-pass filter.
    const underwater = ctx.createBiquadFilter();
    underwater.type = "lowpass";
    underwater.frequency.value = 3800;
    musicBus.connect(underwater).connect(master);

    // A home-made reverb: a ConvolverNode needs an "impulse response",
    // which we fake with 2.5 s of fading random noise.
    reverb = ctx.createConvolver();
    const len = ctx.sampleRate * 2.5;
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    reverb.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    reverb.connect(wet).connect(master);

    // One second of white noise we can reuse for hats, snares and whooshes.
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const n = noiseBuf.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;

    // Background music: the music player's <audio> element if there's a
    // playlist (see player.js), otherwise the synthesized groove below.
    if (CONTENT.playlist && CONTENT.playlist.length) Song.attach(Player.el);
    else Music.start();
  }

  /* ---------- small building blocks -------------------------------- */

  // A tone that starts loud and fades out fast (an "envelope").
  // f0 → f1 lets the pitch slide, which makes blips feel springy.
  function tone({ type = "sine", f0 = 440, f1 = f0, dur = 0.1, vol = 0.3, at = 0, out = sfxBus, send = 0 }) {
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.004);         // fast attack
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);        // decay
    osc.connect(g).connect(out);
    if (send) { const s = ctx.createGain(); s.gain.value = send; g.connect(s).connect(reverb); }
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  // Filtered noise. Sweeping the filter frequency makes a "whoosh".
  function noise({ type = "bandpass", f0 = 1000, f1 = f0, q = 1, dur = 0.2, vol = 0.2, at = 0, out = sfxBus }) {
    const t = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filt = ctx.createBiquadFilter();
    filt.type = type;
    filt.Q.value = q;
    filt.frequency.setValueAtTime(f0, t);
    filt.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt).connect(g).connect(out);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  // Bubbles: a sine wave whose pitch shoots upward very quickly.
  function bubbles(count = 4, spread = 0.25) {
    for (let i = 0; i < count; i++) {
      const f = 350 + Math.random() * 500;
      tone({ f0: f, f1: f * 2.4, dur: 0.05 + Math.random() * 0.04, vol: 0.12, at: Math.random() * spread, send: 0.4 });
    }
  }

  /* ---------- the hover / cursor sound ---------------------------- */
  // Pick one by changing CURSOR_STYLE, save, refresh, and hover the menu.
  // `d` is a tiny random detune (±2%) so repeats don't sound robotic.
  // Tuning: lower f0/f1 = lower pitch, bigger dur = longer, vol = loudness.
  const CURSOR_STYLE = "bloop";
  const cursorStyles = {
    // A round, soft "pop", like a water drop. Two notes an octave apart
    // falling together give it body; the short muffled tick is the "click".
    pop(d) {
      tone({ type: "sine", f0: 660 * d, f1: 440 * d, dur: 0.08, vol: 0.32 });
      tone({ type: "triangle", f0: 330 * d, f1: 250 * d, dur: 0.06, vol: 0.14 });
      noise({ type: "lowpass", f0: 2500, dur: 0.015, vol: 0.05 });
    },
    // A dry wooden "tock", like tapping a desk. Short with no slide; the
    // quiet note at double the pitch is what makes it sound like wood.
    tock(d) {
      tone({ type: "triangle", f0: 520 * d, f1: 480 * d, dur: 0.05, vol: 0.3 });
      tone({ type: "sine", f0: 1040 * d, dur: 0.02, vol: 0.06 });
      noise({ type: "bandpass", f0: 1800, q: 2, dur: 0.02, vol: 0.08 });
    },
    // A low bubble "bloop" that slides UP, with a touch of reverb.
    // Fits the underwater theme.
    bloop(d) {
      tone({ type: "sine", f0: 300 * d, f1: 520 * d, dur: 0.07, vol: 0.3, send: 0.15 });
      tone({ type: "sine", f0: 600 * d, f1: 1040 * d, dur: 0.04, vol: 0.06 });
    },
    // The original: a bright 1.4 kHz blip + shimmer + hiss.
    bright(d) {
      tone({ type: "triangle", f0: 1400 * d, f1: 1150 * d, dur: 0.07, vol: 0.28 });
      tone({ type: "sine", f0: 2800 * d, f1: 2300 * d, dur: 0.04, vol: 0.08 });
      noise({ type: "highpass", f0: 6000, dur: 0.02, vol: 0.06 });
    },
  };

  /* ---------- the sound effects the UI calls ----------------------- */
  const sfx = {
    // Moving the cursor / hovering: plays the style chosen above.
    cursor(style = CURSOR_STYLE) {
      if (!ctx) return;
      const d = 1 + (Math.random() - 0.5) * 0.04;
      cursorStyles[style](d);
    },
    // Confirming: a quick rising arpeggio + airy whoosh.
    confirm() {
      if (!ctx) return;
      [880, 1320, 1760].forEach((f, i) => tone({ type: "triangle", f0: f, dur: 0.16, vol: 0.2, at: i * 0.035, send: 0.25 }));
      noise({ f0: 700, f1: 5000, q: 0.8, dur: 0.3, vol: 0.18 });
    },
    // Going back: a falling blip.
    back() {
      if (!ctx) return;
      tone({ type: "triangle", f0: 1300, f1: 600, dur: 0.11, vol: 0.24 });
      noise({ f0: 3000, f1: 500, q: 0.8, dur: 0.2, vol: 0.12 });
    },
    // Opening a screen: underwater swoosh + bubbles.
    open() {
      if (!ctx) return;
      noise({ type: "lowpass", f0: 300, f1: 2600, q: 4, dur: 0.45, vol: 0.32 });
      bubbles(5, 0.3);
    },
    // Title screen → menu: a shimmering chord.
    start() {
      if (!ctx) return;
      [554, 659, 831, 988, 1245].forEach((f, i) => tone({ type: "sine", f0: f, dur: 1.4, vol: 0.12, at: i * 0.05, send: 0.6 }));
      noise({ type: "lowpass", f0: 200, f1: 3000, q: 3, dur: 0.8, vol: 0.3 });
      bubbles(8, 0.6);
    },
    // ABOUT glass, hit 1: a dull "thunk" (the body of the hit) + a short,
    // dry snap (the crack itself). Kept low so it's punchy, not shrill.
    crack() {
      if (!ctx) return;
      tone({ type: "sine", f0: 170, f1: 70, dur: 0.16, vol: 0.45 });
      noise({ type: "bandpass", f0: 2200, f1: 900, q: 1.2, dur: 0.07, vol: 0.3 });
      tone({ type: "square", f0: 420, f1: 300, dur: 0.025, vol: 0.06, at: 0.03 });   // a second little tick
    },
    // ABOUT glass, hit 2: a low boom + a crash of noise that falls in pitch,
    // then a few glass "tinkles" landing at random times with some echo.
    shatter() {
      if (!ctx) return;
      tone({ type: "sine", f0: 130, f1: 45, dur: 0.3, vol: 0.5 });
      noise({ type: "bandpass", f0: 3200, f1: 700, q: 0.7, dur: 0.45, vol: 0.38 });
      noise({ type: "highpass", f0: 5000, dur: 0.12, vol: 0.12 });
      for (let i = 0; i < 9; i++) {
        const f = 1300 + Math.random() * 1500;
        tone({ type: "sine", f0: f, f1: f * 0.97, dur: 0.06 + Math.random() * 0.1, vol: 0.04 + Math.random() * 0.03, at: 0.08 + Math.random() * 0.55, send: 0.5 });
      }
    },

    // 🎯 YOUR TURN (Challenge 5) ------------------------------------------
    // This plays when you switch tabs (Q / E). Right now it just borrows
    // the cursor sound. Replace it with your OWN sound using tone(),
    // noise() and bubbles() above. Ideas:
    //   • a short "tick": tone({ type: "square", f0: 2000, dur: 0.03, vol: 0.1 })
    //   • a page-flip: noise({ f0: 4000, f1: 1500, dur: 0.12, vol: 0.15 })
    //   • combine two with `at:` to delay the second one a few ms.
    // Hint: lower f0 = lower pitch; bigger dur = longer sound.
    tab() {
      if (!ctx) return;
      sfx.cursor();
    },
  };

  /* ---------- settings used by the SYSTEM screen ------------------- */
  function set(key, value) {
    settings[key] = value;
    save();
    if (!ctx) return;
    const t = ctx.currentTime;
    if (key === "music") {
      musicBus.gain.setTargetAtTime(value ? 0.32 : 0, t, 0.2);
      Song.setOn(value);
    }
    if (key === "sfx") sfxBus.gain.setTargetAtTime(value ? 0.55 : 0, t, 0.05);
    if (key === "volume") master.gain.setTargetAtTime(value, t, 0.05);
  }

  /* =====================================================================
     SONG — routes the music player's <audio> element through our mixer.
     ---------------------------------------------------------------------
     player.js owns the <audio> element (which track, shuffle, skipping).
     Feeding it through createMediaElementSource() puts it INTO our Web
     Audio graph, so the SYSTEM screen's volume and music toggle control
     it too. `settings.music` is the one source of truth for on/off.
     ===================================================================== */
  const Song = (() => {
    let el = null, gain = null;
    // The loudest the song ever plays (volume slider at 100). The slider's
    // default, 50, gives 0.05: a quarter of the previous default (0.2).
    const LEVEL = 0.1;
    // The player's volume slider, 0..1. localStorage remembers it between
    // visits ("|| 0.5" can't be used here: a saved 0 would count as "missing").
    // The key is "musicVolume" (not the old "songVolume") because the scale
    // changed, so old saved values are ignored.
    const KEY = "musicVolume";
    const saved = parseFloat(localStorage.getItem(KEY));
    let vol = isNaN(saved) ? 0.5 : saved;
    const target = () => LEVEL * vol;
    return {
      getVolume: () => vol,
      setVolume(v) {
        vol = Math.min(Math.max(v, 0), 1);
        localStorage.setItem(KEY, vol);
        // setTargetAtTime glides to the new level in ~50 ms: no clicks while dragging.
        if (gain && settings.music) gain.gain.setTargetAtTime(target(), ctx.currentTime, 0.05);
      },
      attach(audioEl) {
        el = audioEl;
        gain = ctx.createGain();
        gain.gain.value = 0;
        ctx.createMediaElementSource(el).connect(gain).connect(master);
        if (!settings.music) return;
        el.play().catch(() => {});
        gain.gain.setTargetAtTime(target(), ctx.currentTime + 0.4, 0.8);   // slow fade-in
      },
      setOn(on) {
        if (!el) return;
        if (on) { el.play().catch(() => {}); gain.gain.setTargetAtTime(target(), ctx.currentTime, 0.3); }
        else { gain.gain.setTargetAtTime(0, ctx.currentTime, 0.15); setTimeout(() => !settings.music && el.pause(), 600); }
      },
    };
  })();

  /* =====================================================================
     MUSIC — an original looping groove, generated live.
     ---------------------------------------------------------------------
     It uses the "lookahead scheduler" pattern: every 25 ms we schedule any
     notes due in the next 100 ms using the audio clock (which is precise),
     instead of trusting setTimeout (which is not).
     ===================================================================== */
  const Music = (() => {
    const BPM = 95;
    const STEP = 60 / BPM / 4;     // one 16th note, in seconds
    const SWING = 0.12;            // delays every other 16th for a lazy feel

    // MIDI note numbers (60 = middle C). Key: C# minor.
    // Progression: C#m9 → Amaj9 → F#m9 → G#7sus4 → G#7
    const CHORDS = [
      [49, 56, 64, 68, 75],
      [45, 52, 61, 64, 71],
      [42, 52, 57, 61, 68],
      [44, 51, 61, 63, 66],
    ];
    const BASS = [37, 33, 30, 32];
    // C# minor pentatonic, for the sparkly melody notes.
    const SCALE = [73, 76, 78, 80, 83, 85, 88];

    let step = 0, nextTime = 0, timer = null;
    const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

    // A soft electric-piano-ish voice: sine + a quiet detuned triangle.
    function keys(midi, t, dur, vol) {
      [["sine", 0], ["triangle", 6]].forEach(([type, cents], k) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type; o.frequency.value = mtof(midi); o.detune.value = cents;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol * (k ? 0.35 : 1), t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(musicBus);
        const s = ctx.createGain(); s.gain.value = 0.5; g.connect(s).connect(reverb);
        o.start(t); o.stop(t + dur + 0.05);
      });
    }
    function bass(midi, t, dur) {
      const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = "triangle"; o.frequency.value = mtof(midi);
      f.type = "lowpass"; f.frequency.value = 500;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.5, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(f).connect(g).connect(musicBus);
      o.start(t); o.stop(t + dur + 0.05);
    }
    function kick(t) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(130, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      g.gain.setValueAtTime(0.9, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.connect(g).connect(musicBus);
      o.start(t); o.stop(t + 0.4);
    }
    function hit(t, { f = 8000, type = "highpass", dur = 0.04, vol = 0.1 }) {
      const src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = noiseBuf; fl.type = type; fl.frequency.value = f;
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(fl).connect(g).connect(musicBus);
      src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
    }

    // Deterministic "random" so the melody repeats like a written phrase.
    const rand = (seed) => { const x = Math.sin(seed * 999) * 10000; return x - Math.floor(x); };

    function schedule(s, t) {
      const bar = Math.floor(s / 16) % 4, pos = s % 16;
      if (s % 2) t += STEP * SWING;

      // drums: kick on 1 and the "and" of 3, snare on 2 and 4, swung hats
      if (pos === 0 || pos === 10 || (pos === 7 && bar % 2)) kick(t);
      if (pos === 4 || pos === 12) { hit(t, { f: 1800, type: "bandpass", dur: 0.14, vol: 0.28 }); }
      if (pos % 2 === 0) hit(t, { vol: pos % 4 ? 0.05 : 0.09 });

      // bass
      if (pos === 0) bass(BASS[bar], t, STEP * 6);
      if (pos === 10) bass(BASS[bar] + 12, t, STEP * 3);
      if (pos === 14) bass(BASS[bar] + 7, t, STEP * 2);

      // chords: a stab on 1, a softer one on the "and" of 2
      if (pos === 0) CHORDS[bar].forEach((m) => keys(m, t, STEP * 7, 0.07));
      if (pos === 6) CHORDS[bar].slice(1).forEach((m) => keys(m + 12, t, STEP * 3, 0.03));

      // melody sparkles: sparse, repeat every 4 bars
      const r = rand(s % 64);
      if (pos % 2 === 0 && r > 0.72) keys(SCALE[Math.floor(rand(s % 64 + 1) * SCALE.length)], t, STEP * 4, 0.05);
    }

    function tick() {
      while (nextTime < ctx.currentTime + 0.1) {
        schedule(step, nextTime);
        nextTime += STEP;
        step++;
      }
    }
    return {
      start() {
        nextTime = ctx.currentTime + 0.3;
        timer = setInterval(tick, 25);
      },
    };
  })();

  // isReady: has the audio engine started yet? (It can only start after a click or key press.)
  return { init, sfx, set, settings, isReady: () => !!ctx,
           getSongVolume: Song.getVolume, setSongVolume: Song.setVolume };
})();
