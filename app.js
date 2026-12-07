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

const save = () => localStorage.setItem(KEY, JSON.stringify(notes));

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

function cardHtml(n) {
  return `<article class="note">
    ${n.title ? `<h2>${esc(n.title)}</h2>` : ""}
    <div class="body">${renderMarkdown(n.body)}</div>
    <time datetime="${new Date(n.createdAt).toISOString()}">${timeAgo(n.createdAt)}</time>
    <button class="del" data-del="${n.id}" aria-label="Delete note${n.title ? `: ${esc(n.title)}` : ""}" title="Delete">✕</button>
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

function render() {
  const q = $("#search").value.trim();
  const re = q ? new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi") : null;
  const sorted = [...notes].sort((a, b) => b.createdAt - a.createdAt);
  const cards = sorted.map((n) => cardEl(n, re)).filter(Boolean);
  if (cards.length) $("#notes").replaceChildren(...cards);
  else if (notes.length)
    $("#notes").innerHTML = `<div class="empty"><div class="glyph">🔍</div><p>No notes match “${esc(q)}”. <button type="button" class="link" data-clear-search>Clear search</button></p></div>`;
  else $("#notes").innerHTML = `<div class="empty"><div class="glyph">✎</div><p>No notes yet. Future you is waiting.</p></div>`;
  const total = `${notes.length} note${notes.length === 1 ? "" : "s"}`;
  $("#count").textContent = re ? `${cards.length} of ${total}` : total;
}

function clearSearch() {
  $("#search").value = "";
  render();
}

$("#composer").addEventListener("submit", (e) => {
  e.preventDefault();
  const title = $("#title").value.trim();
  const body = $("#body").value.trim();
  if (!title && !body) return;
  notes.push({ id: newId(), title, body, createdAt: Date.now() });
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
  if (e.key !== "Escape" || !$("#search").value || e.target.closest("#composer")) return;
  e.preventDefault();
  clearSearch();
});

$("#notes").addEventListener("click", (e) => {
  if (e.target.closest("[data-clear-search]")) {
    clearSearch();
    $("#search").focus();
    return;
  }
  const btn = e.target.closest("[data-del]");
  if (!btn) return;
  notes = notes.filter((n) => n.id !== btn.dataset.del);
  save();
  render();
});

render();
