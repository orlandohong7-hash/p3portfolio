/* =====================================================================
   prefs.js — display settings from the SYSTEM screen (`Prefs`)
   ---------------------------------------------------------------------
   Two settings, saved in localStorage so they survive a refresh:

     accent  which highlight colors the site uses (the red selection
             stripe and the pink arrows / edges). An index into ACCENTS.
     calm    true = "calm motion": no floating shards, and entrance
             animations finish instantly. Starts ON for people whose
             computer asks for reduced motion.

   It's loaded in <head> (before the page draws), so a saved accent is
   already applied on the very first frame: no flash of the wrong color.

   LEARNING NOTE: the colors work because the CSS uses var(--red) and
   var(--pink) everywhere. Changing a CSS variable on <html> recolors
   every element that uses it, all at once. Add your own accents below!
   ===================================================================== */
const Prefs = (() => {
  // name = what SYSTEM shows. red = the main highlight, pink = the softer one.
  const ACCENTS = [
    { name: "RED",    red: "#ff1f3d", pink: "#ff5fa2" },   // the default, sampled from the video
    { name: "GOLD",   red: "#ff9f0a", pink: "#ffd84a" },
    { name: "GREEN",  red: "#10c965", pink: "#6dffad" },
    { name: "VIOLET", red: "#9b3dff", pink: "#d39bff" },
  ];

  const KEY = "displaySettings";
  const settings = Object.assign(
    { accent: 0, calm: matchMedia("(prefers-reduced-motion: reduce)").matches },
    JSON.parse(localStorage.getItem(KEY) || "{}")
  );

  // Push the settings onto the page.
  function apply() {
    const a = ACCENTS[settings.accent] || ACCENTS[0];
    const html = document.documentElement;
    html.style.setProperty("--red", a.red);
    html.style.setProperty("--pink", a.pink);
    html.classList.toggle("calm", settings.calm);   // CSS hides the shards etc. (search "html.calm")
  }

  function set(key, value) {
    settings[key] = value;
    localStorage.setItem(KEY, JSON.stringify(settings));
    apply();
  }

  // Step through the accents: dir = +1 (next) or -1 (previous), wrapping around.
  function cycleAccent(dir) {
    set("accent", (settings.accent + dir + ACCENTS.length) % ACCENTS.length);
  }

  apply();
  return { settings, set, cycleAccent, accentName: () => (ACCENTS[settings.accent] || ACCENTS[0]).name };
})();
