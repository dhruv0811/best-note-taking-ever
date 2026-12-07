const KEY = "best-notes-ever.v1";
const BACKUP_KEY = `${KEY}.corrupt-backup`;
const THEME_KEY = "best-notes-ever.theme";
const DEFAULT_COLOR = "cream";
const COLORS = ["cream", "yellow", "mint", "blue", "pink", "lavender"];
const $ = (s) => document.querySelector(s);

const themeToggle = $("#theme-toggle");
const systemTheme = matchMedia("(prefers-color-scheme: dark)");

function updateThemeToggle(theme) {
  const target = theme === "dark" ? "light" : "dark";
  themeToggle.setAttribute("aria-label", `Switch to ${target} theme`);
  themeToggle.title = `Switch to ${target} theme`;
}

function setTheme(theme, persist = true) {
  document.documentElement.dataset.theme = theme;
  updateThemeToggle(theme);
  if (persist) {
    try { localStorage.setItem(THEME_KEY, theme); } catch {}
  }
}

setTheme(document.documentElement.dataset.theme || "light", false);
themeToggle.addEventListener("click", () => {
  setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
});

systemTheme.addEventListener("change", (event) => {
  let saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch {}
  if (saved !== "dark" && saved !== "light") setTheme(event.matches ? "dark" : "light", false);
});

const SEEDS = [
  {
    title: "Welcome!",
    body: "This is Best Notes Ever™, your new home for thoughts, plans, and questionable ideas.\n\nWrite something above, hit Save, and it sticks around (notes live in your browser's localStorage). Hover a note to pin, recolor, or delete it.",
    age: 5 * 60e3,
  },
  {
    title: "Groceries",
    body: "- eggs\n- oat milk\n- coffee (**important**)\n- hot sauce\n- more coffee, just in case",
    age: 3 * 3600e3,
  },
  {
    title: "Reading list",
    body: "- The Pragmatic Programmer\n- _Thinking, Fast and Slow_\n- that one book Priya keeps mentioning",
    age: 26 * 3600e3,
  },
  {
    title: "Ideas",
    body: "A notes app, but every note is legally binding.\n\nTeach the cat to answer standup.\n\nStart a podcast about abandoned side projects (episode 1: the podcast).",
    age: 2 * 86400e3,
  },
];

// ponytail: not crypto.randomUUID; it needs a secure context and this app may be served over plain http://<ip>
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch {}
  if (raw !== null) {
    try {
      const saved = JSON.parse(raw);
      if (Array.isArray(saved)) return saved.filter((note) => note && typeof note === "object" && !Array.isArray(note)).map((note) => ({
        ...note,
        color: COLORS.includes(note.color) ? note.color : DEFAULT_COLOR,
        pinned: note.pinned === true,
      }));
    } catch {}
    try { localStorage.setItem(BACKUP_KEY, raw); } catch {}
  }
  const now = Date.now();
  const seeded = SEEDS.map((s) => ({ id: newId(), title: s.title, body: s.body, createdAt: now - s.age, color: DEFAULT_COLOR, pinned: false }));
  try { localStorage.setItem(KEY, JSON.stringify(seeded)); } catch {}
  return seeded;
}

let notes = load();

const save = () => {
  try { localStorage.setItem(KEY, JSON.stringify(notes)); } catch {}
};

const esc = (s) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

function timeAgo(ts) {
  const s = Math.round((ts - Date.now()) / 1000);
  const abs = Math.abs(s);
  if (abs < 60) return "just now";
  if (abs < 3600) return rtf.format(Math.round(s / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(s / 3600), "hour");
  if (abs < 7 * 86400) return rtf.format(Math.round(s / 86400), "day");
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function cardHtml(n) {
  const palette = COLORS.map((color) => `<button class="swatch swatch-${color}" type="button" data-color="${color}" aria-label="Set note color to ${color}" aria-pressed="${n.color === color}" title="${color}"></button>`).join("");
  return `<article class="note${n.pinned ? " is-pinned" : ""}" data-note-id="${esc(n.id)}" data-note-color="${n.color}">
    <div class="palette" role="group" aria-label="Note color">${palette}</div>
    <button class="pin" type="button" data-pin="${esc(n.id)}" aria-label="Pin note${n.title ? `: ${esc(n.title)}` : ""}" aria-pressed="${n.pinned}" title="Pin note${n.title ? `: ${esc(n.title)}` : ""}"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M16 3 21 8l-4 1-4 4 2 4-1 1-4-4-6 6 6-7-4-4 1-1 4 2 4-4z"/></svg></button>
    ${n.title ? `<h3>${esc(n.title)}</h3>` : ""}
    <p class="body">${esc(n.body)}</p>
    <time datetime="${new Date(n.createdAt).toISOString()}">${timeAgo(n.createdAt)}</time>
    <button class="del" data-del="${esc(n.id)}" aria-label="Delete note${n.title ? `: ${esc(n.title)}` : ""}" title="Delete">✕</button>
  </article>`;
}

function render() {
  const sorted = [...notes].sort((a, b) => b.createdAt - a.createdAt);
  const pinned = sorted.filter((note) => note.pinned);
  const others = sorted.filter((note) => !note.pinned);
  const masonry = (items) => items.map(cardHtml).join("");
  $("#notes").innerHTML = sorted.length
    ? pinned.length
      ? `<section class="note-section"><h2 class="section-title">Pinned</h2><div class="note-grid">${masonry(pinned)}</div></section>${others.length ? `<section class="note-section"><h2 class="section-title">Others</h2><div class="note-grid">${masonry(others)}</div></section>` : ""}`
      : `<div class="note-grid">${masonry(others)}</div>`
    : `<div class="empty"><div class="glyph">✎</div><p>No notes yet. Future you is waiting.</p></div>`;
  $("#count").textContent = `${notes.length} note${notes.length === 1 ? "" : "s"}`;
}

$("#composer").addEventListener("submit", (e) => {
  e.preventDefault();
  const title = $("#title").value.trim();
  const body = $("#body").value.trim();
  if (!title && !body) return;
  notes.push({ id: newId(), title, body, createdAt: Date.now(), color: DEFAULT_COLOR, pinned: false });
  save();
  render();
  e.target.reset();
  $("#title").focus();
});

$("#body").addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") $("#composer").requestSubmit();
});

$("#notes").addEventListener("click", (e) => {
  const pin = e.target.closest("[data-pin]");
  if (pin) {
    const note = notes.find((item) => item.id === pin.dataset.pin);
    if (!note) return;
    note.pinned = !note.pinned;
    const noteId = note.id;
    save();
    render();
    document.querySelector(`[data-pin="${CSS.escape(noteId)}"]`)?.focus();
    return;
  }
  const btn = e.target.closest("[data-del]");
  if (btn) {
    notes = notes.filter((n) => n.id !== btn.dataset.del);
    save();
    render();
    return;
  }
  const swatch = e.target.closest("[data-color]");
  if (!swatch) return;
  const noteId = swatch.closest(".note").dataset.noteId;
  const color = swatch.dataset.color;
  const note = notes.find((item) => item.id === noteId);
  if (!note || !COLORS.includes(color)) return;
  note.color = color;
  save();
  const card = swatch.closest(".note");
  card.dataset.noteColor = color;
  card.querySelectorAll("[data-color]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.color === color));
  });
});

render();
