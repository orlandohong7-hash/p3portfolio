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
  // st.view is the photo viewer while it's open:
  //   { role, photo, hits, busy }  role = which role it belongs to,
  //   photo = which photo, hits = 0 (whole) / 1 (cracked) / 2 (broken).
  // It only counts while that role is still selected, so moving to another
  // role closes it automatically.
  about: {
    init: () => ({ idx: 0, view: null }),
    count: () => S.about.roles.length,
    hint(st) {
      const v = aboutView(st);
      if (v) return v.hits < 2 ? "Break the glass!" : "Nice shot.";
      return aboutPhotos(st.idx).length ? "Who am I?  ⏎ for photos" : "Who am I?";
    },
    render(st) {
      const r = S.about.roles[st.idx];
      const v = aboutView(st);
      const rows = S.about.roles.map((x, i) => `
        <div class="row si ${i === st.idx ? "sel" : ""}" data-idx="${i}" style="--i:${i}">
          <span class="tag">${esc(x.tag)}</span>
          <span class="lv"><small>Lv</small>${esc(x.level)}</span>
          <span class="nm">${esc(x.name)}</span>
        </div>`).join("");
      const n = aboutPhotos(st.idx).length;
      // While the viewer is open it takes the place of the bio + tagline.
      const right = v ? glassViewHTML(r, v) : `
        <div class="bio si" style="--i:6"><b>${esc(r.name)}</b>${esc(r.text)}<br><br>${esc(S.about.bio)}
          ${n ? `<span class="bio-photos" data-act="ok">◆ ${n} photo${n > 1 ? "s" : ""} behind glass · ⏎ to look</span>` : ""}</div>
        <div class="tagline si" style="--i:8">${esc(S.about.tagline)}</div>`;
      return `
        ${ghostArt("about-art")}
        ${bigTitle(S.about.title)}
        <div class="plist">${rows}</div>
        ${right}`;
    },

    // app.js calls this FIRST for every key/click on this screen. Return
    // true = "I handled it", false = "do the normal thing" (e.g. arrows).
    // `ev` is the click event (undefined for keys), used to find WHERE the
    // glass was hit.
    handle(action, st, ev) {
      const photos = aboutPhotos(st.idx);
      const v = aboutView(st);

      if (!v) {                                    // viewer closed
        if (action !== "ok" || !photos.length) return false;
        st.view = { role: st.idx, photo: 0, hits: 0, busy: false };
        Sound.sfx.confirm();
        App.renderScreen();
        return true;
      }
      if (action === "back") {                     // Esc closes the viewer, not the page
        st.view = null;
        Sound.sfx.back();
        App.renderScreen();
        return true;
      }
      if (action !== "ok" && action !== "glass") return false;
      // A click on the role list while this role's photos are open: nothing to do.
      if (ev && !ev.target.closest(".glass-view")) return true;
      if (v.busy) return true;                     // shards still flying

      const pane = document.querySelector(".gv-pane");
      if (v.hits === 0) {                          // HIT 1: crack
        v.hits = 1;
        const [x, y] = hitPoint(pane, ev);
        Glass.crack(pane, x, y);
        Sound.sfx.crack();
        App.updateHelp();
        return true;
      }
      if (v.hits === 1) {                          // HIT 2: shatter
        v.hits = 2;
        v.busy = true;
        const r = pane.getBoundingClientRect();
        Background.burst(ev ? ev.clientX : r.left + r.width / 2, ev ? ev.clientY : r.top + r.height / 2, 30);
        Sound.sfx.shatter();
        pane.closest(".glass-view").classList.add("broken");   // caption slides in (CSS)
        Glass.shatter(pane).then(() => { v.busy = false; });
        App.updateHelp();
        return true;
      }
      // Already broken: next photo under fresh glass, or close after the last.
      if (v.photo + 1 < photos.length) {
        Object.assign(v, { photo: v.photo + 1, hits: 0 });
        Sound.sfx.open();
      } else {
        st.view = null;
        Sound.sfx.back();
      }
      App.renderScreen();
      return true;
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
    confirm: (st) => openUrl(S.social.links[st.idx].url),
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
        ${cur.url ? `<div class="social-open si" style="--i:6">⏎ Open ${esc(cur.name)}</div>` : ""}`;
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
      return [
        { label: "MUSIC", val: s.music ? "ON" : "OFF", size: 1.0, x: 0 },
        { label: "SOUND FX", val: s.sfx ? "ON" : "OFF", size: 1.05, x: 24 },
        { label: "VOLUME", val: vol, size: 0.95, x: 10 },
        { label: "RÉSUMÉ", val: "", size: 1.1, x: 30 },
        { label: "RETURN to TITLE", val: "", size: 0.9, x: 0 },
      ];
    },
    count() { return this.options().length; },
    hint: (st) => ["Toggle music", "Toggle sound effects", "Adjust volume with ← → (or click)", "Download my résumé", "Back to the title screen"][st.idx],
    move(st, dx, dy) {
      if (dy || st.idx !== 2) return false;                       // only VOLUME uses left/right
      Sound.set("volume", Math.min(1, Math.max(0, Math.round((Sound.settings.volume + dx * 0.1) * 10) / 10)));
      Sound.sfx.cursor();
      return true;
    },
    confirm(st) {
      if (st.idx === 0) Sound.set("music", !Sound.settings.music);
      if (st.idx === 1) Sound.set("sfx", !Sound.settings.sfx);
      // Enter / click on VOLUME: +10%, and after 100% wrap back to 0.
      // (`% 11` keeps the step count in 0..10, then /10 turns it into 0..1.)
      if (st.idx === 2) Sound.set("volume", (Math.round(Sound.settings.volume * 10) + 1) % 11 / 10);
      if (st.idx === 3) openUrl(CONTENT.resumeUrl);
      if (st.idx === 4) App.toTitle();
    },
    render(st) {
      const items = this.options().map((o, i) => `
        <li class="${i === st.idx ? "sel" : ""}" data-idx="${i}" style="--size:${o.size};--x:${o.x};--i:${i}">
          <span class="w w-pink"></span><span class="w w-white"></span><span class="w w-red"></span>
          <span class="lbl" data-t="${esc(o.label)}">${esc(o.label)}</span><span class="val">${esc(o.val)}</span>
        </li>`).join("");
      return `
        <div class="sys-white"></div>
        <div class="sys-word">SYSTEM</div>
        <div class="sys-circle si"></div>
        <ul class="commands sys">${items}</ul>`;
    },
  },
};

// ABOUT helpers --------------------------------------------------------------
const aboutPhotos = (i) => S.about.roles[i].photos || [];
// The open viewer, but only if it belongs to the selected role.
const aboutView = (st) => (st.view && st.view.role === st.idx ? st.view : null);

// Where was the glass hit, in pixels inside the pane? A click on the pane
// itself has offsetX/offsetY (already measured inside the pane, even though
// the pane is scaled and tilted). For a key press, pick a spot near the middle.
function hitPoint(pane, ev) {
  if (ev && ev.target === pane) return [ev.offsetX, ev.offsetY];
  const w = pane.offsetWidth, h = pane.offsetHeight;
  return [w * (0.35 + Math.random() * 0.3), h * (0.35 + Math.random() * 0.3)];
}

// The photo frame: the photo at the bottom, the glass pane on top of it,
// and the caption bar underneath (hidden until the glass breaks).
// If the image file is missing, onerror swaps in a "No photo yet" card.
function glassViewHTML(role, v) {
  const photos = role.photos, p = photos[v.photo];
  const last = v.photo + 1 >= photos.length;
  return `
    <div class="glass-view" data-act="glass">
      <div class="gv-frame">
        <div class="gv-photo">
          <img src="${esc(p.src)}" alt="${esc(p.caption)}" onerror="this.parentNode.classList.add('missing')">
          <div class="gv-missing"><b>No photo yet</b><span>Put your picture here:</span><code>${esc(p.src)}</code></div>
        </div>
        <div class="gv-pane">
          <span class="gv-prompt"><b class="p1">HIT IT!</b><b class="p2">AGAIN!</b><small>click the glass or press ⏎</small></span>
        </div>
      </div>
      <div class="gv-caption">
        <span class="tag">${esc(role.tag)}</span><span class="txt">${esc(p.caption)}</span>
        <span class="gv-count">${v.photo + 1}/${photos.length}</span>
        <span class="gv-next">⏎ ${last ? "Close" : "Next"}</span>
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
