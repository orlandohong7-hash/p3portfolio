/* =====================================================================
   screens.js — one object per sub-screen (ABOUT, SKILLS, PROJECTS...)
   ---------------------------------------------------------------------
   Every screen follows the same small "interface", so app.js can treat
   them all alike:

     init()            → returns this screen's starting state { idx, tab }
     render(st)        → returns an HTML string for the current state
     count(st)         → how many selectable rows (for ↑ ↓)
     tabCount(st)      → how many tabs (for Q / E), 0 if none
     confirm(st)       → what Enter does (optional)
     move(st, dx, dy)  → custom arrow handling (optional, e.g. calendar)
     hint(st)          → bottom-right help text

   LEARNING NOTE: this is called "polymorphism" — different objects with
   the same method names. To add a NEW screen, copy one of these, give it
   a new key, and add a matching entry to CONTENT.menu.
   ===================================================================== */

// Escape text before putting it into HTML, so a "<" in your content
// can't break the page. Always do this with data you didn't hard-code.
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// 🎯 YOUR TURN (Challenge 2) ------------------------------------------------
// Turn a number into Roman numerals for the SOCIAL LINK cards:
//   toRoman(1) → "I", toRoman(4) → "IV", toRoman(9) → "IX", toRoman(14) → "XIV"
// Right now it just returns the plain number, so the cards show 1, 2, 3...
// Hint: make a list of pairs from big to small:
//   [[10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]]
// then loop: while n >= value, add the letters and subtract the value.
function toRoman(n) {
  return String(n);
}

// Shared pieces -------------------------------------------------------------
const bigTitle = (t) => `<div class="big-title">${esc(t)}</div>`;

function tabsHTML(names, tab, left, top) {
  if (!names || names.length < 2) return "";
  const dots = names.map((_, i) => `<i class="${i === tab ? "on" : ""}"></i>`).join("");
  return `
    <div class="tabs si" style="left:${left}px;top:${top}px">
      <span class="kc prev" data-act="prevTab">Q</span>
      <div><div class="tname">${esc(names[tab])}</div><div class="dots">${dots}</div></div>
      <span class="kc next" data-act="nextTab">E</span>
    </div>`;
}

// A faded copy of the portrait used as background art on some screens.
const ghostArt = (cls) => `<div class="${cls}">${App.portraitHTML()}</div>`;

const S = CONTENT.screens;

const Screens = {
  /* ---------------- ABOUT : roles list + breakable photo glass -------- */
  // The photo frame is always on screen and shows the SELECTED role's photos.
  //   st.photo[role] = which photo that role is on (0, 1, ...)
  //   st.broken["role-photo"] = true once that photo's glass is smashed,
  //   so it stays revealed when you come back to it.
  about: {
    init: () => ({ idx: 0, photo: {}, broken: {}, dir: 0 }),
    count: () => S.about.roles.length,
    hint(st) {
      if (!aboutPhotos(st.idx).length) return "Who am I?";
      return aboutBroken(st) ? "Who am I?" : "Who am I?  Smash the glass!";
    },
    render(st) {
      const r = S.about.roles[st.idx];
      const rows = S.about.roles.map((x, i) => `
        <div class="row si ${i === st.idx ? "sel" : ""}" data-idx="${i}" style="--i:${i}">
          <span class="tag">${esc(x.tag)}</span>
          <span class="lv"><small>Lv</small>${esc(x.level)}</span>
          <span class="nm">${esc(x.name)}</span>
        </div>`).join("");
      return `
        ${ghostArt("about-art")}
        ${bigTitle(S.about.title)}
        <div class="plist">${rows}</div>
        ${aboutPhotos(st.idx).length ? glassViewHTML(st) : ""}
        <div class="bio si" style="--i:6"><b>${esc(r.name)}</b>${esc(r.text)}<hr class="bio-split">${esc(S.about.bio)}</div>
        <div class="tagline si" style="--i:8">${esc(S.about.tagline)}</div>`;
    },

    // app.js calls this FIRST for every key/click on this screen. Return
    // true = "I handled it", false = "do the normal thing" (↑ ↓, Esc...).
    // `ev` is the click event (undefined for keys), used to find WHERE the
    // glass was hit.
    handle(action, st, ev) {
      const n = aboutPhotos(st.idx).length;
      if (!n) return false;

      // ← → or the arrow buttons: previous / next photo (wraps around).
      const step = { left: -1, prevPhoto: -1, right: 1, nextPhoto: 1 }[action];
      if (step) {
        if (n < 2) return true;
        st.photo[st.idx] = (aboutPhotoIdx(st) + step + n) % n;
        st.dir = step;                       // which side the new photo slides in from
        Sound.sfx.cursor();
        App.renderScreen();
        return true;
      }

      // A click on the glass, or Enter: smash it. (Enter on a photo that's
      // already revealed goes to the next one instead.)
      const byKey = action === "ok" && !ev;
      if (action === "glass" || byKey) {
        if (aboutBroken(st)) return byKey && n > 1 ? this.handle("nextPhoto", st) : true;
        const pane = document.querySelector(".gv-pane");
        const [x, y] = hitPoint(pane, ev);
        st.broken[aboutKey(st)] = true;
        const r = pane.getBoundingClientRect();
        Background.burst(ev ? ev.clientX : r.left + x, ev ? ev.clientY : r.top + y, 30);
        Sound.sfx.crack();                   // the hit...
        Sound.sfx.shatter();                 // ...and the burst, together: no delay
        pane.closest(".glass-view").classList.add("broken");   // caption appears (CSS)
        Glass.smash(pane, x, y);
        App.updateHelp();
        return true;
      }
      // Clicking a role row (it's already been selected by app.js): nothing more.
      return action === "ok";
    },
  },

  /* ---------------- SKILLS : item list with tabs ---------------------- */
  skills: {
    init: () => ({ idx: 0, tab: 0 }),
    tabCount: () => S.skills.tabs.length,
    count: (st) => S.skills.tabs[st.tab].items.length,
    hint: () => "Which skill do you want to view?",
    render(st) {
      const tab = S.skills.tabs[st.tab];
      const it = tab.items[st.idx];
      const rows = tab.items.map((x, i) => `
        <div class="row si ${i === st.idx ? "sel" : ""}" data-idx="${i}" style="--i:${i}">
          <span class="ico"></span><span class="name">${esc(x.name)}</span>
          <span class="pill">Lv ${esc(x.qty)}</span>
        </div>`).join("");
      const meter = Array.from({ length: 10 }, (_, k) => `<i class="${k < it.qty ? "on" : ""}"></i>`).join("");
      return `
        ${ghostArt("ghost-art")}
        ${bigTitle(S.skills.title)}
        ${tabsHTML(S.skills.tabs.map((t) => t.name), st.tab, 640, 110)}
        <div class="ilist">${rows}</div>
        <div class="desc si" style="--i:8"><span class="info">Info</span>
          <span>${esc(it.text)}<br><span class="meter">${meter}</span></span></div>`;
    },
  },

  /* ---------------- PROJECTS : quest table ---------------------------- */
  projects: questTable("projects", "Which project do you want to view?", "Year"),

  /* ---------------- QUESTS : quest table ------------------------------ */
  quests: questTable("quests", "Which quest do you want to view?", "Deadline"),

  /* ---------------- EXPERIENCE : party bars --------------------------- */
  experience: {
    init: () => ({ idx: 0 }),
    count: () => S.experience.members.length,
    hint: () => "Whose record do you want to view?",
    render(st) {
      const E = S.experience;
      const m = E.members[st.idx];
      const initials = (s) => s.split(/\s+/).filter((w) => /^[a-z]/i.test(w)).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
      const rows = E.members.map((x, i) => `
        <div class="row si ${i === st.idx ? "sel" : ""}" data-idx="${i}" style="--i:${i}">
          <span class="tag">${esc(x.tag)}</span>
          <span class="face" style="background:${esc(x.color)}">${esc(initials(x.name))}</span>
          <span class="who"><b>${esc(x.name)}</b><small>${esc(x.role)}</small></span>
          <span class="lv"><small>yrs</small>${esc(x.years)}</span>
          <span class="stat"><small>${esc(E.statA)}</small>${esc(x.a)}</span>
          <span class="stat b"><small>${esc(E.statB)}</small>${esc(x.b)}</span>
        </div>`).join("");
      return `
        ${bigTitle(E.title)}
        <div class="party">${rows}</div>
        <div class="party-detail si" style="--i:5"><h3>${esc(m.name)}</h3><h4>${esc(m.role)} · ${esc(m.years)}</h4><p>${esc(m.text)}</p></div>`;
    },
  },

  /* ---------------- SOCIAL LINK : cards ------------------------------- */
  social: {
    init: () => ({ idx: 0 }),
    count: () => S.social.links.length,
    hint: () => "Whose link do you want to open?",
    // Email links copy the address instead of opening a mail app (most
    // visitors use webmail, so a mailto: link often does nothing for them).
    confirm(st) {
      const url = S.social.links[st.idx].url;
      if (url.startsWith("mailto:")) copyEmail(url);
      else openUrl(url);
    },
    render(st) {
      const cards = S.social.links.map((x, i) => `
        <div class="card si ${i === st.idx ? "sel" : ""}" data-idx="${i}" style="--i:${i}">
          <span class="num">${esc(toRoman(i + 1))}</span>
          <span class="nm">${esc(x.name)}</span>
          <span class="rk"><small>RANK</small>${esc(x.rank)}</span>
          <span class="sub">${esc(x.sub)}</span>
        </div>`).join("");
      const cur = S.social.links[st.idx];
      return `
        ${ghostArt("ghost-art right")}
        <div class="social-word">${esc(S.social.title)}</div>
        <div class="slist"><h2 class="si">LIST</h2>${cards}</div>
        ${cur.url ? `<div class="social-open si" style="--i:6">⏎ ${cur.url.startsWith("mailto:") ? "Copy email" : `Open ${esc(cur.name)}`}</div>` : ""}`;
    },
  },

  /* ---------------- CALENDAR ----------------------------------------- */
  calendar: {
    init() {
      const d = new Date();
      return { y: d.getFullYear(), m: d.getMonth(), d: d.getDate() };
    },
    count: () => 0,
    tabCount: () => 0,
    hint: () => "Which day do you want to view?",
    // Arrows move the selected day; Q / E change month.
    move(st, dx, dy) {
      const date = new Date(st.y, st.m, st.d + dx + dy * 7);
      Object.assign(st, { y: date.getFullYear(), m: date.getMonth(), d: date.getDate() });
      return true;
    },
    changeTab(st, dir) {
      const date = new Date(st.y, st.m + dir, 1);
      Object.assign(st, { y: date.getFullYear(), m: date.getMonth(), d: 1 });
    },
    render(st) {
      const pad = (n) => String(n).padStart(2, "0");
      const key = (d) => `${st.y}-${pad(st.m + 1)}-${pad(d)}`;
      const events = S.calendar.events;
      const first = new Date(st.y, st.m, 1).getDay();           // 0 = Sunday
      const days = new Date(st.y, st.m + 1, 0).getDate();       // day 0 of next month = last day of this one
      const today = new Date();
      const isToday = (d) => today.getFullYear() === st.y && today.getMonth() === st.m && today.getDate() === d;

      let cells = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"]
        .map((w, i) => `<div class="wd ${i === 0 ? "sun" : i === 6 ? "sat" : ""}">${w}</div>`).join("");
      cells += "<div></div>".repeat(first);
      for (let d = 1; d <= days; d++) {
        const dow = (first + d - 1) % 7;
        const cls = [dow === 0 && "sun", dow === 6 && "sat", d === st.d && "sel", isToday(d) && "today",
          events.some((e) => e.date === key(d)) && "ev"].filter(Boolean).join(" ");
        cells += `<div class="d ${cls}" data-day="${d}">${d}</div>`;
      }
      const todays = events.filter((e) => e.date === key(st.d));
      const dname = new Date(st.y, st.m, st.d).toLocaleDateString("en", { weekday: "short" });
      const mm = (o) => ((st.m + o + 12) % 12) + 1;
      return `
        <div class="cal-blob"></div>
        <div class="cal-head si"><h2>${esc(S.calendar.title)}</h2></div>
        <div class="cal-side prev si" data-act="prevTab">${mm(-1)}<kbd>‹Q</kbd></div>
        <div class="cal-month si" style="--i:1">${st.m + 1}</div>
        <div class="cal-year">${st.y}</div>
        <div class="cal-side next si" style="--i:2" data-act="nextTab"><kbd>E›</kbd>${mm(1)}</div>
        <div class="cal-grid si" style="--i:3">${cells}</div>
        <div class="cal-events si" style="--i:5">
          <span class="date">${st.m + 1}/${st.d} (${dname})</span>
          ${todays.length ? todays.map((e) => `<p>${esc(e.text)}</p>`).join("") : "<p>Nothing in particular</p>"}
        </div>`;
    },
  },

  /* ---------------- SYSTEM : settings --------------------------------- */
  system: {
    init: () => ({ idx: 0 }),
    options() {
      const s = Sound.settings;
      const vol = "▮".repeat(Math.round(s.volume * 10)) + "▯".repeat(10 - Math.round(s.volume * 10));
      // id = what the row does (so the code below doesn't depend on row
      // order: move a row up or down here and everything still works).
      // size = font scale, x = sideways nudge (px), white = paler text.
      // The staggered x and the mix of cyan/white rows copy the game's list.
      return [
        { id: "music",  label: "MUSIC",    val: s.music ? "ON" : "OFF", size: 0.9, x: 70 },
        { id: "sfx",    label: "SOUND FX", val: s.sfx ? "ON" : "OFF", size: 0.9, x: 40, white: true },
        { id: "volume", label: "VOLUME",   val: vol, size: 0.85, x: 30, bars: true },
        { id: "accent", label: "ACCENT",   val: `‹ ${Prefs.accentName()} ›`, size: 0.85, x: 55, white: true },
        { id: "motion", label: "MOTION",   val: Prefs.settings.calm ? "CALM" : "FULL", size: 0.85, x: 45 },
        { id: "resume", label: "RÉSUMÉ",   val: "", size: 0.95, x: 60, white: true },
        { id: "title",  label: "RETURN to TITLE", val: "", size: 0.8, x: 0 },
      ];
    },
    count() { return this.options().length; },
    current(st) { return this.options()[st.idx].id; },
    hint(st) {
      return {
        music: "Toggle music", sfx: "Toggle sound effects", volume: "Adjust volume with ← → (or click)",
        accent: "Pick a highlight color with ← → (or click)", motion: "Calm = no floating shards, quicker animations",
        resume: "Download my résumé", title: "Back to the title screen",
      }[this.current(st)];
    },
    // ← → on VOLUME, ACCENT and MOTION change the value. Anything else: not ours.
    move(st, dx, dy) {
      const id = this.current(st);
      if (dy || !["volume", "accent", "motion"].includes(id)) return false;
      if (id === "volume") Sound.set("volume", Math.min(1, Math.max(0, Math.round((Sound.settings.volume + dx * 0.1) * 10) / 10)));
      if (id === "accent") Prefs.cycleAccent(dx);
      if (id === "motion") Prefs.set("calm", !Prefs.settings.calm);
      Sound.sfx.cursor();
      return true;
    },
    confirm(st) {
      const id = this.current(st);
      if (id === "music") Sound.set("music", !Sound.settings.music);
      if (id === "sfx") Sound.set("sfx", !Sound.settings.sfx);
      // Enter / click on VOLUME: +10%, and after 100% wrap back to 0.
      // (`% 11` keeps the step count in 0..10, then /10 turns it into 0..1.)
      if (id === "volume") Sound.set("volume", (Math.round(Sound.settings.volume * 10) + 1) % 11 / 10);
      if (id === "accent") Prefs.cycleAccent(1);
      if (id === "motion") Prefs.set("calm", !Prefs.settings.calm);
      if (id === "resume") openUrl(CONTENT.resumeUrl);
      if (id === "title") App.toTitle();
    },
    render(st) {
      const items = this.options().map((o, i) => `
        <li class="${i === st.idx ? "sel" : ""} ${o.white ? "white" : ""} ${o.bars ? "bars" : ""}" data-idx="${i}" style="--size:${o.size};--x:${o.x};--i:${i}">
          <span class="w w-pink"></span><span class="w w-white"></span>
          <span class="lbl" data-t="${esc(o.label)}">${esc(o.label)}</span><span class="val">${esc(o.val)}</span>
        </li>`).join("");
      // The picture is one SVG in the page's 1600×900 coordinates:
      //   • a white sheet with a round HOLE where the big circle goes
      //     (a <mask>: white parts of the mask show, black parts are cut out)
      //   • the giant black "SYSTEM", bent along an arc with <textPath>,
      //     cut by the same mask so it slips UNDER the circle's edge
      //   • the circle itself: see-through navy, so the water shows faintly.
      // Circle: centre (1300, -35), radius 800 (measured from the game clip).
      // Word arc: centre (1068, 42), radius 914. It's a different centre on
      // purpose: the word starts away from the circle on the left and tucks
      // under it lower down, like in the game.
      return `
        <svg class="sys-art" viewBox="0 0 1600 900" aria-hidden="true">
          <defs>
            <mask id="sysHole" maskUnits="userSpaceOnUse" x="-3000" y="-3000" width="7600" height="6900">
              <rect x="-3000" y="-3000" width="7600" height="6900" fill="#fff"/>
              <circle class="sys-disc" cx="1300" cy="-35" r="800" fill="#000"/>
            </mask>
            <radialGradient id="sysFill" gradientUnits="userSpaceOnUse" cx="1300" cy="-35" r="800">
              <stop offset="0"    stop-color="#0a48d0" stop-opacity=".85"/>
              <stop offset=".35"  stop-color="#0628a8" stop-opacity=".92"/>
              <stop offset=".52"  stop-color="#000c83" stop-opacity=".95"/>
              <stop offset=".94"  stop-color="#000c83" stop-opacity=".95"/>
              <stop offset="1"    stop-color="#1a3ad0"/>
            </radialGradient>
            <path id="sysArc" d="M 209 355 A 914 914 0 0 0 1927 355"/>
          </defs>
          <g mask="url(#sysHole)">
            <rect class="sys-sheet" x="-3000" y="-3000" width="7600" height="6900"/>
            <g class="sys-flecks">
              <polygon points="880,640 925,628 902,668" fill="#ff2a4a"/>
              <polygon points="935,690 955,672 962,700" fill="#ff5fa2"/>
              <polygon points="600,560 640,575 612,600" fill="#9fe6ff"/>
              <polygon points="660,640 700,628 690,668" fill="#c6f1ff"/>
              <polygon points="150,700 185,690 168,725" fill="#ffc2dc"/>
            </g>
            <text class="sys-word"><textPath href="#sysArc" startOffset="60">SYSTEM</textPath></text>
          </g>
          <circle class="sys-disc sys-circle" cx="1300" cy="-35" r="800" fill="url(#sysFill)"/>
        </svg>
        <ul class="commands sys">${items}</ul>`;
    },
  },
};

// ABOUT helpers --------------------------------------------------------------
const aboutPhotos = (i) => S.about.roles[i].photos || [];
const aboutPhotoIdx = (st) => st.photo[st.idx] || 0;                 // which photo this role is on
const aboutKey = (st) => `${st.idx}-${aboutPhotoIdx(st)}`;           // e.g. "0-1" = role 0, photo 1
const aboutBroken = (st) => !!st.broken[aboutKey(st)];

// Where was the glass hit, in pixels inside the pane? A click on the pane
// itself has offsetX/offsetY (already measured inside the pane, even though
// the pane is scaled and tilted). For a key press, pick a spot near the middle.
function hitPoint(pane, ev) {
  if (ev && ev.target === pane) return [ev.offsetX, ev.offsetY];
  const w = pane.offsetWidth, h = pane.offsetHeight;
  return [w * (0.35 + Math.random() * 0.3), h * (0.35 + Math.random() * 0.3)];
}

// The photo is a POLAROID: a white card with a square photo window and a
// thick strip at the bottom where the caption is "handwritten".
//   .gv-frame    the white card (it jolts when the glass is hit)
//   .gv-window   the square hole: the photo, and the glass pane on top
//                (left out once it's been smashed)
//   .gv-caption  the bottom strip: caption + the role's tag as a sticker
//   .gv-count    "1 / 3" on a strip of tape at the top; ‹ › arrows on the sides
// If the image file is missing, onerror swaps in a "No photo yet" card.
//
// Each photo can have an optional `pos` in content.js to choose which part
// shows in the square, e.g. pos: "50% 20%" = keep the TOP of a tall photo.
// (It's CSS object-position: "left/right %  top/bottom %", 50% 50% = middle.)
const TILTS = [-3, 2.5, -1.5, 3.5];          // each photo leans a bit differently, like a real pile
function glassViewHTML(st) {
  const role = S.about.roles[st.idx], photos = role.photos;
  const i = aboutPhotoIdx(st), p = photos[i], broken = aboutBroken(st);
  const from = st.dir < 0 ? "from-left" : st.dir > 0 ? "from-right" : "";
  st.dir = 0;                                // only slide on the redraw right after ← →
  const arrows = photos.length > 1 ? `
        <button class="gv-arrow prev" data-act="prevPhoto" aria-label="Previous photo">‹</button>
        <button class="gv-arrow next" data-act="nextPhoto" aria-label="Next photo">›</button>` : "";
  const pos = p.pos ? ` style="object-position:${esc(p.pos)}"` : "";
  return `
    <div class="glass-view ${broken ? "broken" : ""} ${from}" style="--tilt:${TILTS[i % TILTS.length]}deg">
      <div class="gv-frame">
        <div class="gv-window">
          <div class="gv-photo">
            <img src="${esc(p.src)}" alt="${esc(p.caption)}"${pos} onerror="this.parentNode.classList.add('missing')">
            <div class="gv-missing"><b>No photo yet</b><span>Put your picture here:</span><code>${esc(p.src)}</code></div>
          </div>
          ${broken ? "" : `<div class="gv-pane" data-act="glass">
            <span class="gv-prompt"><b>SMASH IT!</b><small>click the glass</small></span>
          </div>`}
        </div>
        <div class="gv-caption">
          <span class="txt">${esc(p.caption)}</span>
          <span class="tag">${esc(role.tag)}</span>
        </div>
        <span class="gv-count">${i + 1} / ${photos.length}</span>
        ${arrows}
      </div>
    </div>`;
}

// Projects and Quests share one layout, so a function builds both.
// (A function that returns an object is called a "factory".)
function questTable(key, hint, whenLabel) {
  const data = () => S[key];
  return {
    init: () => ({ idx: 0, tab: 0 }),
    tabCount: () => data().tabs.length,
    count: (st) => data().tabs[st.tab].items.length,
    hint: () => hint,
    confirm: (st) => openUrl(data().tabs[st.tab].items[st.idx].url),
    render(st) {
      const tab = data().tabs[st.tab];
      const it = tab.items[st.idx];
      const rows = tab.items.map((x, i) => `
        <div class="row si ${i === st.idx ? "sel" : ""}" data-idx="${i}" style="--i:${i + 1}">
          <span class="no">${esc(x.no)}</span><span>${esc(x.name)}</span>
          <span class="when">${esc(x.when)}</span>
          <span class="chip ${x.status === "Done" ? "done" : ""}">✓ ${esc(x.status)}</span>
        </div>`).join("");
      return `
        ${ghostArt("ghost-art right")}
        ${bigTitle(data().title)}
        ${tabsHTML(data().tabs.map((t) => t.name), st.tab, 760, 140)}
        <div class="qtable">
          <div class="head si"><span>No.</span><span>${key === "projects" ? "Project" : "Quest"}</span><span style="text-align:center">${whenLabel}</span><span>Status</span></div>
          ${rows}
        </div>
        <div class="task si" style="--i:8"><h3>Details</h3><p>${esc(it.text)}</p>
          ${it.url ? `<p class="go">⏎ Open link</p>` : ""}</div>`;
    },
  };
}

function openUrl(url) {
  if (url && url !== "#") window.open(url, "_blank", "noopener");
}

// "mailto:you@example.com?subject=Hi" → copies "you@example.com".
// navigator.clipboard only works on https:// pages and localhost. If it's
// missing or the browser says no, fall back to opening the mail app.
function copyEmail(url) {
  const addr = decodeURIComponent(url.slice("mailto:".length).split("?")[0]);
  if (!navigator.clipboard) return openUrl(url);
  navigator.clipboard.writeText(addr).then(
    () => App.toast(`✓ Copied ${addr}`),
    () => openUrl(url),
  );
}
