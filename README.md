# Portfolio — Persona-style menu

My personal portfolio site, styled after a game pause menu. Plain HTML, CSS and
JavaScript: no build step, no dependencies.

## Run it

You need Python 3. From this folder:

```powershell
py serve.py
```

Then open http://localhost:5173. Edit a file, save, refresh.

Use `serve.py`, not `py -m http.server`: the built-in server can't jump around
inside videos, which breaks the intro's hand-off to the menu loop.

## Where things are

- `js/content.js`: all my text, links, menu entries and playlist. Start here.
- `LEARN.md`: how every part works, plus coding challenges.
- `assets/`: background video, intro clip and music.

## ⚠️ Before making this public

`assets/menu-loop.mp4`, `assets/menu-intro.mp4` and
`assets/music/color-your-night.mp3` are copyrighted game media. This repository
must stay **private** while they're in it. Swap them for my own media before
publishing the site or making the repo public.
