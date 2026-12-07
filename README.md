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
- Light markdown in notes: `**bold**`, `_italic_`, `` `code` ``, `- ` bullet lists, and `#` headings (notes are HTML-escaped first, so markup in a note stays inert)
- Hover a card to delete it
- First run seeds a few example notes; everything lives in localStorage

## Files

| File | What it is |
| --- | --- |
| `index.html` | page structure |
| `style.css` | the whole look |
| `app.js` | state, rendering (incl. the small `renderMarkdown` function), events |
