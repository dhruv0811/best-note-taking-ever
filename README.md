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
- Live search above the grid: filters as you type (title and body, case-insensitive), highlights matches, shows "3 of 12 notes" in the count pill; Esc clears it
- Edit in place: click a card's text (or the ✎ button on hover) to edit its title and body as raw markdown source; Ctrl/⌘ + Enter or clicking away saves, Esc cancels, an empty note can't be saved, and an edited card shows "edited 2 minutes ago". If a search is active, the card being edited stays put, and once saved it follows the search like any other note
- Hover a card to edit or delete it
- First run seeds a few example notes; everything lives in localStorage

## Files

| File | What it is |
| --- | --- |
| `index.html` | page structure |
| `style.css` | the whole look |
| `app.js` | state, rendering (incl. the small `renderMarkdown` function and search `highlight`), events |
