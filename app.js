const KEY = "best-notes-ever.v1";
const $ = (s) => document.querySelector(s);

const SEEDS = [
  {
    title: "Welcome!",
    body: "This is Best Notes Ever™, your new home for thoughts, plans, and questionable ideas.\n\nWrite something above, hit Save, and it sticks around (notes live in your browser's localStorage). Hover a note to delete it.",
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
  const raw = localStorage.getItem(KEY);
  if (raw) return JSON.parse(raw);
  const now = Date.now();
  const seeded = SEEDS.map((s) => ({ id: newId(), title: s.title, body: s.body, createdAt: now - s.age }));
  localStorage.setItem(KEY, JSON.stringify(seeded));
  return seeded;
}

let notes = load();

const save = (list = notes) => localStorage.setItem(KEY, JSON.stringify(list));

const esc = (s) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Lightweight markdown for note bodies: **bold**, _italic_ / *italic*, `code`, "- " bullets, "#" headings.
// Self-contained: takes raw note text, returns HTML. Input is escaped FIRST, so nothing a note says can become markup.
// Inline formatting never spans lines. Plain text with no markdown passes through as just the escaped text (newlines kept; .body is white-space: pre-wrap).
function renderMarkdown(src) {
  const inline = (line) => {
    const codes = [];
    return esc(line.replace(/\0/g, ""))
      .replace(/`([^`\n]+)`/g, (_, c) => `\0${codes.push(`<code>${c}</code>`) - 1}\0`)
      .replace(/\*\*(?=\S)([^\n]*?\S)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^\w])__(?=\S)([^\n]*?\S)__(?![\w])/g, "$1<strong>$2</strong>")
      .replace(/\*(?=[^\s*])([^*\n]*?[^\s*])\*/g, "<em>$1</em>")
      .replace(/(^|[^\w])_(?=[^\s_])([^_\n]*?[^\s_])_(?![\w])/g, "$1<em>$2</em>")
      .replace(/\0(\d+)\0/g, (_, i) => codes[i]);
  };
  const out = [];
  let text = [];
  let items = [];
  const flushText = (beforeBlock) => {
    if (out.length) while (text.length && !text[0].trim()) text.shift();
    // text before a block: the block-level <ul>/<h3> already starts on a new line, so the trailing "\n" is redundant
    if (beforeBlock) while (text.length && !text[text.length - 1].trim()) text.pop();
    if (text.length) out.push(text.map(inline).join("\n"));
    text = [];
  };
  const flushList = () => {
    if (items.length) out.push(`<ul class="md-list">${items.map((i) => `<li>${inline(i)}</li>`).join("")}</ul>`);
    items = [];
  };
  for (const line of src.split("\n")) {
    const h = line.match(/^(#{1,3})\s+(\S.*)$/);
    const li = line.match(/^\s*[-*+]\s+(\S.*)$/);
    if (li) {
      flushText(true);
      items.push(li[1]);
      continue;
    }
    flushList();
    if (h) {
      flushText(true);
      out.push(`<h3 class="md-h md-h${h[1].length}">${inline(h[2])}</h3>`);
    } else {
      text.push(line);
    }
  }
  flushList();
  flushText(false);
  return out.join("");
}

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

const editedAt = (n) => (Number.isFinite(n.editedAt) ? n.editedAt : null);
const stampText = (n) => (editedAt(n) ? `edited ${timeAgo(editedAt(n))}` : timeAgo(n.createdAt));

function cardHtml(n) {
  const edited = editedAt(n);
  const label = n.title ? `: ${esc(n.title)}` : "";
  return `<article class="note" data-id="${n.id}">
    ${n.title ? `<h2>${esc(n.title)}</h2>` : ""}
    <div class="body">${renderMarkdown(n.body)}</div>
    <time datetime="${new Date(edited ?? n.createdAt).toISOString()}" title="Created ${new Date(n.createdAt).toLocaleString()}">${stampText(n)}</time>
    <button class="act edit" data-edit="${n.id}" aria-label="Edit note${label}" title="Edit">✎</button>
    <button class="act del" data-del="${n.id}" aria-label="Delete note${label}" title="Delete">✕</button>
  </article>`;
}

// Wraps every match of `re` (global, case-insensitive) under `root` in <mark>; returns the number of matches.
// Works on the rendered DOM's text nodes only, so tags, attributes and entities can never be split or matched
// ("strong" does not hit <strong>, "amp" does not hit the "&" an escaped &amp; displays as). Text nodes are
// matched per block (<li>, <h3>, or the root) so a hit can span inline markup like "(**important**)" but
// never two list items.
function highlight(root, re) {
  const blocks = new Map();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let t; (t = walker.nextNode()); ) {
    const block = t.parentElement.closest("li, h3") || root;
    if (!blocks.has(block)) blocks.set(block, []);
    blocks.get(block).push(t);
  }
  let hits = 0;
  for (const nodes of blocks.values()) {
    const spans = [...nodes.map((t) => t.data).join("").matchAll(re)].map((m) => [m.index, m.index + m[0].length]);
    hits += spans.length;
    let start = 0;
    for (const t of nodes) {
      const end = start + t.length;
      const inNode = spans
        .filter(([s, e]) => s < end && e > start)
        .map(([s, e]) => [Math.max(s, start) - start, Math.min(e, end) - start]);
      start = end;
      if (!inNode.length) continue;
      const frag = document.createDocumentFragment();
      let pos = 0;
      for (const [s, e] of inNode) {
        if (s > pos) frag.append(t.data.slice(pos, s));
        const mark = document.createElement("mark");
        mark.textContent = t.data.slice(s, e);
        frag.append(mark);
        pos = e;
      }
      if (pos < t.length) frag.append(t.data.slice(pos));
      t.replaceWith(frag);
    }
  }
  return hits;
}

// Card element for note n; with a search regex, highlights it and returns null when nothing in title/body matches.
function cardEl(n, re) {
  const tpl = document.createElement("template");
  tpl.innerHTML = cardHtml(n);
  const card = tpl.content.firstElementChild;
  if (!re) return card;
  let hits = 0;
  for (const part of card.querySelectorAll("h2, .body")) hits += highlight(part, re);
  return hits ? card : null;
}

// The one card currently open for editing: { id, el }. el is kept across re-renders so a half-typed edit survives them.
let editing = null;

function render() {
  const q = $("#search").value.trim();
  const re = q ? new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi") : null;
  const sorted = [...notes].sort((a, b) => b.createdAt - a.createdAt);
  const cards = [];
  let matches = 0;
  for (const n of sorted) {
    const card = cardEl(n, re);
    if (card) matches++;
    // a note being edited stays on screen even if the search would filter it out
    if (editing?.id === n.id) cards.push(editing.el);
    else if (card) cards.push(card);
  }
  if (cards.length) $("#notes").replaceChildren(...cards);
  else if (notes.length)
    $("#notes").innerHTML = `<div class="empty"><div class="glyph">🔍</div><p>No notes match “${esc(q)}”. <button type="button" class="link" data-clear-search>Clear search</button></p></div>`;
  else $("#notes").innerHTML = `<div class="empty"><div class="glyph">✎</div><p>No notes yet. Future you is waiting.</p></div>`;
  const total = `${notes.length} note${notes.length === 1 ? "" : "s"}`;
  $("#count").textContent = re ? `${matches} of ${total}` : total;
}

function clearSearch() {
  $("#search").value = "";
  render();
}

// Validation shared by the composer and the editor: trims both fields; null when there is nothing worth keeping.
function cleanNote(title, body) {
  title = title.trim();
  body = body.trim();
  return title || body ? { title, body } : null;
}

// Edit mode swaps a card for plain form fields holding the RAW title and body (markdown source, never rendered HTML).
// Values are assigned as properties, not spliced into markup, so nothing in a note can become HTML here.
function editCard(n) {
  const tpl = document.createElement("template");
  tpl.innerHTML = `<article class="note editing" data-id="${n.id}">
    <input class="edit-title" type="text" placeholder="Title" aria-label="Note title" autocomplete="off">
    <textarea class="edit-body" placeholder="Take a note…" aria-label="Note body"></textarea>
    <p class="edit-error" role="alert" hidden></p>
    <div class="edit-actions">
      <span class="hint">Ctrl/⌘ + Enter to save · Esc to cancel</span>
      <button type="button" class="edit-cancel">Cancel</button>
      <button type="button" class="edit-save">Save</button>
    </div>
  </article>`;
  const el = tpl.content.firstElementChild;
  el.querySelector(".edit-title").value = n.title;
  el.querySelector(".edit-body").value = n.body;
  return el;
}

function startEdit(id, field = "body") {
  const n = notes.find((n) => n.id === id);
  if (!n || editing?.id === id) return;
  if (editing && !finishEdit(true)) return; // an invalid edit stays open instead of being dropped
  editing = { id, el: editCard(n) };
  render();
  const input = editing.el.querySelector(field === "title" ? ".edit-title" : ".edit-body");
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}

function showEditError(el, msg) {
  const err = el.querySelector(".edit-error");
  err.textContent = msg;
  err.hidden = false;
}

// Closes the open edit, saving it (commit) or discarding it. Returns false if it was kept open because it can't be saved.
// byKeyboard: put focus back on the card's edit button, since the field it was in is gone.
function finishEdit(commit, byKeyboard = false) {
  const { id, el } = editing;
  if (commit) {
    const clean = cleanNote(el.querySelector(".edit-title").value, el.querySelector(".edit-body").value);
    if (!clean) {
      showEditError(el, "A note needs a title or some text.");
      if (byKeyboard) el.querySelector(".edit-body").focus();
      return false;
    }
    const n = notes.find((n) => n.id === id);
    if (n.title !== clean.title || n.body !== clean.body) {
      // persist a copy first; state only changes (and the editor only closes) once storage accepted it
      const next = notes.map((x) => (x.id === id ? { ...x, ...clean, editedAt: Date.now() } : x));
      try {
        save(next);
      } catch {
        showEditError(el, "Couldn't save - storage unavailable. Your edit is still open.");
        return false;
      }
      notes = next;
    }
  }
  editing = null;
  render();
  if (byKeyboard) document.querySelector(`[data-edit="${id}"]`)?.focus();
  return true;
}

$("#composer").addEventListener("submit", (e) => {
  e.preventDefault();
  const clean = cleanNote($("#title").value, $("#body").value);
  if (!clean) return;
  notes.push({ id: newId(), ...clean, createdAt: Date.now() });
  save();
  // a new note should be visible, not filtered away
  $("#search").value = "";
  render();
  e.target.reset();
  $("#title").focus();
});

$("#body").addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") $("#composer").requestSubmit();
});

$("#search").addEventListener("input", render);

document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || !$("#search").value || e.target.closest("#composer, .editing")) return;
  e.preventDefault();
  clearSearch();
});

// Click away saves. Tracked on the way down so a text selection dragged out of the editor doesn't count as a click outside,
// and in the capture phase so the edit is saved before the click acts on whatever was clicked (delete, edit another note...).
// Focus leaving the editor by any other route (Tab, script, assistive tech) saves too; while a pointer is down that is left
// to the click listener, because re-rendering on focusout would pull the card out from under the mouse press.
let downInside = false;
let pointerDown = false;
document.addEventListener(
  "pointerdown",
  (e) => {
    pointerDown = true;
    downInside = !!editing?.el.contains(e.target);
  },
  true,
);
for (const ev of ["pointerup", "pointercancel"]) document.addEventListener(ev, () => (pointerDown = false), true);
document.addEventListener(
  "click",
  (e) => {
    if (editing && !downInside && !editing.el.contains(e.target)) finishEdit(true);
  },
  true,
);

$("#notes").addEventListener("focusout", (e) => {
  if (!editing || pointerDown || !document.hasFocus() || !e.target.closest(".editing")) return;
  const next = e.relatedTarget;
  if (!next || editing.el.contains(next)) return;
  const attr = ["data-edit", "data-del"].find((a) => next.hasAttribute(a));
  if (!finishEdit(true)) return;
  // the card the focus was heading to has just been re-rendered; follow it
  if (attr) document.querySelector(`[${attr}="${next.getAttribute(attr)}"]`)?.focus();
});

$("#notes").addEventListener("keydown", (e) => {
  if (!e.target.closest(".editing") || e.isComposing) return;
  if (e.key === "Escape") {
    e.preventDefault();
    finishEdit(false, true);
  } else if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
    e.preventDefault();
    finishEdit(true, true);
  } else if (e.key === "Enter" && e.target.matches(".edit-title")) {
    e.preventDefault();
    editing.el.querySelector(".edit-body").focus();
  }
});

$("#notes").addEventListener("input", (e) => {
  if (e.target.closest(".editing")) editing.el.querySelector(".edit-error").hidden = true;
});

$("#notes").addEventListener("click", (e) => {
  if (e.target.closest("[data-clear-search]")) {
    clearSearch();
    $("#search").focus();
    return;
  }
  if (e.target.closest(".edit-save")) return void finishEdit(true, true);
  if (e.target.closest(".edit-cancel")) return void finishEdit(false, true);
  const del = e.target.closest("[data-del]");
  if (del) {
    notes = notes.filter((n) => n.id !== del.dataset.del);
    save();
    render();
    return;
  }
  const edit = e.target.closest("[data-edit]");
  if (edit) return startEdit(edit.dataset.edit);
  // clicking a card's text edits it, unless that click just finished selecting some text
  const text = e.target.closest(".note:not(.editing) h2, .note:not(.editing) .body");
  if (text && getSelection().isCollapsed) startEdit(text.closest(".note").dataset.id, text.matches("h2") ? "title" : "body");
});

render();

// Relative labels ("edited just now") are only computed when a card is built, so refresh them in place now and then.
// Only the <time> text changes: open editors, focus, hover and search highlights are not touched.
setInterval(() => {
  for (const t of document.querySelectorAll(".note:not(.editing) time")) {
    const n = notes.find((n) => n.id === t.closest(".note").dataset.id);
    if (n && t.textContent !== stampText(n)) t.textContent = stampText(n);
  }
}, 30e3);
