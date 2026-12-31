// Plain lists: new items, bullets and numbering, checkboxes, items made from text and headings, and sorting.
// Written from the Org manual and observed Emacs 30.1 results (conformance v0.1.73, li-*); no Emacs source was read.
// Every edit takes the text, the cursor's line (0-based) and column, and returns { text, line, col } or { error }.

import { countingColumns } from './flatindent.js';
import { splitLines } from './parse.js';
import { isOn, levelBelow, maySplit, numberOf, orderedKinds, spacesAfter, withBullets } from './editsettings.js';
import { emacsRegexp } from './regexp.js';
import { analyze } from './outline.js';
import { refreshAbove, settleListStates, settleRange, settleSection } from './outline-edit.js';

const join = (lines) => lines.map((l) => l.text + l.eol).join('');
const indentOf = (s) => s.match(/^[ \t]*/)[0].length;
/** The bullets C-c - cycles through, in order. */
export const BULLETS = ['-', '+', '1.', '1)'];

const ITEM = withBullets((b) => new RegExp(`^([ \\t]*)(${b})([ \\t]*)(\\[@(\\d+)\\][ \\t]*)?(\\[([ X-])\\](?:[ \\t]+|$))?`));
const letterNumber = (c) => (/\d/.test(c) ? Number(c) : c.toLowerCase().charCodeAt(0) - 96);
/** The nth bullet of a kind: 3. for 1. and c) for a) (numbers when the letters run out). */
const bulletAt = (kind, n) => (/[A-Za-z]/.test(kind) && n >= 1 && n <= 26 ? String.fromCharCode((/[a-z]/.test(kind) ? 96 : 64) + n) : String(n)) + kind.slice(-1);

/** The parts of an item line: indent, bullet, counter, checkbox, and the column where the item's text starts. */
export function info(t) {
  const m = ITEM().exec(t);
  if (!m || (m[3] === '' && t.length > m[1].length + m[2].length)) return null;
  const bullet = m[2];
  const ordered = /[\dA-Za-z]/.test(bullet);
  const rest = t.slice(m[0].length);
  return {
    indent: m[1].length, bullet, space: m[3] || ' ', ordered, num: ordered ? letterNumber(bullet.slice(0, -1)) : null, delim: ordered ? bullet.slice(-1) : null,
    counter: m[5] !== undefined ? Number(m[5]) : null, box: m[7] ?? null, boxAt: m[6] !== undefined ? m[1].length + bullet.length + m[3].length + (m[4]?.length ?? 0) : null,
    textStart: m[0].length, bulletEnd: m[1].length + bullet.length + m[3].length, described: /^(?:.*?[ \t])?::(?:[ \t]|$)/.test(rest),
  };
}

const itemAt = (a, line) => a.items.filter((x) => x.line <= line && line < x.end).pop() ?? null;
const root = (it) => { let x = it; while (x.parent) x = x.parent; return x; };

/** The items of the list an item is in, at its level: neighbors with at most one blank line between. */
function chainOf(a, lines, it) {
  const same = a.items.filter((x) => x.parent === it.parent && x.indent === it.indent);
  const ok = (p, q) => { const gap = lines.slice(p.end, q.line); return gap.length <= 1 && gap.every((l) => l.text.trim() === ''); };
  let lo = same.indexOf(it);
  let hi = lo;
  while (lo > 0 && ok(same[lo - 1], same[lo])) lo--;
  while (hi < same.length - 1 && ok(same[hi], same[hi + 1])) hi++;
  return same.slice(lo, hi + 1);
}

const groups = (a, lines, items) => {
  const out = [];
  for (const it of items) {
    const last = out[out.length - 1];
    if (last && last[0].indent === it.indent && chainOf(a, lines, it)[0] === last[0]) last.push(it); else out.push([it]);
  }
  return out;
};

/** The number of an item in an ordered list: one more than the item before it, 1 for the first, or what its [@n] says. */
const numberAfter = (n, counter) => counter ?? (n === null ? 1 : n + 1);

/** The bullet each item of the ordered lists has once its list is repaired, by line: what the Document view shows, whatever numbers the file has. */
export function orderedBullets(nodes, items) {
  const out = new Map();
  const last = new Map(); // the item before, for each level: by the item above it and the indent
  for (const it of items) {
    const m = info(nodes[it.line].line.text);
    if (!last.has(it.parent)) last.set(it.parent, new Map());
    const level = last.get(it.parent);
    const p = level.get(it.indent);
    const goes = p && it.line - p.end <= 1 && (it.line === p.end || nodes[p.end].line.text.trim() === ''); // as in chainOf
    const kind = goes ? p.kind : m.bullet;
    const n = numberAfter(goes ? p.n : null, m.counter);
    if (/[\dA-Za-z]/.test(kind)) out.set(it.line, bulletAt(kind, n));
    level.set(it.indent, { end: it.end, kind, n });
  }
  return out;
}

const shiftLine = (l, d) => (d === 0 || l.text.trim() === '' ? l : { ...l, text: d > 0 ? ' '.repeat(d) + l.text : l.text.slice(Math.min(-d, indentOf(l.text))) });

/**
 * Makes a list tidy: every item of a level takes the bullet of the first one (or `style`), numbers run on from 1 (or from a [@n] counter),
 * and what is under an item moves with its bullet. The sub-lists are put right the same way.
 */
let keepKids = false;
function fix(a, lines, chain, shift, style) {
  const first = info(lines[chain[0].line].text);
  const want = style ?? first.bullet;
  const ordered = /[\dA-Za-z]/.test(want);
  let n = null;
  for (const it of chain) {
    const m = info(lines[it.line].text);
    if (ordered) n = numberAfter(n, m.counter);
    const bullet = ordered ? bulletAt(want, n) : want;
    const spaces = keepKids ? null : spacesAfter(bullet, emacsRegexp);
    const own = keepKids ? 0 : bullet.length - m.bullet.length + (spaces === null ? 0 : spaces - m.space.length);
    const t = lines[it.line].text;
    lines[it.line] = { ...lines[it.line], text: ' '.repeat(Math.max(0, m.indent + shift)) + bullet + (spaces === null ? t.slice(m.indent + m.bullet.length) : ' '.repeat(spaces) + t.slice(m.bulletEnd)) };
    const kids = it.children;
    const owned = new Set();
    for (const c of kids) for (let k = c.line; k < c.end; k++) owned.add(k);
    for (let k = it.line + 1; k < it.end; k++) if (!owned.has(k)) lines[k] = shiftLine(lines[k], shift + own);
    const offset = numberOf('org-list-indent-offset', 0);
    for (const g of groups(a, lines, kids)) fix(a, lines, g, offset && !keepKids ? Math.max(0, m.indent + shift) + bullet.length + (spaces ?? m.space.length) + offset - info(lines[g[0].line].text).indent : shift + own, null);
  }
}

/** Repairs the list the item at `line` is in (all of its levels). Returns the new lines, or null when there is no item. */
function repairLines(text, line, style, settle = true, only = false) {
  const a = analyze(text);
  const lines = splitLines(text);
  const it = itemAt(a, line);
  if (!it) return null;
  const done = (ls) => (settle ? splitLines(settleListStates(join(ls), line)) : ls); // the boxes of the items follow the boxes below them (conformance 0.1.213)
  // a chosen bullet style changes the list the item is in, a sub-list alone when it is in one; the list above it is repaired too (conformance 0.1.213)
  if ((style || only) && it.parent) {
    const chain = groups(a, lines, it.parent.children).find((g) => g.includes(it));
    fix(a, lines, chain, 0, style);
    return only ? lines : repairLines(join(lines), line, undefined, false);
  }
  const top = root(it);
  fix(a, lines, chainOf(a, lines, top), 0, style ?? null);
  return done(lines);
}

/** The bullets of the list the item is in made tidy, with what is under each item left where it is (conformance 0.1.213). */
function repairBullets(text, line) {
  keepKids = true;
  try { const lines = repairLines(text, line, undefined, false); return lines ? join(lines) : text; } finally { keepKids = false; }
}

/** org-list-repair, and what C-c C-c does on an item with no checkbox. */
function repair(text, line, col = 0) {
  const lines = repairLines(text, line);
  if (!lines) return { error: 'Not at a list item' };
  return { text: join(lines), line, col: Math.max(0, col + lines[line].text.length - splitLines(text)[line].text.length) };
}

const track = (col, a, b, n) => (col > b ? col + n - (b - a) : col >= a && b > a ? a : col);

/**
 * M-RET on an item: a new item. Before the text of the item it goes above; elsewhere the line is split at the cursor and what follows
 * goes to the new item. It takes the bullet of this item (numbers run on) and no checkbox, unless `box` (M-S-RET) asks for one.
 * Returns null when the cursor is not in an item.
 */
function insertItem(text, line, col, { box = false, timer = false } = {}) {
  const a = analyze(text);
  const lines = splitLines(text);
  let it = itemAt(a, line);
  if (!it && line > 0 && lines[line]?.text.trim() === '' && itemAt(a, line - 1)) { // on the blank line right after a list the new item goes above that line (conformance 0.1.257 meta-return)
    const last = lines[line - 1].text;
    return insertItem(text, line - 1, last.length, { box });
  }
  if (!it) return null;
  const own = info(lines[it.line].text);
  if (!maySplit('item') && !(line === it.line && col <= own.textStart)) col = lines[line].text.length;
  const bullet = own.ordered ? `${own.num + (line === it.line && col <= own.textStart ? 0 : 1)}${own.delim}` : own.bullet; // the number is settled when the list is repaired
  const head = ' '.repeat(own.indent) + bullet + own.space;
  const mark = box ? '[ ] ' : '';
  const first = info(lines[chainOf(a, lines, it)[0].line].text);
  const terms = first.described && !first.ordered; // the first item says what the list is: in a list of terms every new item has a place for its term (conformance 0.1.268 term)
  const tag = !terms && !timer ? '' : own.ordered && !box && !timer ? ':: ' : ' :: ';
  const colons = own.described && !own.ordered ? own.textStart + /^(?:.*[ \t])?(?=::(?:[ \t]|$))/.exec(lines[it.line].text.slice(own.textStart))[0].length : -1; // up to the :: the cursor is before the text of the item
  let at;
  const gap = lines[it.end]?.text.trim() === '' && chainOf(a, lines, it).some((x) => x.line >= it.end); // a blank line follows the item and more items of its list come after it: the new item is set apart the same way (conformance 0.1.214)
  if (line === it.line && (col <= own.textStart || col <= colons)) {
    at = it.line;
    lines.splice(at, 0, { text: head + mark + tag, eol: '\n' });
    if (gap) lines.splice(at + 1, 0, { text: '', eol: '\n' });
  } else if (line !== it.line && lines[line].text.trim() !== '' && col <= indentOf(lines[line].text) && maySplit('item')) { // before a later line of the item: that line and what follows go under a new, empty item (conformance 0.1.259)
    at = line;
    while (at - 1 > it.line && lines[at - 1].text.trim() === '') { lines.splice(at - 1, 1); at--; }
    lines.splice(at, 0, { text: head + mark + tag, eol: '\n' });
  } else if (lines[line].text.trim() === '') { // on a blank line of an item the new one takes its place, with the blank line after it (conformance 0.1.258 meta-return)
    at = line;
    lines.splice(at, 0, { text: head + mark + tag, eol: '\n' });
  } else {
    const t = lines[line].text;
    const before = t.slice(0, col).replace(/[ \t]+$/, '');
    const after = t.slice(col).replace(/^[ \t]+/, '');
    const eol = lines[line].eol;
    lines[line] = { text: before, eol: '\n' };
    at = line + 1;
    if (after === '' && line === it.line && gap) { lines.splice(at, 0, { text: '', eol: '\n' }); at += 1; } // an item with sub-items that a blank line follows: the new item comes after a blank line (conformance 0.1.213)
    lines.splice(at, 0, { text: head + mark + tag + after, eol });
  }
  const out = splitLines(settleListStates(join(repairLines(join(lines), at)), it.line)); // also when the new item is inside a block of the old one (conformance 0.1.262 t01921)
  if (box) { const c = splitLines(settleSection(join(out), at)); out.splice(0, out.length, ...c); } // a new box counts the cookies of the section again (conformance 0.1.213)
  const t = out[at].text;
  const m = info(t);
  return { text: join(out), line: at, col: !tag ? m.textStart : m.boxAt === null ? m.indent + m.bullet.length + own.space.length : m.boxAt + 4 };
}

/** The bullet kinds a list can cycle through: an indented list may also use *, a list at the left margin may not. */
const kindsFor = (indent) => (indent > 0 ? ['-', '+', '*', ...orderedKinds()] : ['-', '+', ...orderedKinds()]);

/** The bullet after `bullet` when cycling forward (or back) through the kinds of a list at `indent`. */
export const nextBullet = (bullet, back = false, indent = 0) => {
  const kinds = kindsFor(indent);
  const kind = /[\dA-Za-z]/.test(bullet) ? `${/\d/.test(bullet) ? '1' : /[a-z]/.test(bullet) ? 'a' : 'A'}${bullet.slice(-1)}` : bullet;
  const i = Math.max(0, kinds.indexOf(kind));
  return kinds[(i + (back ? kinds.length - 1 : 1)) % kinds.length];
};

/** The start of a heading (its stars and TODO keyword) and what it becomes in a list: a bullet, with a box when there is a keyword. The tags, dates and properties stay, which Emacs drops. */
function headingLead(t, todo) {
  const stars = /^\*+ +/.exec(t)[0];
  const word = /^(\S+)(?: +|$)/.exec(t.slice(stars.length));
  if (word && todo.done.includes(word[1])) return [stars + word[0], '- [X] '];
  if (word && todo.open.includes(word[1])) return [stars + word[0], '- [ ] '];
  return [stars, '- '];
}

/** Makes the text lines in a region (0-based, `from` up to `to`) items; blank lines stay. */
function makeItems(text, from, to, todo) {
  const lines = splitLines(text);
  for (let n = from; n < to && n < lines.length; n++) {
    const t = lines[n].text;
    if (t.trim() === '' || info(t) || /^\*+ /.test(t)) { if (/^(\*+) /.test(t)) { const [was, is] = headingLead(t, todo); lines[n] = { ...lines[n], text: is + t.slice(was.length) }; } continue; }
    const k = indentOf(t);
    lines[n] = { ...lines[n], text: t.slice(0, k) + '- ' + t.slice(k) };
  }
  return lines;
}

/**
 * C-c - outside a table: on an item it changes the bullet of the whole list to the next kind (`which` a number picks the kind (counting round, so -1 is the last), 'previous' goes back);
 * on a line of text or a heading it makes an item; on a region it makes every line an item. A blank line is left alone.
 * @param {{ region?: [number, number], which?: number | 'previous' }} opts
 */
function ctrlCMinus(text, line, col, { region = null, which, given = false, one = false, todo = { open: ['TODO'], done: ['DONE'] } } = {}) {
  if (region) return toggleRegion(text, line, col, region, { todo, one });
  const a = analyze(text);
  const it = itemAt(a, line);
  if (it && it.line !== line) return { error: 'Not at an item', text, line, col };
  if (it) {
    const own = info(splitLines(text)[it.line].text);
    const first = info(splitLines(text)[chainOf(a, splitLines(text), it)[0].line].text); // the kind of the list is that of its first item (conformance 0.1.213)
    const kinds = kindsFor(own.indent);
    const style = typeof which === 'number' ? kinds[((which % kinds.length) + kinds.length) % kinds.length] : nextBullet(first.bullet, which === 'previous', own.indent);
    const lines = repairLines(text, it.line, style, false);
    const old = splitLines(text)[line].text;
    const mine = info(old);
    const cur = info(lines[line].text);
    // the cursor in a changed bullet goes to its start; after it, it moves with the text
    return { text: join(lines), line, col: line === it.line ? track(col, mine.indent, mine.indent + mine.bullet.length, cur.bullet.length) : col + lines[line].text.length - old.length };
  }
  const t = splitLines(text)[line]?.text ?? '';
  if (t.trim() === '') { // a blank line becomes an empty item only with a number (conformance 0.1.257 minus)
    if (!given) return { text, line, col };
    const lines = splitLines(text);
    if (!lines.length || line >= lines.length) lines.push({ text: `${t}- `, eol: '' }); else lines[line] = { ...lines[line], text: `${t}- ` };
    return { text: join(lines), line, col: 0 };
  }
  const lines = makeItems(text, line, line + 1, todo);
  const k = indentOf(t);
  if (/^\*+ /.test(t)) { const [was, is] = [headingLead(t, todo)[0].length, headingLead(t, todo)[1].length]; return { text: join(lines), line, col: col < was ? 0 : col + is - was }; }
  return { text: join(lines), line, col: track(col, k, k, 2) };
}

/** The rows of a region that hold text, from the first one with something of it in the region. */
function regionRows(lines, region) {
  const rows = [];
  for (let n = region[0] + (region.past ? 1 : 0); n < region[1] && n < lines.length; n++) if (lines[n].text.trim() !== '') rows.push(n);
  return rows;
}

/**
 * C-c - on a region (conformance 0.1.262 t00736 to t00745): where it begins with an item, its items become text; where it begins with text, each line but a
 * heading becomes an item, or with C-u the first one does and the others go under it. Where it begins with a heading, headings and text become items.
 */
function toggleRegion(text, line, col, region, { todo, one = false }) {
  const lines = splitLines(text);
  const rows = regionRows(lines, region);
  if (!rows.length) return { text, line, col };
  const old = lines[line]?.text ?? '';
  const head = (n) => /^\*+ /.test(lines[n].text);
  if (head(rows[0])) return { text: join(makeItems(text, rows[0], region[1], todo)), line, col };
  if (info(lines[rows[0]].text)) for (const n of rows) { const m = info(lines[n].text); if (m && !head(n)) lines[n] = { ...lines[n], text: ' '.repeat(m.indent) + lines[n].text.slice(m.bulletEnd) }; }
  else rows.forEach((n, i) => { if (head(n)) return; const t = lines[n].text; const k = one && i > 0 ? 0 : indentOf(t); if (one || !info(t)) lines[n] = { ...lines[n], text: t.slice(0, k) + (one && i > 0 ? '  ' : '- ') + t.slice(k) }; });
  return { text: join(lines), line, col: moved(old, lines[line]?.text ?? '', col) };
}
/** Where a column of a line is after the start of the line changed. */
const moved = (old, now, col) => (old === now || col < indentOf(old) ? col : Math.max(0, col + now.length - old.length));

/**
 * Where the cursor is after the bullet, the box or the indentation of its item changed: behind a new bullet when it was before the text, on the start of a box
 * it was in, and otherwise on its character (conformance 0.1.268 term C-c C-c, term M-<right>).
 */
export function itemColumn(was, is, col) {
  const a = info(was); const b = info(is);
  if (!a || !b) return Math.max(0, col + is.length - was.length);
  if (a.bullet !== b.bullet && a.ordered !== b.ordered && col < a.bulletEnd) return b.bulletEnd;
  if (col === 0) return 0;
  if (a.box !== b.box && a.boxAt !== null && b.boxAt !== null && col > a.boxAt && col < a.boxAt + 3) return b.boxAt;
  return Math.max(0, col + is.length - was.length);
}

/** org-toggle-item: an item becomes a line of text, a line of text becomes an item; a region does the same for each line. */
function toggleItem(text, line, col, { region = null } = {}) {
  if (region) return toggleRegion(text, line, col, region, { todo: { open: [], done: [] } });
  const lines = splitLines(text);
  const t = lines[line]?.text ?? '';
  // a heading becomes an item with the stars replaced by a bullet (Emacs 30.1, conformance 0.1.224)
  if (/^\*+ /.test(t)) { lines[line] = { ...lines[line], text: `- ${t.replace(/^\*+ +/, '')}` }; return { text: join(lines), line, col: Math.max(0, col - (/^\*+ +/.exec(t)[0].length - 2)) }; }
  const m = info(t);
  if (m) {
    lines[line] = { ...lines[line], text: ' '.repeat(m.indent) + t.slice(m.bulletEnd) };
    return { text: join(lines), line, col: track(col, m.indent, m.bulletEnd, 0) };
  }
  if (t.trim() === '') return { text, line, col };
  return ctrlCMinus(text, line, col);
}

/**
 * C-c * on a region (conformance 0.1.262 t00739 to t00749): the kind of its first line decides. Headings lose their stars; items become headings, or lines of
 * text do, and lines of another kind stay. With C-u the headings are on the level of the one above, and of lines of text only the first is changed.
 */
function headingRegion(text, line, col, region, same) {
  const kind = (t) => (/^\*+ /.test(t) ? 'heading' : info(t) ? 'item' : 'text');
  const rows = regionRows(splitLines(text), region);
  if (!rows.length) return { text, line, col };
  const first = kind(splitLines(text)[rows[0]].text);
  let t = text; let at = { line, col };
  const items = first === 'item' ? analyze(text).items : [];
  const depth = (n) => { let d = 0; for (let x = items.find((i) => i.line === n)?.parent; x && rows.includes(x.line); x = x.parent) d++; return d; };
  for (const n of (same && first === 'text' ? rows.slice(0, 1) : [...rows]).reverse()) { // from the end, so a new heading does not lower the ones after it
    if (kind(splitLines(t)[n].text) !== first) continue;
    const r = toggleHeading(t, n, n === line ? at.col : 0, { same, whole: true, deeper: depth(n) });
    const more = splitLines(r.text).length - splitLines(t).length;
    t = r.text;
    if (n === line) at = { line, col: r.col }; else if (n < at.line) at.line += more;
  }
  if (first === 'item') return { text: t, line: rows[0], col: 0 };
  return { text: t, line: at.line, col: at.col };
}

/** org-toggle-heading: an item or a line of text becomes a heading one level below the heading above; a heading becomes text. */
function toggleHeading(text, line, col, { region = null, same = false, whole = false, deeper = 0 } = {}) {
  const a = analyze(text);
  const lines = splitLines(text);
  if (region) return headingRegion(text, line, col, region, same);
  const t = lines[line]?.text ?? '';
  const stars = /^(\*+) /.exec(t);
  if (stars) { lines[line] = { ...lines[line], text: t.slice(stars[0].length) }; return { text: join(lines), line, col: Math.max(0, col - stars[0].length) }; }
  if (t.trim() === '' || /^[ \t]*#(?:[ \t]|$)/.test(t)) return { text, line, col }; // a comment stays one
  const above = [...a.heads].reverse().find((h) => h.line < line);
  const mark = '*'.repeat(same ? above?.level ?? 0 : levelBelow(above?.level ?? 0)) + ' ';
  const m = info(t);
  if (m) { // a checkbox becomes the TODO state, and a counter goes; C-u changes nothing about an item (conformance 0.1.262 t01090)
    const mark = '*'.repeat(levelBelow(above?.level ?? 0) + deeper) + ' '; // an item under another one of the region is a level deeper (conformance 0.1.268 x02065)
    if (whole) { const it = a.items.find((x) => x.line === line); const own = lines.slice(line + 1, it?.bodyEnd ?? line + 1).filter((l) => l.text.trim() !== ''); const cut = Math.min(...own.map((l) => indentOf(l.text))); for (const l of own) l.text = l.text.slice(cut); }
    const box = m.box === null ? '' : `${m.box === 'X' ? a.todo.done[0] : a.todo.open[0]} `;
    const plain = t.slice(m.textStart ?? m.bulletEnd).replace(/^\[@[^\]]*\][ \t]*/, '');
    const term = m.ordered && !whole ? null : /^(.*)[ \t]+::(?:[ \t]+|$)/.exec(plain);
    const below = whole && term && plain.length === term[0].length && lines[line + 1] !== undefined && lines[line + 1].text.trim() !== '' && !info(lines[line + 1].text) && line + 1 < (a.items.find((x) => x.line === line)?.bodyEnd ?? 0) ? lines.splice(line + 1, 1)[0].text.trim() : ''; // in a region the text below a bare term comes up (conformance 0.1.268 x02065)
    const rest = term ? ` ${term[1]} ${plain.slice(term[0].length)}${below}` : plain; // the :: of a term goes and a space comes before it (conformance 0.1.258 n04966)
    const last = /^[ \t]*(?::END:|#\+end_\S+)[ \t]*$/i.test(lines[line + 1]?.text ?? '');
    lines.splice(line, 1, { ...lines[line], text: mark + box + rest }, ...(last ? [{ text: '', eol: '\n' }] : []));
    return { text: join(lines), line, col: 0 };
  }
  lines[line] = { ...lines[line], text: mark + t.slice(indentOf(t)) };
  return { text: join(lines), line, col: col <= indentOf(t) ? 0 : col + mark.length - indentOf(t) };
}

/**
 * org-toggle-checkbox with a prefix argument. C-u adds an empty checkbox to an item that has none and removes the one it has;
 * C-u C-u sets it to the intermediate [-]. Applies to the item at the cursor, or to every item in a region.
 * @param {{ list: 4 | 16, region?: [number, number], dashMissing?: boolean }} opts (dashMissing: C-u C-u also gives an item with no box a [-])
 */
function boxCommand(text, line, col, { list, region = null, dashMissing = false }) {
  const lines = splitLines(text);
  const rows = [];
  if (region) { for (let n = region[0]; n < region[1] && n < lines.length; n++) if (info(lines[n].text)) rows.push(n); }
  else { const it = itemAt(analyze(text), line); if (it) rows.push(it.line); }
  if (!rows.length) return { error: 'Not at an item or heading, and no active region' };
  let at = col;
  for (const n of rows) {
    const t = lines[n].text;
    const m = info(t);
    let next;
    let span;
    if (list === 16) {
      if (m.box === null) { // C-u C-u leaves an item with no box alone in org-toggle-checkbox and gives it [-] in C-c C-c (conformance 0.1.214, 0.1.227)
        if (!dashMissing) continue;
        const p = m.bulletEnd + (m.counter !== null ? t.slice(m.bulletEnd).search(/\]/) + 2 : 0);
        next = t.slice(0, p) + '[-] ' + t.slice(p); span = [p, p, 4];
      } else { next = t.slice(0, m.boxAt) + '[-]' + t.slice(m.boxAt + 3); span = [m.boxAt, m.boxAt + 3, 3]; }
    } else if (m.box !== null) {
      next = t.slice(0, m.boxAt) + t.slice(m.textStart); span = [m.boxAt - 1, m.textStart - 1, 0];
    } else {
      const p = m.bulletEnd + (m.counter !== null ? t.slice(m.bulletEnd).search(/\]/) + 2 : 0);
      next = t.slice(0, p) + '[ ] ' + t.slice(p); span = [p, p, 4];
    }
    lines[n] = { ...lines[n], text: next };
    if (n === line) at = track(col, span[0], span[1], span[2]);
  }
  return { text: settleSection(join(lines), line), line, col: at };
}

/**
 * org-toggle-checkbox over several items: on a heading, the items of its entry (up to the next heading); with a region, the items in it
 * (Emacs 30.1, conformance 0.1.226). Without a prefix every box takes one state, set by the first item that has a box: a box that is not
 * checked checks them all, a checked one clears them all. C-u removes every box when the first item has one, and otherwise gives every
 * item an unchecked box; C-u C-u makes the boxes [-].
 * @param {{ list?: 4 | 16 | null, region?: [number, number] | null }} opts
 */
function boxesOver(text, line, col, { list = null, region = null }) {
  const lines = splitLines(text);
  let from; let to;
  if (region) [from, to] = [region[0] + (region.midline && region[0] + 1 < region[1] ? 1 : 0), region[1]]; // an item counts when it begins in the region (conformance 0.1.257 box)
  else if (/^\*+[ \t]/.test(lines[line]?.text ?? '')) {
    from = line + 1; to = from;
    while (to < lines.length && !/^\*+[ \t]/.test(lines[to].text)) to++;
  } else return null;
  // the items of a log drawer at the start of the entry do not count (conformance 0.1.259)
  if (!region) {
    if (/^[ \t]*(?:CLOSED|DEADLINE|SCHEDULED):/.test(lines[from]?.text ?? '')) from++;
    while (/^[ \t]*:[-\w]+:[ \t]*$/.test(lines[from]?.text ?? '')) { let e = from + 1; while (e < to && !/^[ \t]*:END:[ \t]*$/i.test(lines[e].text)) e++; if (e >= to) break; from = e + 1; }
  }
  const rows = [];
  for (let n = from; n < to && n < lines.length; n++) if (!/^\*+[ \t]/.test(lines[n].text) && info(lines[n].text)) rows.push(n);
  if (!rows.length) return { error: region ? 'Not at an item or heading, and no active region' : 'No item in subtree' };
  const first = info(lines[rows[0]].text);
  const firstBoxed = region ? first : rows.map((n) => info(lines[n].text)).find((m) => m.box !== null) ?? null; // in a region the first item decides, box or not (conformance 0.1.262 t00750, t00751)
  const set = (t, m, state) => `${t.slice(0, m.boxAt + 1)}${state}${t.slice(m.boxAt + 2)}`;
  for (const n of rows) {
    const t = lines[n].text;
    const m = info(t);
    let next = t;
    if (list === 16) { if (m.box !== null) next = set(t, m, '-'); }
    else if (list === 4) {
      if (first.box !== null) { if (m.box !== null) next = t.slice(0, m.boxAt) + t.slice(m.textStart); }
      else if (m.box !== null) next = set(t, m, ' ');
      else { const p = m.bulletEnd + (m.counter !== null ? t.slice(m.bulletEnd).search(/\]/) + 2 : 0); next = t.slice(0, p) + '[ ] ' + t.slice(p); }
    } else if (m.box !== null) next = set(t, m, firstBoxed?.box === 'X' ? ' ' : 'X');
    lines[n] = { ...lines[n], text: next };
  }
  let out = settleSection(join(lines), rows[0]);
  if (!region) { // on a heading the cookies of the entry before it count again too (conformance 0.1.225)
    const before = splitLines(out).slice(0, line).map((l, n) => [l.text, n]).filter(([t]) => /^\*+[ \t]/.test(t)).pop();
    if (before) out = settleSection(out, before[1]);
  }
  return { text: out, line, col };
}

const RADIO = /^[ \t]*#\+attr_org:.*?:radio[ \t]+(?!nil\b)\S/i;
/**
 * The items of the lists that `#+ATTR_ORG: :radio t` makes radio lists, where at most one checkbox is checked (the Org manual, Checkboxes):
 * { items: Set of lines, marks: the lines that say so }. The items are those of the list itself, not the ones under them.
 */
export function radioItems(nodes, items) {
  const out = { items: new Set(), marks: [] };
  if (!nodes.some((n) => n.type === 'keyword' && RADIO.test(n.line.text))) return out;
  const on = new Map(items.map((x) => [x.line, x]));
  nodes.forEach((n, line) => {
    if (n.type !== 'keyword' || !RADIO.test(n.line.text)) return;
    let l = line + 1;
    while (nodes[l]?.type === 'keyword') l++;
    const first = on.get(l);
    if (!first) return;
    out.marks.push(line);
    for (let it = first; it && it.indent === first.indent;) { out.items.add(it.line); let e = it.end; while (nodes[e]?.type === 'blank' && e < it.end + 2) e++; it = e - it.end < 2 ? on.get(e) : undefined; }
  });
  return out;
}
/** Whether the item on a line is one of a radio list. */
export function inRadioList(text, line) {
  if (!/#\+attr_org:/i.test(text)) return false;
  const a = analyze(text);
  return radioItems(a.nodes, a.items).items.has(line);
}

/**
 * org-toggle-radio-button (C-c C-x C-r): the item gets a checkbox and is the only checked one of its list, which gets a checkbox on every
 * item; on the checked item it clears them all. C-u only adds the missing checkboxes; C-u C-u removes the checkbox of this item.
 * @param {{ list?: 4|16|null }} opts the prefix argument
 */
function toggleRadio(text, line, col, { list = null } = {}) {
  const lines = splitLines(text);
  const a = analyze(text);
  const it = itemAt(a, line);
  if (!it) return { error: 'Cannot toggle checkbox outside of a list' };
  if (list === 16) return boxCommand(text, line, col, { list: 4 });
  const chain = chainOf(a, lines, it);
  const was = info(lines[it.line].text).box;
  let at = col;
  for (const item of chain) {
    let t = lines[item.line].text;
    let m = info(t);
    if (m.box === null) {
      const p = m.bulletEnd + (m.counter !== null ? t.slice(m.bulletEnd).search(/\]/) + 2 : 0);
      t = `${t.slice(0, p)}[ ] ${t.slice(p)}`;
      if (item === it && line === it.line) at = track(at, p, p, 4);
      m = info(t);
    }
    const state = list === 4 ? m.box : item === it && was !== 'X' ? 'X' : ' ';
    lines[item.line] = { ...lines[item.line], text: `${t.slice(0, m.boxAt + 1)}${state ?? ' '}${t.slice(m.boxAt + 2)}` };
  }
  const next = join(lines);
  const a2 = analyze(next);
  const lines2 = splitLines(next);
  const it2 = a2.items.find((x) => x.line === it.line);
  if (it2) refreshAbove(a2, lines2, it2, it.line);
  return { text: settleSection(join(lines2), line), line, col: at };
}

const TIME = /[<[](\d{4})-(\d\d)-(\d\d)(?:\s+\S+)?(?:\s+(\d\d?):(\d\d))?[^>\]]*[>\]]/;

/**
 * org-sort-list: sorts the items of the list at the cursor (their sub-items go with them). `key` is a alphabetical (ignoring case),
 * n numeric (the first number), t by the first time stamp, x by checkbox state; a capital letter reverses. Equal items keep their order.
 * @param {string} key one of a n t x A N T X
 */
function sortList(text, line, key) {
  const a = analyze(text);
  const lines = splitLines(text);
  const it = itemAt(a, line);
  if (!it) return { error: 'Not at a list item' };
  const chain = chainOf(a, lines, it);
  const k = key.toLowerCase();
  if (!['a', 'n', 't', 'x'].includes(k)) return { error: `Invalid sorting type: ${key}` };
  const rows = chain.map((c) => {
    const m = info(lines[c.line].text);
    const body = lines[c.line].text.slice(m.textStart);
    let value;
    if (k === 'a') value = body.toLowerCase();
    else if (k === 'n') { const n = /^\s*([-+]?\d+(?:\.\d+)?)/.exec(body); value = n ? Number(n[1]) : 0; }
    else if (k === 't') { const s = TIME.exec(body); value = s ? `${s[1]}${s[2]}${s[3]}${(s[4] ?? '00').padStart(2, '0')}${s[5] ?? '00'}` : ''; }
    else value = m.box ?? '';
    return { c, value, block: lines.slice(c.line, c.end) };
  });
  const cmp = (x, y) => (x.value < y.value ? -1 : x.value > y.value ? 1 : 0);
  rows.sort((x, y) => (key === k ? cmp(x, y) : cmp(y, x)));
  const from = chain[0].line;
  const to = chain[chain.length - 1].end;
  const gaps = chain.slice(1).map((c, i) => lines.slice(chain[i].end, c.line)); // the blank lines between items stay where they were (conformance 0.1.213)
  const next = [...lines.slice(0, from), ...rows.flatMap((r, i) => (i < gaps.length ? [...r.block, ...gaps[i]] : r.block)), ...lines.slice(to)];
  const out = repairLines(join(next), from, undefined, false, true) ?? next;
  const sorted = settleRange(Array.isArray(out) ? join(out) : out, from, to); // the boxes of the sorted items follow the boxes below them (conformance 0.1.213)
  // the cursor goes to the start of the list, after the bullet when that was written anew
  const was = info(splitLines(join(next))[from].text); const is = info(splitLines(sorted)[from].text);
  return { text: sorted, line: from, col: was && is && was.bullet !== is.bullet ? is.bulletEnd : 0, messages: ['Sorting items...', 'Sorting items...done'] };
}

/**
 * RET in the text of an item's first line (Emacs 30.1, li2-ret-*): the line breaks at the cursor, the left part loses its trailing space and
 * the new line is indented to where the item's text starts (not past a checkbox). Returns null elsewhere, where RET stays a plain newline.
 */
function returnInItem(text, line, col) {
  const lines = splitLines(text);
  const it = itemAt(analyze(text), line);
  if (!it || it.line !== line) return null;
  const own = info(lines[line].text);
  if (col < own.textStart) return null;
  const t = lines[line].text;
  const pad = ' '.repeat(own.indent + own.bullet.length + own.space.length);
  lines[line] = { text: t.slice(0, col).replace(/[ \t]+$/, ''), eol: '\n' };
  lines.splice(line + 1, 0, { text: pad + t.slice(col), eol: lines[line].eol === '' ? '' : '\n' });
  const eol = splitLines(text)[line].eol;
  lines[line + 1] = { ...lines[line + 1], eol };
  return { text: join(lines), line: line + 1, col: pad.length };
}

/** S-up and S-down on an item line: the item before or after it in its list, with an error when there is none; null on any other line. */
export function itemStep(text, line, dir) {
  const a = analyze(text);
  const it = a.items.find((x) => x.line === line);
  if (!it) return null;
  const chain = chainOf(a, splitLines(text), it);
  const to = chain[chain.indexOf(it) + dir] ?? (isOn('org-list-use-circular-motion') ? chain.at(dir < 0 ? -1 : 0) : undefined);
  return to ? { line: to.line } : { line, error: dir < 0 ? 'On first item' : 'On last item' };
}

/** Whether the line is the first line of an item (S-LEFT and S-RIGHT anywhere on it change the bullet, as C-c - does). */
export function onItemLine(text, line) {
  const it = itemAt(analyze(text), line);
  return !!it && it.line === line;
}

// Outside this module each of them takes a text whose indentation may hold tabs.
const repairBulletsWide = countingColumns(repairBullets);
const repairWide = countingColumns(repair, { cols: true });
const insertItemWide = countingColumns(insertItem, { cols: true });
const ctrlCMinusWide = countingColumns(ctrlCMinus, { cols: true });
const toggleItemWide = countingColumns(toggleItem, { cols: true });
const toggleHeadingWide = countingColumns(toggleHeading, { cols: true });
const boxCommandWide = countingColumns(boxCommand, { cols: true });
const boxesOverWide = countingColumns(boxesOver, { cols: true });
const toggleRadioWide = countingColumns(toggleRadio, { cols: true });
const sortListWide = countingColumns(sortList);
const returnInItemWide = countingColumns(returnInItem, { cols: true });
export { repairBulletsWide as repairBullets, repairWide as repair, insertItemWide as insertItem, ctrlCMinusWide as ctrlCMinus, toggleItemWide as toggleItem, toggleHeadingWide as toggleHeading, boxCommandWide as boxCommand, boxesOverWide as boxesOver, toggleRadioWide as toggleRadio, sortListWide as sortList, returnInItemWide as returnInItem };
