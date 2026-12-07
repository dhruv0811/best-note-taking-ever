# best-note-taking-ever

*The world's most humble note-taking app.*

A tiny notes app in plain HTML, CSS, and JavaScript. No build step, no
dependencies, no database: notes persist in your browser's localStorage.

## Run it

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Any static file server works; there is
nothing to build.

## Features

- Write notes with an optional title
- Masonry-style card grid
- Relative timestamps ("2 hours ago")
- Pin important notes above the rest; pinned notes stay pinned after reload
- Hover a card to pin or delete it
- Give each note one of six paper-like colors; choices persist per note
- First run seeds a few example notes; everything lives in localStorage
- Light and warm-paper dark themes, with system preference on first visit and a saved theme choice

## Files

| File | What it is |
| --- | --- |
| `index.html` | page structure |
| `style.css` | the whole look |
| `app.js` | state, rendering, events |
