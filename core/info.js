// The Info reader's model: manuals written in Org become nodes (one per headline) with Next, Previous and Up links, a menu, cross-references and an index.
// No DOM here. `parseManual` is used by the build (tools/build-manual.mjs) and by the tests; the reader runs on the generated data.
import { loadDocument, parseElements } from './export-common.js';
import { scanLine } from './links.js';
import { scanEmphasis } from './emphasis.js';
import { emacsRegexp } from './regexp.js';

export class ManualError extends Error {}

/**
 * Text with its objects as segments: { t: 'text'|'bold'|'italic'|'code'|'link', text, ... }.
 * A link has `to`: { node, file? } for a cross-reference, { help } for a command's entry, { run } for a command to run, { open } for an example, or { url }.
 */
export function segments(str) {
  // text in ~code~ and =verbatim= is never a link
  const literal = scanEmphasis(str, []).filter((o) => o.kind === 'code' || o.kind === 'verbatim');
  const found = scanLine(str).filter((o) => (o.kind === 'bracket' || o.kind === 'angle' || o.kind === 'plain') && !literal.some((l) => o.start >= l.start && o.end <= l.end));
  const skip = found.map((o) => (o.kind === 'bracket' ? [o.start, o.desc !== undefined ? o.end - o.desc.length - 2 : o.end] : [o.start, o.end]));
  const emph = scanEmphasis(str, skip);
  const items = [...found.map((o) => ({ ...o, obj: true })), ...emph].sort((a, b) => a.start - b.start || b.end - a.end);
  const out = [];
  let pos = 0;
  const text = (s) => { if (s) out.push({ t: 'text', text: s.replace(/\s*\n\s*/g, ' ') }); };
  for (const it of items) {
    if (it.start < pos) continue;
    text(str.slice(pos, it.start));
    if (it.obj) {
      const raw = it.kind === 'bracket' ? str.slice(it.start + 2, it.desc !== undefined ? it.end - it.desc.length - 4 : it.end - 2) : str.slice(it.start, it.end).replace(/^<|>$/g, '');
      const label = it.desc !== undefined ? it.desc : null;
      out.push({ t: 'link', text: label ?? linkLabel(raw), to: target(raw) });
    } else {
      const body = str.slice(it.inner[0], it.inner[1]);
      if (it.kind === 'verbatim' || it.kind === 'code') out.push({ t: 'code', text: body });
      else out.push({ t: it.kind === 'bold' ? 'bold' : it.kind === 'italic' ? 'italic' : 'text', text: body });
    }
    pos = it.end;
  }
  text(str.slice(pos));
  return out;
}

const linkLabel = (raw) => raw.replace(/^(\*|#|help:|elisp:|file:|info:)/, '').replace(/^\((.*)\)$/, '$1');

/** Where a link goes: a node of this manual or of another, a command's entry, a command to run, an example or a web page. */
function target(raw) {
  let m;
  if (raw.startsWith('*')) return { node: raw.slice(1).trim() };
  if (raw.startsWith('#')) return { id: raw.slice(1) };
  if ((m = /^info:([^#]+)(?:#(.*))?$/.exec(raw))) return { file: m[1], node: m[2] ?? 'Top' };
  if ((m = /^help:(.+)$/.exec(raw))) return { help: m[1] };
  if ((m = /^elisp:\(?([^\s()]+)\)?$/.exec(raw))) return { run: m[1] };
  if ((m = /^file:examples\/([\w-]+)\.org$/.exec(raw))) return { open: m[1] };
  if (/^https?:/.test(raw)) return { url: raw };
  return { bad: raw };
}

const plainOf = (segs) => segs.map((s) => s.text).join('');

/** The text of a table cell: ~code~ is code, and all else is shown as it is written, since the tables show what to type. */
function cellSegments(str) {
  const out = [];
  let pos = 0;
  for (const o of scanEmphasis(str, []).filter((x) => x.kind === 'code' || x.kind === 'verbatim')) {
    if (o.start > pos) out.push({ t: 'text', text: str.slice(pos, o.start) });
    out.push({ t: 'code', text: str.slice(o.inner[0], o.inner[1]) });
    pos = o.end;
  }
  if (pos < str.length) out.push({ t: 'text', text: str.slice(pos) });
  return out;
}

/** A table as rows of cells; `head` is how many of them stand above the first rule that has rows before and after it. A width or alignment row is left out. */
function tableBlock(lines) {
  const rows = [];
  let head = 0;
  for (const l of lines.map((x) => x.trim())) {
    if (/^\|-/.test(l)) { if (head === 0) head = rows.length; continue; }
    const cells = l.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
    if (cells.some((c) => c !== '') && cells.every((c) => c === '' || /^<[lcr]?\d*>$/.test(c))) continue;
    rows.push(cells.map(cellSegments));
  }
  return { type: 'table', head: head < rows.length ? head : 0, rows };
}

/** The elements of some lines as blocks the reader shows. */
function blocks(lines, ctx, found) {
  const out = [];
  for (const e of parseElements(lines, ctx)) {
    if (e.type === 'paragraph') out.push({ type: 'p', segs: segments(e.lines.map((l) => l.trim()).join('\n')) });
    else if (e.type === 'block' && ['example', 'src', 'export'].includes(e.kind)) { if (e.kind !== 'export') out.push({ type: 'pre', text: e.lines.map((l) => l.replace(/^(\s*),(?=,*(?:\*|#\+))/, '$1')).join('\n') }); }
    else if (e.type === 'block' && ['quote', 'verse', 'center'].includes(e.kind)) out.push({ type: 'p', segs: segments(e.lines.map((l) => l.trim()).join(' ')) });
    else if (e.type === 'fixed') out.push({ type: 'pre', text: e.lines.join('\n') });
    else if (e.type === 'table') out.push(tableBlock(e.rows));
    else if (e.type === 'list') {
      const items = e.items.map((it) => {
        const m = /^(.*?)[ \t]+::(?:[ \t]+(.*))?$/.exec(it.text);
        const inner = it.lines.map((l) => l.slice(Math.min(l.match(/^[ \t]*/)[0].length, e.base + it.width)));
        const sub = inner.findIndex((l) => /^\s*(?:(?:[-+*]|\d+[.)])\s|\|)/.test(l));
        const para = (sub < 0 ? inner : inner.slice(0, sub)).filter((l) => l.trim() !== '');
        return { term: m ? segments(m[1]) : null, segs: segments([m ? (m[2] ?? '') : it.text, ...para].join('\n').trim()), blocks: sub < 0 ? [] : blocks(inner.slice(sub), ctx, found) };
      });
      out.push({ type: 'list', ordered: e.ordered, items });
    } else if (e.type === 'keyword' && ['cindex', 'findex', 'kindex'].includes(e.key.toLowerCase())) found.push({ kind: e.key.toLowerCase(), term: e.value.trim() });
  }
  return out;
}

const sentence = (segs) => { const t = plainOf(segs).trim(); const m = /^(.*?[.!?])(?:\s|$)/.exec(t); return (m ? m[1] : t).replace(/[.]$/, ''); };

/**
 * One manual, from its Org source.
 * @param {string} text  @param {string} file  the manual's name, as `(file)Node` and info: links give it
 * `repeats`: a second heading with the same text is a node of its own, named with a number; without it that is an error
 */
export function parseManual(text, file, { repeats = false } = {}) {
  const d = loadDocument(text, {});
  const title = /^#\+TITLE:\s*(.*)$/im.exec(text)?.[1].trim() ?? file;
  const nodes = [];
  const byName = new Map();
  const index = [];
  const add = (node, lines) => {
    if (byName.has(node.name)) throw new ManualError(`${file}: two nodes are named "${node.name}"`);
    const found = [];
    node.blocks = blocks(lines, d.ctx, found);
    for (const f of found) index.push({ ...f, node: node.name });
    byName.set(node.name, node); nodes.push(node);
  };
  const top = { name: 'Top', title, level: 0, children: [], parent: null, id: null };
  add(top, d.pre);
  const walk = (list, parent) => {
    for (const h of list) {
      let name = h.title.trim();
      if (repeats) for (let n = 2; byName.has(name); n++) name = `${h.title.trim()}<${n}>`;
      const node = { name, title: h.title.trim(), level: h.level, children: [], parent: parent.name, id: h.props?.CUSTOM_ID ?? null, desc: h.props?.DESCRIPTION ?? null };
      parent.children.push(node.name);
      add(node, h.lines.filter((l) => !/^\s*:(?:PROPERTIES|END):\s*$/i.test(l) && !/^\s*:[\w-]+:\s/.test(l)));
      walk(h.children, node);
    }
  };
  walk(d.roots, top);
  // Next, Previous and Up: among the children of the same parent
  for (const n of nodes) {
    n.menu = n.children.map((c) => ({ name: c, desc: byName.get(c).desc ?? sentence(firstText(byName.get(c))) }));
    n.children.forEach((c, i) => { const k = byName.get(c); k.prev = i > 0 ? n.children[i - 1] : null; k.next = i + 1 < n.children.length ? n.children[i + 1] : null; k.up = n.name; });
  }
  top.up = null; top.prev = null; top.next = null;
  return { file, title, nodes, index, order: nodes.map((n) => n.name) };
}

const firstText = (n) => n.blocks.find((b) => b.type === 'p')?.segs ?? [];

/** The text of a node, for searching. */
export function nodeText(n) {
  const lines = [n.title];
  const body = (bs) => { for (const b of bs) { if (b.type === 'p') lines.push(plainOf(b.segs)); else if (b.type === 'pre') lines.push(b.text); else if (b.type === 'table') for (const r of b.rows) lines.push(r.map(plainOf).join('  ')); else if (b.type === 'list') for (const it of b.items) { lines.push(`${it.term ? `${plainOf(it.term)} ` : ''}${plainOf(it.segs)}`); body(it.blocks); } } };
  body(n.blocks);
  for (const m of n.menu) lines.push(m.name ? `${m.label ?? m.name} ${m.desc}` : m.comment);
  return lines.join('\n');
}

/**
 * Checks a set of manuals: every cross-reference and help link must resolve, and `needs` (command names) must each have an entry.
 * @returns {string[]} the problems
 */
export function check(manuals, { commands = [], needs = [] } = {}) {
  const problems = [];
  const files = new Map(manuals.map((m) => [m.file, m]));
  const ids = new Map();
  for (const m of manuals) for (const n of m.nodes) if (n.id) ids.set(`${m.file}#${n.id}`, n.name);
  const terms = new Set(manuals.flatMap((m) => m.index.map((i) => i.term)));
  const walk = (bs, m, n) => {
    for (const b of bs) {
      const segs = b.type === 'p' ? b.segs : b.type === 'table' ? b.rows.flat(2) : b.type === 'list' ? null : [];
      if (b.type === 'list') for (const it of b.items) { for (const s of [...(it.term ?? []), ...it.segs]) one(s, m, n); walk(it.blocks, m, n); }
      else for (const s of segs) one(s, m, n);
    }
  };
  const one = (s, m, n) => {
    if (s.t !== 'link') return;
    const to = s.to;
    const where = `${m.file}: ${n.name}`;
    if (to.bad) problems.push(`${where}: unknown link "${to.bad}"`);
    else if (to.id) { if (!ids.has(`${m.file}#${to.id}`)) problems.push(`${where}: no node has the id "${to.id}"`); }
    else if (to.node) { const t = files.get(to.file ?? m.file); if (!t) problems.push(`${where}: no manual named "${to.file}"`); else if (!t.nodes.some((x) => x.name === to.node)) problems.push(`${where}: no node "${to.node}" in ${t.file}`); }
    else if (to.help) { if (!terms.has(to.help)) problems.push(`${where}: no entry for "${to.help}"`); }
    else if (to.run) { if (commands.length && !commands.includes(to.run)) problems.push(`${where}: "${to.run}" is not a command`); }
  };
  for (const m of manuals) for (const n of m.nodes) { walk(n.blocks, m, n); for (const mm of n.menu) if (!m.nodes.some((x) => x.name === mm.name)) problems.push(`${m.file}: ${n.name}: menu entry "${mm.name}" has no node`); }
  for (const m of manuals) for (const i of m.index) if (!m.nodes.some((x) => x.name === i.node)) problems.push(`${m.file}: the index entry "${i.term}" is for a node that does not exist (${i.node})`);
  for (const need of needs) if (!terms.has(need)) problems.push(`undocumented: ${need}`);
  return problems;
}

/** The reader: where you are, and the moves that Info's keys make. `manuals` is an array of parsed manuals. */
export function createReader(built) {
  const manuals = [...built];
  const files = new Map(manuals.map((m) => [m.file, m]));
  let at = { file: manuals[0].file, node: 'Top' };
  let past = [at];
  let pos = 0;
  let lastIndex = null;
  const nodeOf = (a = at) => files.get(a.file).nodes.find((n) => n.name === a.node);
  const reader = {
    /** Puts a manual among the others, in place of one with the same name, or takes one away; the place shown and the history then leave it. */
    add(m) { reader.drop(m.file, true); manuals.push(m); files.set(m.file, m); },
    drop(file, replaced = false) {
      const i = manuals.findIndex((m) => m.file === file);
      if (i < 0) return;
      manuals.splice(i, 1); files.delete(file);
      if (replaced) return;
      past = past.filter((a) => a.file !== file);
      if (!past.length) past = [{ file: manuals[0].file, node: 'Top' }];
      pos = Math.min(pos, past.length - 1); at = past[pos];
    },
    manuals, get at() { return at; }, get node() { return nodeOf(); }, get manual() { return files.get(at.file); },
    history: () => past.slice(), get position() { return pos; },
    /** Goes to a node; the history keeps the way back. Returns false when there is no such node. */
    goto(file, node, { record = true } = {}) {
      const m = files.get(file);
      if (m?.first && node === 'Top' && !m.nodes.some((n) => n.name === 'Top')) node = m.first;
      const found = m?.nodes.find((n) => n.name === node) ?? m?.nodes.find((n) => n.name === m.anchors?.[node]) ?? m?.nodes.find((n) => n.name.toLowerCase() === String(node).toLowerCase());
      if (!found) return false;
      at = { file, node: found.name };
      if (record) { past = [...past.slice(0, pos + 1), at]; pos = past.length - 1; }
      return true;
    },
    next: () => { const n = nodeOf(); return n.next ? reader.goto(at.file, n.next) : false; },
    prev: () => { const n = nodeOf(); return n.prev ? reader.goto(at.file, n.prev) : false; },
    up: () => { const n = nodeOf(); return n.up ? reader.goto(at.file, n.up) : false; },
    top: () => reader.goto(at.file, 'Top'),
    /** The node after this one in the manual's order (the ] key, and SPC at the end of a node), and the one before. */
    forward() { const o = reader.manual.order; const i = o.indexOf(at.node); return i + 1 < o.length ? reader.goto(at.file, o[i + 1]) : false; },
    backward() { const o = reader.manual.order; const i = o.indexOf(at.node); return i > 0 ? reader.goto(at.file, o[i - 1]) : false; },
    menu: (name) => { const n = nodeOf(); const want = String(name).toLowerCase(); const said = (m) => (m.label ?? m.name ?? '').toLowerCase(); const e = n.menu.find((m) => said(m) === want) ?? n.menu.find((m) => m.name && said(m).startsWith(want)); return e ? reader.goto(e.file ?? at.file, e.name) : false; },
    /** l and r: back and forward in the history. */
    back() { if (pos === 0) return false; pos--; at = past[pos]; return true; },
    forwardInHistory() { if (pos + 1 >= past.length) return false; pos++; at = past[pos]; return true; },
    /** Follows a link of the shown node. Returns what the reader cannot do itself: { run }, { open } or { url }. */
    follow(to) {
      if (to.node || to.id) {
        const f = to.file ?? at.file; const m = files.get(f);
        const name = to.id ? m?.nodes.find((n) => n.id === to.id)?.name : to.node;
        return reader.goto(f, name) ? {} : { error: m ? `No such node: ${to.node ?? to.id}` : `No manual named ${f}; add it under ⋯, Manuals` };
      }
      if (to.help) return reader.lookup(to.help) ? {} : { error: `No documentation for ${to.help}` };
      return to;
    },
    /** i: the nodes whose index has the term (all the manuals; the one shown first). */
    lookup(term) {
      const all = [reader.manual, ...manuals.filter((m) => m !== reader.manual)].flatMap((m) => m.index.filter((i) => i.term.toLowerCase() === String(term).toLowerCase()).map((i) => ({ ...i, file: m.file })));
      lastIndex = { term, hits: all, i: 0 };
      return all.length ? reader.goto(all[0].file, all[0].node) : false;
    },
    /** The comma key: the next node for the same term. */
    nextIndexMatch() { if (!lastIndex) return false; const h = lastIndex.hits; lastIndex.i = (lastIndex.i + 1) % h.length; return reader.goto(h[lastIndex.i].file, h[lastIndex.i].node); },
    indexTerms: () => [...new Set(manuals.flatMap((m) => m.index.map((i) => i.term)))].sort((a, b) => a.localeCompare(b)),
    /** s: the next node, from the one shown on, whose text matches the regexp (an Emacs regexp); wraps round the manual. */
    search(pattern, { from = 1, caseSensitive = false } = {}) {
      const re = emacsRegexp(pattern, !caseSensitive && !/[A-Z]/.test(pattern));
      const m = reader.manual;
      const start = m.order.indexOf(at.node);
      for (let k = from; k <= m.nodes.length; k++) {
        const n = m.nodes.find((x) => x.name === m.order[(start + k) % m.order.length]);
        re.lastIndex = 0;
        if (re.test(nodeText(n))) { reader.goto(at.file, n.name); return { found: n.name, wrapped: start + k >= m.order.length }; }
      }
      return null;
    },
    /** Every node of the manual whose text matches, in the manual's order, with the number of matches. */
    searchAll(pattern, { caseSensitive = false } = {}) {
      const re = emacsRegexp(pattern, !caseSensitive && !/[A-Z]/.test(pattern));
      return reader.manual.nodes.map((n) => { const t = nodeText(n); let c = 0; let x; re.lastIndex = 0; while ((x = re.exec(t))) { c++; if (x[0] === '') re.lastIndex++; } return { node: n.name, count: c }; }).filter((r) => r.count > 0);
    },
    /** The matches of a regexp in the shown node, as [start, end] offsets in its text. */
    matches(pattern) { const re = emacsRegexp(pattern, !/[A-Z]/.test(pattern)); const t = nodeText(nodeOf()); const out = []; let x; re.lastIndex = 0; while ((x = re.exec(t)) && out.length < 500) { out.push([x.index, x.index + (x[0].length || 1)]); if (x[0] === '') re.lastIndex++; } return out; },
    /** t: the whole manual's nodes, indented by level. */
    contents: () => reader.manual.nodes.map((n) => ({ name: n.name, level: n.level })),
  };
  return reader;
}

/** The keys of the reader, as Info names them, and the commands they run. */
export const INFO_KEYS = Object.freeze({
  n: 'Info-next', p: 'Info-prev', u: 'Info-up', '^': 'Info-up', l: 'Info-history-back', r: 'Info-history-forward', L: 'Info-history',
  t: 'Info-top-node', T: 'Info-toc', '<': 'Info-top-node', '>': 'Info-final-node', d: 'Info-directory', m: 'Info-menu', g: 'Info-goto-node',
  i: 'Info-index', ',': 'Info-index-next', s: 'Info-search', S: 'Info-search-case-sensitively', ']': 'Info-forward-node', '[': 'Info-backward-node',
  SPC: 'Info-scroll-up', DEL: 'Info-scroll-down', q: 'Info-exit', TAB: 'Info-next-reference', '<backtab>': 'Info-prev-reference', RET: 'Info-follow-nearest-node',
  b: 'beginning-of-buffer', '.': 'beginning-of-buffer', e: 'end-of-buffer', c: 'Info-copy-current-node-name', w: 'Info-copy-current-node-name', 'M-x': 'execute-command',
  '1-9': 'Info-nth-menu-item', 'C-x r m': 'bookmark-set', 'C-x r b': 'bookmark-jump',
});

/** What the commands of the reader do, for M-x in Info: [name, words], in the order of the names. */
export const INFO_COMMANDS = Object.freeze([
  ['Info-backward-node', 'Node before in the manual'], ['Info-copy-current-node-name', 'Copy the name of the node'], ['Info-directory', 'Manuals'], ['Info-final-node', 'Last node'],
  ['Info-follow-nearest-node', 'Follow the link'], ['Info-forward-node', 'Node after in the manual'], ['Info-goto-node', 'Go to a node'], ['Info-history', 'History'], ['Info-history-back', 'Back'],
  ['Info-history-forward', 'Forward'], ['Info-index', 'Index'], ['Info-index-next', 'Next index match'], ['Info-menu', 'Menu'], ['Info-next', 'Next node'], ['Info-next-reference', 'Next link'],
  ['Info-prev', 'Previous node'], ['Info-prev-reference', 'Previous link'], ['Info-search', 'Search the manual'], ['Info-search-case-sensitively', 'Search, matching case'], ['Info-toc', 'Contents'],
  ['Info-top-node', 'Top node'], ['Info-up', 'Up'], ['beginning-of-buffer', 'Start of the node'], ['end-of-buffer', 'End of the node'],
]);
