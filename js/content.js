/* =====================================================================
   content.js — YOUR DATA LIVES HERE
   ---------------------------------------------------------------------
   This is the only file you *need* to edit to make the site yours.
   Everything on screen is generated from this object by app.js.

   LEARNING NOTE: Separating "data" (what to show) from "code" (how to
   show it) is one of the most important ideas in programming. Change a
   value below, save, refresh the page — no other file needs to change.
   ===================================================================== */

const CONTENT = {
  // ---- Identity -------------------------------------------------------
  name: "ORLANDO HONG",          // Shown on the title screen & the giant vertical text
  role: "Computer Engineering Student",
  // The status box in the top-left: what you're up to right now.
  // Write it like a sentence; long ones wrap onto a second line.
  statusLabel: "CURRENT STATUS",
  status: "Studying for finals",

  // Optional: put a photo in /assets and set its path, e.g. "assets/me.jpg".
  // It gets an automatic white→cyan→blue "anime duotone" filter.
  // Leave it as null to use the built-in illustrated silhouette.
  portrait: null,

  // ---- Background media (optional) -------------------------------------
  // A looping video behind everything. Set to null to go back to the
  // code-drawn water and figure.
  // NOTE: the video and the song below are copyrighted game media. Fine on
  // your own computer; swap them for your own before publishing publicly.
  backgroundVideo: "assets/menu-loop.mp4",
  // Played once after the title screen: the splash and drop-in from the
  // start of the source video. It ends on exactly the frame the loop shows
  // at the same time, so the switch is invisible. null = skip the intro.
  introVideo: "assets/menu-intro.mp4",

  // ---- Music player playlist ---------------------------------------------
  // Put MP3 files in assets/music/ and add one line per song.
  // Leave the list empty ( playlist: [], ) to use the synthesized groove.
  playlist: [
    { title: "Color Your Night", artist: "Lotus Juice & Azumi Takahashi", src: "assets/music/color-your-night.mp3" },
    // { title: "Another Song", artist: "Someone", src: "assets/music/another-song.mp3" },
  ],

  // ---- Main menu ------------------------------------------------------
  // `id` must match a key in `screens` below. `hint` is the bottom-right help text.
  // `size` scales an item (the game makes some words bigger for rhythm).
  // `x` nudges an item left/right so the stack looks hand-placed, not robotic.
  menu: [
    { id: "about",      label: "ABOUT",       hint: "Who am I?",               size: 0.96, x: 0 },
    { id: "skills",     label: "SKILLS",      hint: "View Skills",             size: 0.90, x: 58 },
    { id: "projects",   label: "PROJECTS",    hint: "View Projects",           size: 1.14, x: 18 },
    { id: "experience", label: "EXPERIENCE",  hint: "View Work History",       size: 0.98, x: -8 },
    { id: "quests",     label: "QUESTS",      hint: "View Current Goals",      size: 1.00, x: 44 },
    { id: "social",     label: "SOCIAL LINK", hint: "View Social Links",       size: 1.10, x: 14 },
    { id: "calendar",   label: "CALENDAR",    hint: "View Timeline",           size: 1.06, x: -24 },
    { id: "system",     label: "SYSTEM",      hint: "View Settings",           size: 0.96, x: 34 },
  ],

  // ---- Screens --------------------------------------------------------
  screens: {
    // ABOUT uses the "roles list" layout: each role you play, with a level.
    //
    // PHOTOS: each role can have `photos`. The selected role's photo sits
    // behind frosted glass in the middle of the screen: click the glass (or
    // press Enter) to smash it. ‹ › arrows or ← → switch between photos.
    // Smashed photos stay revealed until you leave the page.
    //   • Put the image files in assets/about/ (jpg, png or webp).
    //   • The frame is landscape (3:2), so wide photos fit best; others get
    //     cropped around the middle.
    //   • A missing file shows a "No photo yet" card with the expected path.
    //   • Leave `photos` out (or empty) for a role with no photos.
    about: {
      title: "ABOUT",
      tagline: "BUILDING BETTER",
      bio: "Hi, I'm Orlando, a Computer Engineering Student at Illinois Tech. I love all things computer, as well as video games, lifting, and chatting it up with my friends! I'm currently an Electrical Engineer for Ameren, but eventually, I want to get into chip design.",
      roles: [
        { tag: "Me",     level: 21, name: "Orlando", text: "Trying to live my best life. Here's me! >",
          photos: [
            { src: "assets/about/me-1.jpg", caption: "Hi, it's me!" },
            { src: "assets/about/me-2.jpg", caption: "At the Bean with friends" },
            { src: "assets/about/me-3.jpg", caption: "Sushi night with the crew" },
          ] },
        { tag: "Dev",     level: 59, name: "Front-end Developer", text: "HTML, CSS, JavaScript and modern frameworks.",
          photos: [
            { src: "assets/about/dev-1.jpg", caption: "My desk setup" },
            { src: "assets/about/dev-2.jpg", caption: "This portfolio, early days" },
          ] },
        { tag: "Design",  level: 42, name: "UI Designer",         text: "Interfaces with motion and personality.",
          photos: [{ src: "assets/about/design-1.jpg", caption: "A design I'm proud of" }] },
        { tag: "Game",    level: 37, name: "Game Tinkerer",       text: "Small games and interactive experiments.",
          photos: [{ src: "assets/about/game-1.jpg", caption: "A game I made" }] },
        { tag: "Learn",   level: 63, name: "Lifelong Student",    text: "Always picking up something new.",
          photos: [{ src: "assets/about/learn-1.jpg", caption: "At Illinois Tech" }] },
        { tag: "Nerd",     level: 50, name: "Super Chud",       text: "I love Pokémon, Persona (obviously), and Overwatch.",
          photos: [{ src: "assets/about/fun-1.jpg", caption: "Movie night" }] },
        { tag: "Fun",     level: 50, name: "Media Enjoyer",       text: "Favorite Show: Naruto\nFavorite Movie: Knives Out",
          photos: [{ src: "assets/about/fun-1.jpg", caption: "Movie night" }] },
      ],
    },

    // SKILLS uses the "item list" layout with tabs (switch with Q / E or ← →).
    skills: {
      title: "SKILLS",
      tabs: [
        {
          name: "Languages",
          items: [
            { name: "JavaScript", qty: 8, text: "Daily driver. DOM, async, canvas, Web Audio." },
            { name: "HTML & CSS", qty: 9, text: "Layout, animation, responsive design." },
            { name: "Python",     qty: 6, text: "Scripts, automation, data wrangling." },
            { name: "Go",         qty: 4, text: "Small services and CLI tools." },
          ],
        },
        {
          name: "Frameworks",
          items: [
            { name: "React",   qty: 7, text: "Component-based UIs." },
            { name: "Node.js", qty: 6, text: "APIs and tooling." },
          ],
        },
        {
          name: "Tools",
          items: [
            { name: "Git",     qty: 8, text: "Branching, rebasing, reviewing." },
            { name: "Figma",   qty: 6, text: "Mockups and prototypes." },
            { name: "Roblox Studio", qty: 5, text: "Luau scripting and level building." },
          ],
        },
      ],
    },

    // PROJECTS uses the "quest table" layout. `url` opens when you press Enter.
    projects: {
      title: "PROJECTS",
      tabs: [
        {
          name: "Featured",
          items: [
            { no: 1, name: "This Portfolio",   status: "Done",        when: "2026", url: "#", text: "A game-menu inspired portfolio with WebGL water, synthesized audio and keyboard navigation." },
            { no: 2, name: "Project Two",      status: "In Progress", when: "2026", url: "",  text: "Describe what it does, what you built, and what you learned." },
            { no: 3, name: "Project Three",    status: "Done",        when: "2025", url: "",  text: "Link to a live demo or the repository." },
          ],
        },
        {
          name: "Experiments",
          items: [
            { no: 4, name: "Tiny Game Jam Entry", status: "Done", when: "2025", url: "", text: "Made in 48 hours." },
          ],
        },
      ],
    },

    // EXPERIENCE uses the "party" layout: one slanted bar per job/school.
    experience: {
      title: "EXPERIENCE",
      members: [
        { tag: "NOW",  name: "Company / School", role: "Your Role",      years: "2025–", a: 445, b: 321, color: "#5fd3ff", text: "What you did there, in one or two lines." },
        { tag: "PAST", name: "Another Place",    role: "Previous Role",  years: "2023–25", a: 360, b: 241, color: "#ff5fa2", text: "Impact, tools used, things you're proud of." },
        { tag: "PAST", name: "First Gig",        role: "Intern",         years: "2022",  a: 298, b: 184, color: "#ffd84a", text: "Where it all started." },
      ],
      statA: "XP",  // labels for the two yellow numbers on each bar (the game uses HP / SP)
      statB: "PR",
    },

    // QUESTS: current goals. Also the "quest table" layout.
    quests: {
      title: "QUESTS",
      tabs: [
        {
          name: "Goals",
          items: [
            { no: 96, name: "Finish this portfolio.",          status: "In Progress", when: "—", text: "Fill in content.js and publish it." },
            { no: 89, name: "Learn WebGL shaders.",            status: "In Progress", when: "—", text: "Start with the water shader in background.js." },
            { no: 88, name: "Ship a small game.",              status: "In Progress", when: "—", text: "Something playable in a browser." },
          ],
        },
        {
          name: "Cleared",
          items: [
            { no: 12, name: "Write my first program.", status: "Done", when: "—", text: "Hello, world." },
          ],
        },
      ],
    },

    // SOCIAL LINK: your profiles. Roman numerals are added automatically.
    social: {
      title: "SOCIAL LINK",
      links: [
        { name: "GitHub",   rank: 7,   sub: "@your-handle",       url: "https://github.com/" },
        { name: "LinkedIn", rank: 8,   sub: "Your Name",          url: "https://www.linkedin.com/" },
        { name: "Email",    rank: 8,   sub: "you@example.com",    url: "mailto:you@example.com" },
        { name: "Itch.io",  rank: "MAX", sub: "Games & jams",     url: "https://itch.io/" },
        { name: "Résumé",   rank: 9,   sub: "PDF download",       url: "" },
      ],
    },

    // CALENDAR: your timeline. Dates are "YYYY-MM-DD".
    calendar: {
      title: "CALENDAR",
      events: [
        { date: "2026-12-10", text: "Started building this portfolio" },
        { date: "2026-12-24", text: "Goal: publish the site" },
        { date: "2026-11-03", text: "Finished a course" },
        { date: "2026-11-17", text: "Game jam weekend" },
      ],
    },

    system: { title: "SYSTEM" },
  },

  // Link used by SYSTEM → "DOWNLOAD RÉSUMÉ". Put the PDF in /assets.
  resumeUrl: "",
};
