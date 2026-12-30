// The outline of a document: its headings, which lines are hidden by folding, and how
// visibility cycles. Folds are { [headline line number]: 'all' | 'body' }: 'all' hides everything
// under the heading, 'body' hides only its own text and keeps its sub-headings.
// Every view (Document, Emacs) reads this one model; none keeps folding of its own.

import { indentColumns } from './flatindent.js';
import { numberOf } from './editsettings.js';
import { lastText } from './memo.js';
import { settingsText } from './setupfile.js';
import { parseNodes, DEFAULT_TODO } from './parse.js';

/**
 * Reads #+TODO, #+SEQ_TODO and #+TYP_TODO lines. Each is a sequence "A B | C"; without "|" the last word is the done state.
 * Fast-selection letters such as "TODO(t)" are dropped. Without any such line the default sequence applies.
 * @param {string} text
 * @returns {{ sequences: { open: string[], done: string[] }[], open: string[], done: string[] }}
 */
export function todoOptions(text) {
  const sequences = [];
  const marks = {};
  const keys = {};
  for (const m of settingsText(text).matchAll(/^[ \t]*#\+(?:SEQ_TODO|TYP_TODO|TODO):[ \t]*(.*)$/gim)) {
    const words = m[1].trim().split(/\s+/).filter(Boolean);
    const bar = words.indexOf('|');
    const clean = (w) => w.replace(/\(.*\)$/, '');
    for (const w of words) {
      const k = /^(.+?)\(([^@!/)\s])/.exec(w); // WORD(key): the letter that picks the keyword in the fast selection
      if (k) keys[k[1]] = k[2];
      // WORD(key@/!): what is logged on entering the state (before the /) and on leaving it (after): @ asks for a note, ! records the time
      const m = /^(.+?)\((?:[^@!/)]*)([@!])?(?:\/([@!])?)?\)$/.exec(w);
      if (m && (m[2] || m[3])) marks[m[1]] = { enter: { '@': 'note', '!': 'time' }[m[2]] ?? null, leave: { '@': 'note', '!': 'time' }[m[3]] ?? null };
    }
    const open = (bar === -1 ? words.slice(0, -1) : words.slice(0, bar)).map(clean);
    const done = (bar === -1 ? words.slice(-1) : words.slice(bar + 1)).map(clean);
    if (open.length + done.length > 0) sequences.push({ open, done });
  }
  if (sequences.length === 0) sequences.push({ open: [...DEFAULT_TODO.open], done: [...DEFAULT_TODO.done] });
  return { sequences, marks, keys, open: sequences.flatMap((s) => s.open), done: sequences.flatMap((s) => s.done) };
}

/**
 * @typedef {{ line: number, level: number, parent: Head|null, children: Head[], end: number, bodyEnd: number,
 *   todo: string|null, title: string, tags: string[], priority: string|null, comment: boolean }} Head
 */

/**
 * Headings and per-line nodes, in line order. `end` is the line after the heading's subtree;
 * `bodyEnd` is the line where its own text ends (the first sub-heading, or `end`).
 * @param {string} text
 */
export function analyze(text) {
  const hit = analyzed.get(text);
  if (hit && hit.settings === settingsText(text)) { analyzed.delete(text); analyzed.set(text, hit); return hit; } // the most recently used stay
  const last = [...analyzed.values()].pop();
  const r = analyzeText(text, last?.parsed);
  r.settings = settingsText(text); // a setup file read again changes what the same text means
  analyzed.set(text, r);
  if (analyzed.size > 8) analyzed.delete(analyzed.keys().next().value);
  return r;
}
/** The last few analyses by text: views ask for the same text again for every heading and every move, and nothing changes the result. */
const analyzed = new Map();

function analyzeText(text, before) {
  const todo = todoOptions(text);
  const parsed = parseNodes(text, { todo: { open: todo.open, done: todo.done } }, before);
  const nodes = parsed.nodes;
  /** @type {Head[]} */ const heads = [];
  /** @type {Head[]} */ const stack = [];
  nodes.forEach((node, line) => {
    if (node.type !== 'headline') return;
    while (stack.length && stack[stack.length - 1].level >= node.level) { const t = stack.pop(); t.end = line; }
    const parent = stack.length ? stack[stack.length - 1] : null;
    const h = { line, level: node.level, parent, children: [], end: 0, bodyEnd: 0,
      todo: node.todo, title: node.title, tags: node.tags, priority: node.priority, comment: node.comment };
    heads.push(h);
    parent?.children.push(h);
    stack.push(h);
  });
  for (const h of stack) h.end = nodes.length;
  for (const h of heads) h.bodyEnd = h.children.length ? h.children[0].line : h.end;
  for (const h of heads) { h.foldEnd = foldEnd(nodes, h.line, h.end); h.foldBodyEnd = foldEnd(nodes, h.line, h.bodyEnd); }
  const fileTags = [...settingsText(text).matchAll(/^#\+FILETAGS:[ \t]*(.*)$/gim)].flatMap((m) => m[1].split(/[:\s]+/).filter(Boolean));
  if (fileTags.length) for (const h of heads) h.fileTags = fileTags;
  const items = listItems(nodes);
  const drawers = drawersOf(nodes);
  const blocks = blocksOf(nodes, text);
  return { heads, items, drawers, blocks, foldables: [...heads, ...items, ...drawers, ...blocks].sort((a, b) => a.line - b.line), nodes, total: nodes.length, todo, parsed };
}

/** Where the fold of the lines from a heading to `end` stops: the blank line before the next heading stays on the screen, and two or more all do (org-cycle-separator-lines is 2; conformance 0.1.258, 0.1.259). */
function foldEnd(nodes, line, end) {
  if (end >= nodes.length) return end;
  let e = end;
  while (e > line + 1 && nodes[e - 1].type === 'blank') e--;
  if (end - e > 1 && end - e < numberOf('org-cycle-separator-lines', 2)) e = end - 1; // fewer than the setting asks for: one shows
  return e;
}

/** Drawers (:PROPERTIES: and the like) that have an :END: before the next heading. They fold like headings do. */
function drawersOf(nodes) {
  const out = [];
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].type !== 'drawer-begin') continue;
    let end = i + 1;
    while (end < nodes.length && nodes[end].type !== 'drawer-end' && nodes[end].type !== 'headline') end++;
    if (end < nodes.length && nodes[end].type === 'drawer-end') {
      out.push({ line: i, level: 0, parent: null, children: [], end: end + 1, bodyEnd: end + 1, isDrawer: true });
      i = end;
    }
  }
  return out;
}

/** Blocks, and results with what belongs to them: TAB on their first line folds them, as it does a drawer (conformance 0.1.257 tab). */
function blocksOf(nodes, text) {
  const out = [];
  if (!/#\+(?:begin_|results)/i.test(text)) return out;
  const rows = text.split('\n');
  const add = (line, end) => { if (end > line + 1) out.push({ line, level: 0, parent: null, children: [], end, bodyEnd: end, isDrawer: true, isBlock: true }); };
  const open = [];
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].type === 'headline') open.length = 0;
    else if (nodes[i].type === 'block-begin') open.push(i);
    else if (nodes[i].type === 'block-end') { const from = open.pop(); if (from !== undefined) add(from, i + 1); }
    else if (/^[ \t]*#\+results(?:\[[^\]]*\])?:/i.test(rows[i])) {
      let end = i + 1;
      const kind = /^[ \t]*(?::( |$)|\||:results:|#\+begin_)/i.exec(rows[end] ?? '')?.[0].trim().toLowerCase();
      if (kind === ':' || kind === '|') while (end < nodes.length && (kind === '|' ? /^[ \t]*\|/ : /^[ \t]*:( |$)/).test(rows[end])) end++;
      else if (kind) { const last = kind === ':results:' ? /^[ \t]*:end:/i : /^[ \t]*#\+end_/i; while (end < nodes.length && !last.test(rows[end])) end++; end++; }
      add(i, Math.min(end, nodes.length));
    }
  }
  return out;
}


/**
 * List items, with the lines each one owns: the lines after it that are indented deeper, up to a heading,
 * a line at or left of its own indentation, or a second blank line. They fold like headings do.
 * @returns {{ line: number, indent: number, level: number, parent: any, children: any[], end: number, bodyEnd: number, isItem: true }[]}
 */
function listItems(nodes) {
  const items = [];
  const stack = [];
  nodes.forEach((n, i) => {
    if (n.type !== 'list-item') return;
    let last = i + 1;
    let blank = 0;
    let inBlock = false;
    for (let j = i + 1; j < nodes.length; j++) {
      const m = nodes[j];
      if (m.type === 'headline') break;
      if (m.type === 'blank') { if (++blank >= 2) break; continue; }
      if (inBlock || m.type === 'block-line' || m.type === 'block-end') {
        if (!inBlock) break;
        if (m.type === 'block-end') inBlock = false;
        last = j + 1;
        blank = 0;
        continue;
      }
      if (indentColumns(m.line.text) <= n.indent) break;
      if (m.type === 'block-begin') inBlock = true;
      last = j + 1;
      blank = 0;
    }
    while (stack.length && (stack[stack.length - 1].end <= i || stack[stack.length - 1].indent >= n.indent)) stack.pop();
    const parent = stack.length ? stack[stack.length - 1] : null;
    const item = { line: i, indent: n.indent, level: n.indent, parent, children: [], end: last, bodyEnd: last, isItem: true };
    parent?.children.push(item);
    items.push(item);
    stack.push(item);
  });
  for (const it of items) if (it.children.length) it.bodyEnd = it.children[0].line;
  return items;
}

const range = (a, b) => Array.from({ length: Math.max(0, b - a) }, (_, i) => a + i);

/** The lines hidden by the folds. */
export function hiddenLines(heads, folds) {
  const hidden = new Set();
  for (const h of heads) {
    const how = folds[h.line];
    if (how === 'all') for (const i of range(h.line + 1, h.foldEnd ?? h.end)) hidden.add(i);
    else if (how === 'body') for (const i of range(h.line + 1, h.foldBodyEnd ?? h.bodyEnd)) hidden.add(i);
  }
  for (const [k, how] of Object.entries(folds)) if (how === 'show') hidden.delete(Number(k));
  return hidden;
}

/** The headings that show an ellipsis because something under them is hidden. */
export function ellipsisLines(heads, folds) {
  const out = new Set();
  const hidden = hiddenLines(heads, folds);
  for (const h of heads) {
    if (folds[h.line] === 'show' && hidden.has(h.line + 1)) out.add(h.line);
    if ((folds[h.line] === 'all' && (h.foldEnd ?? h.end) > h.line + 1) || (folds[h.line] === 'body' && (h.foldBodyEnd ?? h.bodyEnd) > h.line + 1)) out.add(h.line);
  }
  return out;
}

const hasContent = (h) => h.end > h.line + 1;
const descendants = (h) => { const out = []; const go = (x) => { for (const c of x.children) { out.push(c); go(c); } }; go(h); return out; };

/** The cycle state of one heading: 'folded', 'children' or 'subtree'. */
export function stateOf(h, folds) {
  if (folds[h.line]) return 'folded';
  if (h.children.length > 0 && h.children.filter(hasContent).every((c) => folds[c.line] === 'all') && h.children.some(hasContent)) return 'children';
  return 'subtree';
}

/** True for a heading tagged ARCHIVE itself (a tag it only inherits does not count, as in Emacs). */
const isArchived = (h) => !h.isDrawer && Array.isArray(h.tags) && h.tags.includes('ARCHIVE');

/**
 * Folds every archived tree under `scope` (a heading, or null for the whole buffer) back to its heading, the way
 * org-cycle-hide-archived-subtrees does after a cycle when org-cycle-open-archived-trees is nil.
 */
function foldArchived(heads, folds, scope = null) {
  const f = { ...folds };
  for (const h of heads) {
    if (!isArchived(h) || !hasContent(h)) continue;
    if (scope && !(h.line >= scope.line && h.line < scope.end)) continue;
    for (const d of heads) if (d.line > h.line && d.line < h.end) delete f[d.line];
    f[h.line] = 'all';
  }
  return f;
}

/**
 * Cycles one heading: folded, then children, then the whole subtree, then folded again, as Emacs does.
 * `last` is the state the previous press of TAB on this heading left it in; without it the state is read from the folds.
 * With no sub-headings there is no children state.
 * @returns {{ folds: object, state: 'folded'|'children'|'subtree' } | null} null when nothing is under the heading
 */
export function cycle(heads, folds, line, last = null, { openArchived = false } = {}) {
  const h = heads.find((x) => x.line === line);
  if (!h || !hasContent(h)) return null;
  // When a sparse tree holds part of this heading's subtree open, the first TAB folds the heading and drops what the tree held open, as Emacs does.
  const held = Object.entries(folds).filter(([k, how]) => how === 'show' && Number(k) > h.line && Number(k) < h.end).map(([k]) => k);
  if (held.length) {
    const f = { ...folds };
    for (const k of held) delete f[k];
    for (const d of descendants(h)) delete f[d.line];
    f[h.line] = 'all';
    return { folds: f, state: 'folded' };
  }
  const apply = (state) => {
    const f = { ...folds };
    for (const d of descendants(h)) delete f[d.line];
    for (const d of heads) if (d.isDrawer && d.line > h.line && d.line < h.end) delete f[d.line];
    delete f[h.line];
    if (state === 'folded') f[h.line] = 'all';
    else if (state === 'children') for (const c of h.children) if (hasContent(c)) f[c.line] = 'all';
    return f;
  };
  const order = ['folded', 'children', 'subtree'];
  let at = order.indexOf(last ?? stateOf(h, folds));
  at = (at + 1) % 3;
  if (order[at] === 'children' && h.children.length === 0) at = (at + 1) % 3;
  if (openArchived) return { folds: apply(order[at]), state: order[at] };
  // An archived tree stays closed: TAB on it says CHILDREN again and shows nothing, and an archived tree under the heading is folded after the cycle
  if (isArchived(h) && order[at] !== 'folded') return { folds: apply('folded'), state: 'children', last: 'folded' };
  return { folds: order[at] === 'folded' ? apply('folded') : foldArchived(heads, apply(order[at]), h), state: order[at] };
}

/** C-c TAB on a heading: `levels` levels of headings under it show, and no text (org-fold-show-children). */
export function showChildren(heads, folds, line, levels = 1) {
  const h = heads.find((x) => x.line === line);
  if (!h) return null;
  const f = { ...folds };
  for (const d of heads) if (d.line >= h.line && d.line < h.end) delete f[d.line];
  const go = (x, left) => { if (!hasContent(x)) return; f[x.line] = x.children.length && left > 0 ? 'body' : 'all'; if (left > 0) for (const c of x.children) go(c, left - 1); };
  go(h, levels);
  return f;
}

/**
 * One level of folding for a heading: dir 1 shows more (folded, children, subtree), dir -1 shows less. null when it is already at that end or has nothing under it.
 * @returns {{ folds: object, state: 'folded'|'children'|'subtree' } | null}
 */
export function stepFold(heads, folds, line, dir, opts = {}) {
  const h = heads.find((x) => x.line === line);
  if (!h || !hasContent(h)) return null;
  const order = h.children.some(hasContent) ? ['folded', 'children', 'subtree'] : ['folded', 'subtree'];
  const at = order.indexOf(stateOf(h, folds)) + dir;
  if (at < 0 || at >= order.length) return null;
  let f = folds;
  let last = stateOf(h, folds);
  for (let i = 0; i < 4; i++) {
    const r = cycle(heads, f, line, last, opts);
    if (!r) return null;
    if (r.state === order[at]) return r;
    f = r.folds;
    last = r.last ?? r.state;
  }
  return null;
}

/** Headings only (everything folded to the top level). The text before the first heading stays visible. */
export const overview = (heads) => {
  const real = heads.filter((h) => !h.isDrawer);
  const top = Math.min(...real.map((x) => x.level));
  return Object.fromEntries(real.filter((h) => h.level === top && !h.parent && hasContent(h)).map((h) => [h.line, 'all']));
};

/** Every heading shown, with its own text hidden. With `depth`, headings deeper than that are hidden too. */
export function contents(heads, depth = Infinity) {
  const f = {};
  for (const h of heads) {
    if (h.level > depth) continue;
    if (h.level === depth) { if (hasContent(h)) f[h.line] = 'all'; } else if (h.bodyEnd > h.line + 1) f[h.line] = 'body';
  }
  return f;
}

/**
 * Buffer-wide cycle (S-TAB): overview, then contents, then everything shown, as Emacs does. `last` is the state the previous press left when that was the
 * previous command too; after any other command the cycle starts again at overview, whatever is folded.
 */
export function cycleGlobal(heads, folds, { openArchived = false, last = null } = {}) {
  const shape = (f) => (openArchived ? f : foldArchived(heads, f));
  if (last === 'overview') return { folds: shape(contents(heads)), state: 'contents' };
  if (last === 'contents') return { folds: shape({}), state: 'show all' };
  return { folds: overview(heads), state: 'overview' };
}

/** The folds a file asks for with #+STARTUP. Without one, everything is shown. */
export function startupFolds(text, { openArchived = false, drawers: foldDrawers = true } = {}) {
  const { heads, drawers } = analyze(text);
  const done = (f) => (openArchived ? f : foldArchived(heads, f));
  const closed = Object.fromEntries((foldDrawers ? drawers : []).map((d) => [d.line, 'all']));
  for (const m of settingsText(text).matchAll(/^[ \t]*#\+STARTUP:[ \t]*(.*)$/gim)) {
    for (const w of m[1].toLowerCase().split(/\s+/)) {
      if (w === 'overview') return done({ ...closed, ...overview(heads) });
      if (w === 'content') return done({ ...closed, ...contents(heads) });
      if (w === 'showall' || w === 'showeverything') return done(closed);
      const n = /^show([2-5])levels$/.exec(w);
      if (n) return done({ ...closed, ...contents(heads, Number(n[1])) });
    }
  }
  return done(closed);
}

/** What #+STARTUP says about indentation: true for indent, false for noindent, null when it says nothing (the last one wins). */
export const startupIndent = (text) => indentIn(settingsText(text));
const indentIn = lastText(function indentIn(text) {
  let on = null;
  for (const m of text.matchAll(/^[ \t]*#\+STARTUP:[ \t]*(.*)$/gim)) {
    for (const w of m[1].toLowerCase().split(/\s+/)) { if (w === 'indent') on = true; else if (w === 'noindent') on = false; }
  }
  return on;
});

/** What #+STARTUP says about links: true for descriptivelinks, false for literallinks, null when it says nothing (the last one wins). */
export const startupLinks = (text) => linksIn(settingsText(text));
const linksIn = lastText(function linksIn(text) {
  let on = null;
  for (const m of text.matchAll(/^[ \t]*#\+STARTUP:[ \t]*(.*)$/gim)) for (const w of m[1].toLowerCase().split(/\s+/)) { if (w === 'descriptivelinks') on = true; else if (w === 'literallinks') on = false; }
  return on;
});

/** What #+STARTUP says about odd levels: true for odd, false for oddeven, null when it says nothing (the last one wins). */
export const startupOdd = (text) => oddIn(settingsText(text));
const oddIn = lastText(function oddIn(text) {
  let on = null;
  for (const m of text.matchAll(/^[ \t]*#\+STARTUP:[ \t]*(.*)$/gim)) for (const w of m[1].toLowerCase().split(/\s+/)) { if (w === 'odd') on = true; else if (w === 'oddeven') on = false; }
  return on;
});

/**
 * What #+STARTUP says about logging, by the Emacs variable it sets: 'time', 'note' or 'nil' for org-log-done, org-log-repeat, org-log-reschedule,
 * org-log-redeadline and org-log-refile, and 'LOGBOOK' or null for org-log-into-drawer. A variable that STARTUP does not mention is left out;
 * where several words name the same variable the last one wins.
 */
export const startupLog = (text) => logIn(settingsText(text));
const logIn = lastText(function logIn(text) {
  const out = {};
  const forms = { done: 'org-log-done', repeat: 'org-log-repeat', reschedule: 'org-log-reschedule', redeadline: 'org-log-redeadline', refile: 'org-log-refile' };
  for (const m of text.matchAll(/^[ \t]*#\+STARTUP:[ \t]*(.*)$/gim)) {
    for (const w of m[1].toLowerCase().split(/\s+/)) {
      const x = /^(log|lognote|nolog)(done|repeat|reschedule|redeadline|refile)$/.exec(w);
      if (x) out[forms[x[2]]] = x[1] === 'log' ? 'time' : x[1] === 'lognote' ? 'note' : 'nil';
      else if (w === 'logdrawer') out['org-log-into-drawer'] = 'LOGBOOK';
      else if (w === 'nologdrawer') out['org-log-into-drawer'] = null;
    }
  }
  return out;
});

const count = (s) => (s.match(/\n/g) ?? []).length;

/** Moves fold line numbers along with a text edit, dropping folds in removed lines. */
export function remapFolds(folds, oldText, from, to, insert) {
  const startLine = count(oldText.slice(0, from));
  const removed = count(oldText.slice(from, to));
  const added = count(insert);
  const out = {};
  for (const [k, how] of Object.entries(folds)) {
    const line = Number(k);
    if (line <= startLine) out[line] = how;
    else if (line > startLine + removed) out[line + added - removed] = how;
  }
  return out;
}

/** Keeps only the folds that sit on a heading with something to hide. */
export function validFolds(heads, folds) {
  const by = new Map(heads.map((h) => [h.line, h]));
  return Object.fromEntries(Object.entries(folds).filter(([k, how]) => {
    const h = by.get(Number(k));
    return how === 'show' || (h && (how === 'all' ? hasContent(h) : h.bodyEnd > h.line + 1));
  }));
}

/** The smallest change that turns `a` into `b`, as one replacement of `a`. */
export function diff(a, b) {
  const max = Math.min(a.length, b.length);
  let from = 0;
  while (from < max && a[from] === b[from]) from++;
  let tail = 0;
  while (tail < max - from && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  return { from, to: a.length - tail, insert: b.slice(from, b.length - tail) };
}

/**
 * Opens what hides the given line and nothing else, as Emacs's reveal does: the headings above it open to show their children, whose
 * own subtrees stay folded unless they lead to the line. With `entry`, the heading the line is on (or under) also shows its text.
 * @param {object[]} heads the foldable headings and drawers
 * @param {Record<number, string>} folds
 * @param {number} line
 */
export function reveal(heads, folds, line, { entry = false } = {}) {
  const f = { ...folds };
  const chain = heads.filter((h) => h.line <= line && line < h.end);
  const onPath = new Set(chain.map((h) => h.line));
  const target = [...chain].reverse().find((h) => !h.isDrawer);
  const foldChildren = (h) => { for (const c of h.children ?? []) if (!onPath.has(c.line) && c.end > c.line + 1 && f[c.line] === undefined) f[c.line] = 'all'; };
  let exposed = false; // once a folded subtree opens, every heading on the way down shows its children, not their subtrees
  for (const h of chain) {
    const wanted = line > h.line || (entry && h === target);
    if (f[h.line] === 'all' && wanted) { delete f[h.line]; foldChildren(h); exposed = true; }
    else {
      if (f[h.line] === 'body' && ((line > h.line && line < h.bodyEnd) || (entry && h === target))) delete f[h.line];
      if (exposed && !h.isDrawer) foldChildren(h);
    }
  }
  return f;
}

/**
 * What a search accepted on `line` leaves open: every fold over the line opens whole (the subtrees and drawers inside it come open too), and nothing
 * else changes. The caller starts from the folds the search began with, so a match passed on the way leaves nothing open.
 */
export function revealMatch(heads, folds, line) {
  const f = { ...folds };
  for (const h of heads) {
    if (!(h.line < line && line < h.end)) continue;
    if (f[h.line] === 'all' || (f[h.line] === 'body' && line < h.bodyEnd)) delete f[h.line];
  }
  return f;
}

/**
 * What stays open when a search ends on `line`: a match in a heading opens the fold from that heading on, one in the text of an entry from the heading
 * above that entry's. Of what stands before, only the headings on the way down show (conformance 0.1.263 is-fold).
 */
export function keepMatch(heads, folds, line) {
  const f = revealMatch(heads, folds, line);
  const opened = heads.filter((h) => folds[h.line] === 'all' && f[h.line] === undefined);
  if (!opened.length) return f;
  const top = opened[0]; // the outermost: the folds inside it are one with it
  const own = heads.filter((h) => h.tags && h.line <= line && line < h.end).pop();
  if (!top.tags || !own) return f;
  const from = own.line === line ? own : own.parent ?? own;
  if (from.line <= top.line) return f;
  for (const h of opened) if (h !== top) delete f[h.line];
  f[top.line] = 'all';
  for (const h of heads) if (h.tags && h.line > top.line && h.line < from.line && from.line < h.end) f[h.line] = 'show';
  for (const i of range(from.line, top.end)) f[i] = 'show';
  return f;
}

/** The details org-show-context-detail names. */
export const CONTEXT_DETAILS = ['minimal', 'local', 'ancestors', 'ancestors-full', 'lineage', 'tree', 'canonical'];

/**
 * The lines that show around `line` besides itself, for a detail of org-show-context-detail (conformance 0.1.251 cx-*).
 * @param {Head[]} heads headings only
 * @returns {number[]}
 */
export function contextLines(heads, line, detail) {
  let k = -1;
  heads.forEach((x, i) => { if (x.line <= line && line < x.end) k = i; });
  if (k < 0) return [];
  const h = heads[k];
  const out = [h.line];
  const inside = line > h.line;
  if (inside) out.push(...range(h.line + 1, heads[k + 1]?.line ?? h.end)); // the match is in an entry: all of its text
  const above = []; for (let a = h.parent; a; a = a.parent) above.push(a);
  if (!['minimal', 'local'].includes(detail)) out.push(...above.map((a) => a.line));
  if (detail === 'ancestors-full') out.push(...range(h.line, h.end));
  if (['local', 'lineage', 'tree', 'canonical'].includes(detail) && inside && heads[k + 1]) out.push(heads[k + 1].line);
  if (['lineage', 'tree', 'canonical'].includes(detail)) out.push(...(h.parent?.children ?? []).map((c) => c.line));
  if (['tree', 'canonical'].includes(detail)) out.push(...above.flatMap((a) => a.children.map((c) => c.line)));
  if (detail === 'canonical') { out.push(...h.children.map((c) => c.line)); for (const a of above) out.push(...range(a.line + 1, a.children[0]?.line ?? a.end)); }
  return [...new Set(out)];
}

/** The folds with these lines shown and nothing else changed. */
export function withShown(heads, folds, lines) {
  const hidden = hiddenLines(heads, folds);
  const f = { ...folds };
  for (const n of lines) if (hidden.has(n)) f[n] = 'show';
  return f;
}

/** C-c C-r: the lines around `line` that Emacs opens; `how` is 'lineage', 'canonical' (C-u) or 'parent' (C-u C-u: the whole subtree of the heading above). */
export function revealContext(heads, line, how) {
  if (how !== 'parent') return [line, ...contextLines(heads, line, how)];
  let h = null;
  for (const x of heads) if (x.line <= line && line < x.end) h = x;
  const top = h?.parent ?? h;
  return top ? range(top.line, top.end) : [line];
}

/**
 * A sparse tree: everything folded to the top level, except the given lines and what `detail` shows around them (the headings above them, unless the
 * setting says otherwise). Replaces the folds, or adds to `base`. Lines before the first heading are left alone.
 * @param {Head[]} heads headings only
 * @param {number[]} lines the lines that matched
 */
export function sparseFolds(heads, lines, { detail = 'ancestors', base = null } = {}) {
  const folds = { ...base };
  if (base === null) for (const h of heads) if (!h.parent && hasContent(h)) folds[h.line] = 'all';
  const shown = lines.filter((n) => heads.some((x) => x.line <= n && n < x.end));
  if (detail !== 'ancestors') return withShown(heads, folds, shown.flatMap((n) => [n, ...contextLines(heads, n, detail)]));
  const more = {};
  for (const line of shown) {
    let h = null;
    for (const x of heads) if (x.line <= line && line < x.end) h = x;
    if (h.line !== line) more[line] = 'show';
    for (let a = h; a; a = a.parent) if (a.parent) more[a.line] = 'show';
  }
  return base === null ? { ...folds, ...more } : withShown(heads, folds, Object.keys(more).map(Number));
}
