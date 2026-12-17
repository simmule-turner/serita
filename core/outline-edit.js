// Structure edits on headings. Each takes the text and the heading's line number and returns
// { text, line, remap } where `remap` moves a fold's line number to its place in the new text
// (null when the line is gone). Errors carry the message Emacs shows.

import { stepCode } from './priority.js';
import { splitLines, TAGS } from './parse.js';
import { analyze } from './outline.js';
import { repair } from './lists.js';
import { drawerOf } from './properties.js';

const join = (lines) => lines.map((l) => l.text + l.eol).join('');
const same = (n) => n;
const headOf = (text, line) => {
  const a = analyze(text);
  const h = a.heads.find((x) => x.line === line);
  if (!h) throw new Error('Not at a heading');
  return { ...a, h };
};

/** Changes the level of one heading, or of its whole subtree. delta is -1 (promote) or +1 (demote). */
export function changeLevel(text, line, delta, subtree) {
  const { heads, h } = headOf(text, line);
  const lines = splitLines(text);
  const targets = heads.filter((x) => (subtree ? x.line >= h.line && x.line < h.end : x.line === h.line));
  if (delta < 0 && targets.some((x) => x.level === 1)) throw new Error('Cannot promote to level 0');
  for (const t of targets) {
    const stars = lines[t.line].text.match(/^\*+/)[0];
    lines[t.line] = { ...lines[t.line], text: '*'.repeat(stars.length + delta) + lines[t.line].text.slice(stars.length) };
  }
  return { text: join(lines), line, remap: same };
}

/**
 * Swaps two blocks of lines (a before b); lines between them stay where they are. The file's last line may lack a
 * line ending, which stays at the end of the file. `remap` moves a line number of the old text to the new one.
 */
function swapBlocks(lines, a, b) {
  const first = lines.slice(a.from, a.to);
  const gap = lines.slice(a.to, b.from);
  const second = lines.slice(b.from, b.to);
  if (b.to === lines.length && lines[lines.length - 1].eol === '') {
    second[second.length - 1] = { ...second[second.length - 1], eol: '\n' };
    first[first.length - 1] = { ...first[first.length - 1], eol: '' };
  }
  const shift = second.length + gap.length;
  const remap = (n) => {
    if (n >= a.from && n < a.to) return n + shift;
    if (n >= b.from && n < b.to) return n - (b.from - a.from);
    if (n >= a.to && n < b.from) return n + second.length - first.length;
    return n;
  };
  return { lines: [...lines.slice(0, a.from), ...second, ...gap, ...first, ...lines.slice(b.to)], remap, firstAt: a.from + shift, secondAt: a.from };
}

/** Moves a heading's subtree before its previous sibling (dir -1) or after its next one (dir 1). */
export function moveSubtree(text, line, dir) {
  const { h } = headOf(text, line);
  const sibs = h.parent ? h.parent.children : analyze(text).heads.filter((x) => !x.parent);
  const other = sibs[sibs.findIndex((x) => x.line === h.line) + dir];
  if (!other) throw new Error('Cannot move past superior level or buffer limit');
  const [first, second] = dir < 0 ? [other, h] : [h, other];
  const r = swapBlocks(splitLines(text), { from: first.line, to: first.end }, { from: second.line, to: second.end });
  return { text: join(r.lines), line: dir < 0 ? r.secondAt : r.firstAt, remap: r.remap };
}

/** Adds an empty sibling heading after the subtree of the one at `line`. The new heading's line is returned. */
export function insertHeadingAfter(text, line, title = '', atParentEnd = false) {
  const { h } = headOf(text, line);
  const end = atParentEnd && h.parent ? h.parent.end : h.end;
  const lines = splitLines(text);
  const stars = '*'.repeat(h.level);
  if (end > 0 && lines[end - 1].eol === '') lines[end - 1] = { ...lines[end - 1], eol: '\n' };
  lines.splice(end, 0, { text: `${stars} ${oneLine(title)}`, eol: lines.length > end ? '\n' : '' });
  return { text: join(lines), line: end, remap: (n) => (n >= end ? n + 1 : n) };
}

/**
 * Starts a heading at `pos`, at the level of the heading it is in or under (level 1 before the first heading).
 * At the start of a heading line the new heading goes above it; at the start of any other line that line becomes a heading;
 * anywhere else the line breaks at `pos` and the rest of it becomes the new heading's text.
 * @returns {{ text: string, pos: number, remap: (n: number) => number }}
 */
export function insertHeadingHere(text, pos) {
  const lines = splitLines(text);
  let at = 0;
  let line = 0;
  while (line + 1 < lines.length && at + lines[line].text.length + lines[line].eol.length <= pos) { at += lines[line].text.length + lines[line].eol.length; line++; }
  const heads = analyze(text).heads;
  const here = heads.find((x) => x.line === line);
  const above = [...heads].reverse().find((x) => x.line <= line);
  const stars = '*'.repeat((here ?? above)?.level ?? 1);
  const col = pos - at;
  const mark = `${stars} `;
  if (col === 0 && here) return { text: text.slice(0, pos) + mark + '\n' + text.slice(pos), pos: pos + mark.length, remap: (n) => (n >= line ? n + 1 : n) };
  if (col === 0) return { text: text.slice(0, pos) + mark + text.slice(pos), pos: pos + mark.length, remap: (n) => n };
  return { text: `${text.slice(0, pos)}\n${mark}${text.slice(pos)}`, pos: pos + 1 + mark.length, remap: (n) => (n > line ? n + 1 : n) };
}

/**
 * Changes the TODO state in the sequence the heading is in: none, the first word, ..., the last, none (dir 1);
 * dir -1 goes the other way; `to` (a keyword, or null for none) names the state to set instead; tags are aligned again at `column`. The statistics cookie of the parent heading, [done/total] or [percent%], counts its child
 * headings that have a TODO word and is brought up to date.
 */
export function cycleTodo(text, line, dir = 1, column = DEFAULT_TAGS_COLUMN, to = undefined) {
  const { h, todo } = headOf(text, line);
  const seq = todo.sequences.find((s) => [...s.open, ...s.done].includes(h.todo)) ?? todo.sequences[0];
  const states = [null, ...seq.open, ...seq.done];
  const at = states.indexOf(h.todo);
  const next = to !== undefined ? to : states[(at + dir + states.length) % states.length];
  const lines = splitLines(text);
  const t = lines[line].text;
  const m = /^(\*+ +)(?:(\S+)(?: +|$))?/.exec(t);
  const rest = h.todo === null ? t.slice(m[1].length) : t.slice(m[0].length);
  const changed = m[1] + (next === null ? '' : `${next}${rest === '' ? '' : ' '}`) + rest;
  lines[line] = { ...lines[line], text: h.tags.length ? withTags(changed.replace(/\s+:[^\s:]+(?::[^\s:]+)*:\s*$/, ''), h.tags, column) : changed };
  return { text: updateAncestors(join(lines), line), line, remap: same, state: next };
}

/** The state C-N and C-u C-u ask for: the Nth keyword of the sequence (none past its end), or the first of the next sequence; undefined for any other argument. */
export function todoTarget(a, todo, from) {
  const seq = todo.sequences.find((x) => [...x.open, ...x.done].includes(from)) ?? todo.sequences[0];
  if (a?.num > 0) { const all = [...seq.open, ...seq.done]; return a.num <= all.length ? all[a.num - 1] : null; }
  if (a?.list === 16) return todo.sequences[(todo.sequences.indexOf(seq) + 1) % todo.sequences.length].open[0] ?? null;
  return undefined;
}


/**
 * Sets the priority of the heading ([#A] to [#C], or null for none), keeping its TODO word, title and tags, which are aligned again.
 * `step` is what S-up (-1) and S-down (1) do: with no priority up gives the lowest and down the highest; past
 * the end the priority is removed.
 */
export function setPriority(text, line, priority, column = DEFAULT_TAGS_COLUMN) {
  const { h } = headOf(text, line);
  const lines = splitLines(text);
  const base = `${'*'.repeat(h.level)} ${h.todo ? `${h.todo} ` : ''}${priority ? `[#${priority}] ` : ''}${h.comment ? 'COMMENT ' : ''}${h.title}`.trimEnd();
  lines[line] = { ...lines[line], text: withTags(base, h.tags, column) };
  return { text: join(lines), line, remap: same };
}

export function stepPriority(text, line, dir, column = DEFAULT_TAGS_COLUMN) {
  const { h } = headOf(text, line);
  return setPriority(text, line, stepCode(h.priority, dir), column);
}

export const DEFAULT_TAGS_COLUMN = -77;
const oneLine = (s) => s.replace(/\s*[\r\n]+\s*/g, ' ').trim();

/**
 * A headline's text with its tags aligned to `column`: a negative number is the column the line ends at, a positive one the column
 * the tags start at, and 0 puts them one space after the title. There is always at least one space.
 */
export function withTags(base, tags, column) {
  const tagText = tags.length ? `:${tags.join(':')}:` : '';
  if (tagText === '') return base;
  const pad = column < 0 ? -column - base.length - tagText.length : column > 0 ? column - base.length : 1;
  return base + ' '.repeat(Math.max(1, pad)) + tagText;
}

/** Sets the heading's tags. */
export function setTags(text, line, tags, column = DEFAULT_TAGS_COLUMN) {
  headOf(text, line);
  const lines = splitLines(text);
  lines[line] = { ...lines[line], text: withTags(lines[line].text.replace(new RegExp(TAGS.source, 'u'), ''), tags, column) };
  return { text: join(lines), line, remap: same };
}

/** Replaces a heading's title; the stars, TODO word, priority and tags stay. */
export function setTitle(text, line, title, column = DEFAULT_TAGS_COLUMN) {
  const { h } = headOf(text, line);
  const lines = splitLines(text);
  const base = `${'*'.repeat(h.level)} ${h.todo ? `${h.todo} ` : ''}${h.priority ? `[#${h.priority}] ` : ''}${h.comment ? 'COMMENT ' : ''}${oneLine(title)}`;
  lines[line] = { ...lines[line], text: withTags(base, h.tags, column) };
  return { text: join(lines), line, remap: same };
}

const CHECKBOX = /^([ \t]*(?:[-+*]|\d+[.)])[ \t]+(?:\[@\d+\][ \t]+)?\[)([ X-])\]/;
const COOKIE = /\[(\d*)\/(\d*)\]|\[(\d*)%\]/;

/** Rewrites the first statistics cookie in a line: [done/total] or [percent%]. */
function withCookie(text, done, total) {
  return retag(text.replace(COOKIE, (all, a, b) => (a !== undefined ? `[${done}/${total}]` : `[${total ? Math.floor((100 * done) / total) : 0}%]`)), tagsColumnNow());
}

/** After a checkbox changed: the boxes and cookies of the items above it and of the heading follow what is below them. */
export function refreshAbove(a, lines, item, line) {
  const set = (n, patch) => { lines[n] = { ...lines[n], text: patch(lines[n].text) }; };
  const boxes = (list) => list.map((c) => CHECKBOX.exec(lines[c.line].text)).filter(Boolean);
  const count = (list) => { const b = boxes(list); return { done: b.filter((x) => x[2] === 'X').length, open: b.filter((x) => x[2] === '-').length, total: b.length }; };
  const head = a.heads.filter((x) => x.line < line && x.bodyEnd > line).pop();
  const byTodo = head && cookieWords(lines, head, false).includes('todo'); // COOKIE_DATA todo of the entry itself (not an ancestor's) leaves the cookies as they are (conformance 0.1.206)
  for (let p = item.parent; p; p = p.parent) {
    const { done, open, total } = count(p.children);
    if (total === 0) continue;
    const state = done === total ? 'X' : done === 0 && open === 0 ? ' ' : '-';
    set(p.line, (t) => { const boxed = t.replace(CHECKBOX, (all, pre) => `${pre}${state}]`); return byTodo ? boxed : withCookie(boxed, done, total); });
  }
  if (head && !byTodo) {
    const { done, total } = count(a.items.filter((x) => !x.parent && x.line > head.line && x.line < head.bodyEnd));
    if (total > 0) set(head.line, (t) => withCookie(t, done, total));
  }
}

/**
 * Turns a checkbox on or off: [ ] and [-] become [X], [X] becomes [ ]. The checkboxes of the items above it, and the
 * cookies ([2/4], [50%]) of those items and of the heading, are brought up to date. Returns null when the line has no checkbox.
 */
export function toggleCheckbox(text, line, { lenient = false, hierarchical = hierarchyNow(), fix = false } = {}) {
  const a = analyze(text);
  const lines = splitLines(text);
  const item = a.items.find((x) => x.line === line);
  const m = item && CHECKBOX.exec(lines[line].text);
  if (!m) return null;
  const set = (n, patch) => { lines[n] = { ...lines[n], text: patch(lines[n].text) }; };
  const kids = item.children.filter((c) => CHECKBOX.test(lines[c.line].text));
  if (kids.length) {
    // C-c C-c refuses a partly checked item; org-toggle-checkbox just sets its box from the ones below
    if (m[2] === '-' && !lenient) throw new Error('Cannot toggle an item with unfinished sub-items');
    // C-c C-c on an item with checkboxes below it sets its box from them; a partly checked item cannot be switched
    const done = kids.filter((c) => CHECKBOX.exec(lines[c.line].text)[2] === 'X').length;
    const open = kids.filter((c) => CHECKBOX.exec(lines[c.line].text)[2] === '-').length;
    set(line, (t) => t.replace(CHECKBOX, (all, pre) => `${pre}${done === kids.length ? 'X' : done === 0 && open === 0 ? ' ' : '-'}]`));
  } else set(line, (t) => `${m[1]}${m[2] === 'X' ? ' ' : 'X'}${t.slice(m[0].length - 1)}`);
  refreshAbove(a, lines, item, line);
  const settled = settleSection(join(lines), line, hierarchical);
  return { text: fix ? (repair(settled, line).text ?? settled) : settled, line, remap: same }; // C-c C-c repairs the bullets of the list too (conformance 0.1.212)
}

/**
 * What Emacs does after a box changed (results of run 0.1.191): every item of the list that has boxes below it takes its own box from them, and every
 * cookie of the section (the lines up to the next heading of any level) is counted again. Another list or a child heading is not touched.
 */
function settleStates(lines, deepFirst) { // every item with boxes below it takes its own box from them, deepest first
  for (const it of deepFirst) {
    const kids = it.children.filter((c) => CHECKBOX.test(lines[c.line].text));
    if (!kids.length) continue;
    const st = kids.map((c) => CHECKBOX.exec(lines[c.line].text)[2]);
    const done = st.filter((x) => x === 'X').length;
    const state = done === kids.length ? 'X' : done === 0 && !st.includes('-') ? ' ' : '-';
    lines[it.line] = { ...lines[it.line], text: lines[it.line].text.replace(CHECKBOX, (all, pre) => `${pre}${state}]`) };
  }
}

function settleSection(text, line, hierarchical) {
  const a = analyze(text);
  const lines = splitLines(text);
  const me = a.items.find((x) => x.line === line);
  const tops = a.items.filter((x) => !x.parent);
  let top = me; while (top?.parent) top = top.parent;
  if (top) {
    const run = [top];
    const blank = (from, to) => lines.slice(from, to).every((l) => l.text.trim() === '') && to - from <= 1;
    for (let i = tops.indexOf(top) + 1; i < tops.length && tops[i].indent === top.indent && blank(tops[i - 1].end, tops[i].line); i++) run.push(tops[i]);
    for (let i = tops.indexOf(top) - 1; i >= 0 && tops[i].indent === top.indent && blank(tops[i].end, tops[i + 1].line); i--) run.unshift(tops[i]);
    const inList = (x) => { let t = x; while (t.parent) t = t.parent; return run.includes(t); };
    const deepFirst = a.items.filter((x) => inList(x) && CHECKBOX.test(lines[x.line].text)).sort((p, q) => q.line - p.line);
    settleStates(lines, deepFirst);
  }
  const head = a.heads.filter((x) => x.line <= line).pop();
  const from = head ? head.line : 0;
  const next = a.heads.find((x) => x.line > line);
  const to = next ? next.line : lines.length;
  const slice = updateCheckboxCounts(join(lines.slice(from, to)), { hierarchical, flags: head && cookieWords(lines, head, false).includes('recursive') && !cookieWords(lines, head, false).includes('todo') ? ['recursive'] : null }); // the recursive COOKIE_DATA of the entry counts nested boxes (conformance 0.1.212)
  return join([...lines.slice(0, from), ...splitLines(slice), ...lines.slice(to)]);
}

const markerOf = (t) => /^[ \t]*(?:[-+*]|\d+[.)])[ \t]+/.exec(t)[0];

/** The item next to this one in the same list, in direction dir (-1 above, 1 below), when nothing but one blank line is between. */
function neighbor(items, lines, it, dir) {
  const same = items.filter((x) => x.parent === it.parent && x.indent === it.indent);
  const other = same[same.findIndex((x) => x.line === it.line) + dir];
  if (!other) return null;
  const [a, b] = dir < 0 ? [other, it] : [it, other];
  const gap = lines.slice(a.end, b.line);
  return gap.length <= 1 && gap.every((l) => l.text.trim() === '') ? other : null;
}

const ITEM_LOST = new Error('Not on a list item');

/** Moves a list item, with its sub-items, above or below its neighbor. Numbers of an ordered list stay in order. */
export function moveItem(text, line, dir) {
  const a = analyze(text);
  const it = a.items.find((x) => x.line === line);
  if (!it) throw ITEM_LOST;
  const lines = splitLines(text);
  const other = neighbor(a.items, lines, it, dir);
  if (!other) throw new Error(`Cannot move this item further ${dir < 0 ? 'up' : 'down'}`);
  const [first, second] = dir < 0 ? [other, it] : [it, other];
  const r = swapBlocks(lines, { from: first.line, to: first.end }, { from: second.line, to: second.end });
  const at = dir < 0 ? r.secondAt : r.firstAt;
  const fixed = repair(join(r.lines), at);
  return { text: fixed.text ?? join(r.lines), line: at, remap: r.remap };
}

/**
 * Changes a list item's indentation: delta 1 makes it a sub-item of the item above, -1 moves it out to its parent's level.
 * The sub-items stay where they are unless withChildren is set.
 */
export function indentItem(text, line, delta, withChildren) {
  const a = analyze(text);
  const it = a.items.find((x) => x.line === line);
  if (!it) throw ITEM_LOST;
  const lines = splitLines(text);
  let to;
  if (delta > 0) {
    const above = neighbor(a.items, lines, it, -1);
    if (!above) throw new Error('Cannot indent the first item of a list');
    to = above.indent + markerOf(lines[above.line].text).length - above.indent;
  } else {
    if (!it.parent) throw new Error('Cannot outdent a top-level item');
    to = it.parent.indent;
  }
  const d = to - it.indent;
  for (let n = it.line; n < (withChildren ? it.end : it.bodyEnd); n++) {
    const t = lines[n].text;
    if (t.trim() === '') continue;
    lines[n] = { ...lines[n], text: d > 0 ? ' '.repeat(d) + t : t.slice(Math.min(-d, indentOf(t))) };
  }
  const fixed = repair(join(lines), line);
  return { text: fixed.text ?? join(lines), line, remap: same };
}

const indentOf = (s) => s.match(/^[ \t]*/)[0].length;

const ANY_COOKIE = /\[(\d*)\/(\d*)\]|\[(\d*)%\]/g;
const fillCookies = (t, done, total, empty = 0, align = true) => (align ? (x) => retag(x, tagsColumnNow()) : (x) => x)(t.replace(ANY_COOKIE, (all, a) => (a !== undefined ? `[${done}/${total}]` : `[${total ? Math.floor((100 * done) / total) : empty}%]`))); // `empty`: the percent of nothing counted; `align` false leaves the tags where they are

let hierarchyNow = () => true;
/** org-checkbox-hierarchical-statistics, read when a cookie is counted: true counts the direct checkboxes of an item (the Emacs default); false counts every one below it. */
export function checkboxHierarchyFrom(get) { hierarchyNow = get; }

/**
 * org-update-checkbox-count with a prefix argument: every statistics cookie of a heading or list item is set from the
 * checkboxes below it, the direct ones, or with hierarchical false all of those under an item. A cookie before the first heading counts
 * the lists up to it. Items in blocks do not count.
 */
export function updateCheckboxCounts(text, { hierarchical = hierarchyNow(), ignoreData = false, ownData = false, flags = null } = {}) {
  // `flags`: the COOKIE_DATA words of the entry the command works from, which Emacs applies to every cookie it counts: todo stops the count, recursive counts nested boxes (conformance 0.1.210)
  if (flags?.includes('todo')) return text;
  const a = analyze(text);
  const lines = splitLines(text);
  const box = (it) => CHECKBOX.exec(lines[it.line].text);
  const below = (it) => { const out = []; const walk = (x) => { for (const c of x.children) { out.push(c); if (!hierarchical || flags?.includes('recursive')) walk(c); } }; walk(it); return out; }; // recursive counts the nested boxes of an item too (conformance 0.1.212)
  const stats = (list) => { const b = list.map(box).filter(Boolean); return { done: b.filter((x) => x[2] === 'X').length, total: b.length }; };
  const set = (n, done, total) => { if (ANY_COOKIE.test(lines[n].text)) lines[n] = { ...lines[n], text: fillCookies(lines[n].text, done, total) }; ANY_COOKIE.lastIndex = 0; };
  const first = a.heads[0]?.line ?? lines.length;
  const headAbove = (n) => { let r = null; for (const h of a.heads) { if (h.line > n) break; r = h; } return r; };
  for (const it of a.items) {
    if (!COOKIE.test(lines[it.line].text)) continue;
    const h = headAbove(it.line);
    if (!flags && h && cookieWords(lines, h, !ownData).includes('todo')) continue; // COOKIE_DATA todo leaves the cookies below a heading to the TODO count: an inherited one for a recount of the file, only the heading's own for a toggle, C-c C-c and a reset (conformance 0.1.205 to 0.1.207)
    const { done, total } = stats(below(it)); set(it.line, done, total);
  }
  for (const h of a.heads) {
    if (!COOKIE.test(lines[h.line].text) || (!flags && !ignoreData && cookieWords(lines, h, !ownData).includes('todo'))) continue; // COOKIE_DATA todo leaves a heading to the TODO count
    const recursive = !hierarchical || (flags ? flags.includes('recursive') : cookieWords(lines, h, false).includes('recursive')); // COOKIE_DATA recursive counts the boxes of the nested items too (conformance 0.1.209)
    const { done, total } = stats(a.items.filter((x) => (recursive || !x.parent) && x.line > h.line && x.line < h.bodyEnd)); set(h.line, done, total);
  }
  const inItem = new Set(a.items.map((x) => x.line));
  for (let n = 0; n < first; n++) if (!inItem.has(n)) { const { done, total } = stats(a.items.filter((x) => !x.parent && x.line > n && x.line < first)); set(n, done, total); }
  return join(lines);
}

/**
 * org-reset-checkbox-state-subtree: every checkbox of the entry the line is in, child headings included, goes back to [ ], and the cookies
 * ([n/m], [n%]) of the entry and its items are brought up to date (results of run 0.1.190, Emacs 30.1). Boxes in source, example and export
 * blocks, plain text and tables are left alone; boxes in drawers are reset. Throws "Not inside a tree" before the first heading.
 */
export function resetCheckboxes(text, line) {
  const a = analyze(text);
  const head = a.heads.filter((x) => x.line <= line).pop();
  if (!head) throw new Error('Not inside a tree');
  const lines = splitLines(text);
  const next = a.heads.find((x) => x.line > head.line && x.level <= head.level);
  const end = next ? next.line : lines.length;
  const slice = join(lines.slice(head.line, end));
  const sl = splitLines(slice);
  for (const it of analyze(slice).items) if (CHECKBOX.test(sl[it.line].text)) sl[it.line] = { ...sl[it.line], text: sl[it.line].text.replace(CHECKBOX, (all, pre) => `${pre} ]`) };
  // the COOKIE_DATA that counts is that of the last entry of the subtree, where Emacs ends up (conformance 0.1.206 to 0.1.210)
  const lastHead = a.heads.filter((x) => x.line >= head.line && x.line < end).pop();
  const flags = cookieWords(lines, lastHead, false);
  const fixed = splitLines(updateCheckboxCounts(join(sl), { flags }));
  // A cookie in a line of text counts the boxes of the list items directly under its heading
  const fa = analyze(join(fixed));
  const items = new Set(fa.items.map((x) => x.line));
  let block = false;
  fixed.forEach((l, n) => {
    if (/^[ \t]*#\+begin_/i.test(l.text)) block = true;
    else if (/^[ \t]*#\+end_/i.test(l.text)) block = false;
    else if (!block && !items.has(n) && !/^\*+ /.test(l.text) && ANY_COOKIE.test(l.text)) {
      const h = fa.heads.filter((x) => x.line < n && x.bodyEnd > n).pop();
      const own = fa.items.filter((x) => !x.parent && x.line > (h?.line ?? -1) && x.line < (h?.bodyEnd ?? fixed.length));
      const total = own.filter((x) => CHECKBOX.test(fixed[x.line].text)).length;
      fixed[n] = { ...l, text: fillCookies(l.text, 0, total) };
    }
    ANY_COOKIE.lastIndex = 0;
  });
  return join([...lines.slice(0, head.line), ...fixed, ...lines.slice(end)]);
}

let statsNow = () => ({ hierarchical: true, provide: 't', column: DEFAULT_TAGS_COLUMN });
const tagsColumnNow = () => statsNow().column ?? DEFAULT_TAGS_COLUMN;
/** org-hierarchical-todo-statistics and org-provide-todo-statistics, read when a TODO cookie is counted, and the tags column the tags go back to after a cookie changed (conformance 0.1.205). `provide` is 'nil', 't', 'all-headlines' or a list of keywords. */
export function todoStatisticsFrom(get) { statsNow = get; }

/** The words of a heading's COOKIE_DATA property, its own or the nearest above it: todo, checkbox and recursive. */
function cookieWords(lines, h, inherit = true) {
  for (let x = h; x; x = inherit ? x.parent : null) {
    const d = drawerOf(lines, x);
    if (d.begin === null) continue;
    for (let i = d.begin + 1; i < d.end; i++) {
      const m = /^[ \t]*:COOKIE_DATA:[ \t]*(.*?)[ \t]*$/i.exec(lines[i].text);
      if (m) return m[1].toLowerCase().split(/\s+/).filter(Boolean);
    }
  }
  return [];
}

/** The COOKIE_DATA words of the entry `line` is in (its own, not inherited), or none before the first heading. */
export function dataAt(text, line) {
  const h = analyze(text).heads.filter((x) => x.line <= line).pop();
  return h ? cookieWords(splitLines(text), h, false) : [];
}

/** Whether a heading has a child heading with a TODO keyword (any below it when `recursive`). */
const hasKeywordKids = (h, recursive) => h.children.some((c) => c.todo !== null || (recursive && hasKeywordKids(c, true)));

/** What a heading's TODO cookie counts (conformance 0.1.203): its child headings, or every heading below it when `recursive`, that have a keyword (all of them for all-headlines; with a list, those in it and those done). */
function todoCount(h, doneStates, provide, recursive) {
  const kids = [];
  const walk = (x) => { for (const c of x.children) { kids.push(c); if (recursive) walk(c); } };
  walk(h);
  if (provide === 'all-headlines') { // every heading below counts, the done ones only among the counted children (conformance 0.1.212)
    const all = []; const every = (x) => { for (const c of x.children) { all.push(c); every(c); } }; every(h);
    return { done: kids.filter((c) => c.todo !== null && doneStates.includes(c.todo)).length, total: all.length };
  }
  const counted = provide === 'nil' ? [] : kids.filter((c) => c.todo !== null && (!Array.isArray(provide) || provide.includes(c.todo) || doneStates.includes(c.todo)));
  return { done: counted.filter((c) => doneStates.includes(c.todo)).length, total: counted.length };
}

/** A heading line's tags back at the tags column after its cookie changed its length. */
function retag(t, column) {
  const m = /^(\*+ .*?)\s+(:[^\s:]+(?::[^\s:]+)*:)\s*$/.exec(t);
  return m ? withTags(m[1], m[2].slice(1, -1).split(':'), column) : t;
}

/**
 * After a state changed (conformance 0.1.203): the cookie of the heading's parent is counted again, and so is that of every heading above it
 * when org-hierarchical-todo-statistics is nil or its COOKIE_DATA says recursive. org-provide-todo-statistics nil leaves every cookie alone,
 * and COOKIE_DATA checkbox leaves a cookie to the checkboxes.
 */
export function updateAncestors(text, line) {
  const { hierarchical, provide } = statsNow();
  if (provide === 'nil') return text;
  const { h, todo } = headOf(text, line);
  const lines = splitLines(text);
  let first = true;
  for (let p = h.parent; p; p = p.parent, first = false) {
    const words = cookieWords(lines, p);
    const recursive = words.includes('recursive') || !hierarchical;
    if ((!first && !recursive) || cookieWords(lines, p, false).includes('checkbox') || !COOKIE.test(lines[p.line].text)) continue; // only the heading's own COOKIE_DATA checkbox counts (conformance 0.1.210)
    const { done, total } = todoCount(p, todo.done, provide, recursive);
    lines[p.line] = { ...lines[p.line], text: fillCookies(lines[p.line].text, done, total) };
  }
  return join(lines);
}

/**
 * org-update-statistics-cookies with a prefix argument (conformance 0.1.203 and 0.1.204): every cookie is counted again. A heading counts its
 * TODO children when it has any (or its COOKIE_DATA says todo), else its checkboxes (or COOKIE_DATA says checkbox); with none of either it is [0/0].
 * The tags of a heading go back to the tags column.
 */
export function updateStatistics(text, { line = null } = {}) {
  const { hierarchical, provide } = statsNow();
  const at = line === null ? null : analyze(text).heads.filter((x) => x.line <= line).pop();
  const base = updateCheckboxCounts(text, { flags: at ? cookieWords(splitLines(text), at, false) : [] }); // the COOKIE_DATA of the entry the cursor is in governs the whole count (conformance 0.1.210) // the boxes of every heading and item count again, whatever the COOKIE_DATA of the entries (conformance 0.1.210)
  const r = analyze(base);
  if (!r.heads.length) return base;
  const lines = splitLines(base);
  const todo = r.todo ?? headOf(base, r.heads[0].line).todo;
  for (const h of r.heads) {
    if (!COOKIE.test(lines[h.line].text)) continue;
    const words = cookieWords(lines, h);
    const own = cookieWords(lines, h, false);
    if (own.includes('checkbox')) continue;
    const { done, total } = todoCount(h, todo.done, provide, words.includes('recursive') || !hierarchical);
    if (total > 0 || hasKeywordKids(h, words.includes('recursive') || !hierarchical)) lines[h.line] = { ...lines[h.line], text: fillCookies(lines[h.line].text, done, total) }; // a heading with keyword children counts them, however few org-provide-todo-statistics lets through (conformance 0.1.212)
  }
  return join(lines);
}

/**
 * C-c C-c on a statistics cookie of a heading or list item, and org-update-statistics-cookies without an argument (`checkbox` true: from the body of an entry): the cookie is set from the
 * checkboxes below it, or for a heading from its TODO children when COOKIE_DATA says todo or it has no checkboxes (conformance 0.1.203 and
 * 0.1.204); null when the cursor is not on one.
 */
export function updateCookieAt(text, line, col, { checkbox = false, click = false } = {}) {
  const lines = splitLines(text);
  const t = lines[line]?.text ?? '';
  const hit = [...t.matchAll(ANY_COOKIE)].find((m) => col >= m.index && col <= m.index + m[0].length);
  if (!hit || !(/^\*+ /.test(t) || CHECKBOX_OR_ITEM.test(t))) return null;
  if (click && hit[0] === '[%]' && /^\*+ /.test(t)) return null; // C-c C-c does not take an empty percent cookie for a statistics cookie (conformance 0.1.210)
  let cookie; let todoLine = null; let boxLine = null; let todoNone = false;
  const r = /^\*+ /.test(t) ? headOf(text, line) : null;
  const words = r ? cookieWords(lines, r.h) : [];
  const todoData = r ? cookieWords(lines, r.h, false).includes('todo') : false; // only the heading's own COOKIE_DATA todo picks the TODO count here (conformance 0.1.207)
  const boxes = r ? r.items.filter((x) => !x.parent && x.line > r.h.line && x.line < r.h.bodyEnd && CHECKBOX.test(lines[x.line].text)).length : 0;
  if (r && !checkbox && (todoData || (!cookieWords(lines, r.h, false).includes('checkbox') && boxes === 0))) {
    const { provide, hierarchical } = statsNow();
    const { done, total } = todoCount(r.h, r.todo.done, provide, words.includes('recursive') || !hierarchical);
    cookie = fillCookies(hit[0], done, total, provide === 'nil' ? 0 : 100);
    todoNone = total === 0 && !hasKeywordKids(r.h, words.includes('recursive') || !hierarchical);
    todoLine = fillCookies(t, done, total, provide === 'nil' ? 0 : 100, !todoNone); // the tags stay put when there is nothing to count (conformance 0.1.212)
    // a heading with TODO children counts the ancestors below the highest one whose own COOKIE_DATA says recursive again, that one included, recursively (conformance 0.1.210, 0.1.212)
    if (total > 0 || hasKeywordKids(r.h, words.includes('recursive') || !hierarchical)) {
      let top = null;
      for (let p = r.h.parent; p; p = p.parent) if (!hierarchical || cookieWords(lines, p, false).includes('recursive')) top = p;
      for (let p = r.h.parent; p && (top || !hierarchical); p = p.parent) {
        if (!COOKIE.test(lines[p.line].text) || cookieWords(lines, p, false).includes('checkbox')) { if (p === top) break; continue; }
        const c = todoCount(p, r.todo.done, provide, true);
        lines[p.line] = { ...lines[p.line], text: fillCookies(lines[p.line].text, c.done, c.total) };
        if (p === top) break;
      }
    }
  } else {
    // the boxes count again for every cookie of the entry the heading or item is in: its heading and all its list items. On a heading line the count starts
    // at the heading before it (or the start of the file), so that entry's cookies count again too (conformance 0.1.209, 0.1.210)
    const a = analyze(text);
    const h = r ? r.h : a.heads.filter((x) => x.line < line && x.bodyEnd > line).pop();
    const counted = splitLines(updateCheckboxCounts(text, { flags: h ? cookieWords(lines, h, false) : [] }));
    const before = r && !checkbox ? a.heads.filter((x) => x.line < r.h.line).pop() : null;
    const from = r && !checkbox ? (before ? before.line : 0) : h ? h.line : 0;
    const to = h ? h.bodyEnd : (a.heads[0]?.line ?? lines.length);
    for (let n = from; n < to; n++) if (n !== line && counted[n]) lines[n] = counted[n];
    const ca = analyze(join(counted));
    const lineBox = lines.map((l, n) => (n === line ? counted[n] : l));
    const me = r || !click ? null : ca.items.find((x) => x.line === line);
    if (me) settleStates(lineBox, ca.items.filter((x) => x.line > me.line && x.line < me.end && CHECKBOX.test(lineBox[x.line].text)).sort((p, q) => q.line - p.line)); // the boxes of the items below the item follow the boxes below them (conformance 0.1.212)
    for (let n = from; n < to; n++) if (n !== line && lineBox[n]) lines[n] = lineBox[n];
    counted[line] = lineBox[line];
    cookie = r && boxes === 0 && !checkbox ? hit[0] : [...counted[line].text.matchAll(ANY_COOKIE)].find((m) => m.index === hit.index)?.[0] ?? hit[0];
    boxLine = r && boxes === 0 && !checkbox ? t : counted[line].text; // a heading with no boxes counted by its boxes keeps its cookie (conformance 0.1.212)
  }
  const placed = todoLine ?? boxLine ?? (t.slice(0, hit.index) + cookie + t.slice(hit.index + hit[0].length)); // every cookie of the line counts again (conformance 0.1.212)
  lines[line] = { ...lines[line], text: placed === t || todoLine !== null && todoNone ? placed : retag(placed, tagsColumnNow()) }; // a cookie that did not change leaves the tags where they are (conformance 0.1.210)
  return { text: join(lines), line, col: hit.index + cookie.length };
}
/**
 * C-c # (org-update-statistics-cookies) without an argument, with the cursor on `line`: on a heading line that heading's cookies; in a list, the cookies of every
 * item the line is in; before the first heading, those of the whole preamble; in the text of an entry, the heading's cookie counted by its boxes
 * (conformance 0.1.205 to 0.1.209).
 */
export function updateStatisticsAt(text, line) {
  const a = analyze(text);
  const spots = (t, n) => [...(splitLines(t)[n]?.text ?? '').matchAll(/\[\d*\/\d*\]|\[\d*%\]/g)].reverse();
  const fix = (t, n, checkbox) => { for (const m of spots(t, n)) t = updateCookieAt(t, n, m.index + 1, { checkbox })?.text ?? t; return t; };
  const head = a.heads.filter((x) => x.line <= line).pop();
  if (head && head.line === line) return fix(text, line, false);
  const chain = [];
  for (let it = a.items.filter((x) => x.line <= line && line < x.end).pop(); it; it = it.parent) if (spots(text, it.line).length) chain.push(it.line);
  if (!head && !chain.length) for (const it of a.items) if (it.line < (a.heads[0]?.line ?? Infinity) && spots(text, it.line).length) chain.push(it.line);
  if (chain.length) return chain.reduce((t, n) => fix(t, n, true), text);
  return head ? fix(text, head.line, true) : text;
}

const CHECKBOX_OR_ITEM = /^[ \t]*(?:[-+*]|\d+[.)])[ \t]/;
