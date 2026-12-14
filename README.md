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
