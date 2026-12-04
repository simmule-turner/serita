// Elements as Org sees them in plain text: paragraphs, keywords, comments, tables, lists, blocks and drawers, each with the blank lines after it.
// M-h marks one (org-mark-element) and M-up / M-down swap it with its neighbour (org-drag-element-backward / -forward).
// A line's kind comes from the parser (core/parse.js), so there is one reading of the text.
import { parseNodes } from './parse.js';

const VERBATIM = new Set(['src', 'example', 'export', 'comment', 'verse']);
const indentOf = (s) => /^[ \t]*/.exec(s)[0].length;

function read(text) {
  const trailing = text.endsWith('\n');
  const rows = text.split('\n');
  if (trailing) rows.pop();
  const nodes = parseNodes(text).nodes.map((n) => n.type);
  const starts = [];
  let at = 0;
  for (const r of rows) { starts.push(at); at += r.length + 1; }
  starts.push(Math.min(at, text.length));
  return { rows, nodes, starts, trailing, text };
}

/** The elements side by side in lines [lo, hi): {kind, from, to, body, name?} with `body` the end of the element's own lines and `to` the end of the blank lines after it. */
function siblings(d, lo, hi) {
  const { rows, nodes } = d;
  const out = [];
  let i = lo;
  while (i < hi) {
    const t = nodes[i];
    let j = i + 1;
    let kind = 'paragraph';
    let name;
    if (t === 'headline') break;
    if (t === 'blank') { while (j < hi && nodes[j] === 'blank') j++; out.push({ kind: 'blank', from: i, body: j, to: j }); i = j; continue; }
    if (t === 'block-begin') { while (j < hi && nodes[j] !== 'block-end') j++; j = Math.min(j + 1, hi); kind = 'block'; name = /#\+begin_(\S+)/i.exec(rows[i])[1].toLowerCase(); }
    else if (t === 'drawer-begin') { while (j < hi && nodes[j] !== 'drawer-end') j++; j = Math.min(j + 1, hi); kind = 'drawer'; }
    else if (t === 'table-row' || t === 'table-rule') { while (j < hi && (nodes[j] === 'table-row' || nodes[j] === 'table-rule')) j++; kind = 'table'; }
    else if (t === 'list-item') {
      const base = indentOf(rows[i]);
      let blanks = 0;
      for (; j < hi; j++) {
        if (nodes[j] === 'blank') { if (++blanks >= 2) break; continue; }
        if (nodes[j] === 'headline' || (indentOf(rows[j]) <= base && nodes[j] !== 'list-item') || (nodes[j] === 'list-item' && indentOf(rows[j]) < base)) break;
        blanks = 0;
      }
      while (j > i + 1 && nodes[j - 1] === 'blank') j--;
      kind = 'list';
    } else if (t === 'comment' || t === 'fixed-width') { while (j < hi && nodes[j] === t) j++; kind = t; }
    else if (t === 'keyword' || t === 'planning' || t === 'drawer-end' || t === 'block-end') kind = t;
    else while (j < hi && nodes[j] === 'text') j++;
    const body = j;
    while (j < hi && nodes[j] === 'blank') j++;
    out.push({ kind, name, from: i, body, to: j });
    i = j;
  }
  return out;
}

/** The lines of the section line `n` is in: from after its heading to the next heading. */
function section(d, n) {
  let lo = 0;
  for (let k = n; k >= 0; k--) if (d.nodes[k] === 'headline') { lo = k + 1; break; }
  let hi = d.rows.length;
  for (let k = n + 1; k < d.rows.length; k++) if (d.nodes[k] === 'headline') { hi = k; break; }
  return { lo, hi };
}

/** The sibling list line `n` is in and the element holding it, going inside special blocks, drawers and list items. Null when the line is inside a list item. */
function context(d, n, lo, hi) {
  const list = siblings(d, lo, hi);
  const k = list.findIndex((e) => n >= e.from && n < e.to);
  if (k < 0) return null;
  const e = list[k];
  if ((e.kind === 'block' && !VERBATIM.has(e.name) && n > e.from && n < e.body - 1) || (e.kind === 'drawer' && n > e.from && n < e.body - 1)) {
    return context(d, n, e.from + 1, e.body - 1) ?? { list, k };
  }
  return { list, k };
}

/** The offsets of the element at `pos`: {begin, end}. A heading is its whole subtree, a line in a list item is the item's paragraph or the item itself. */
export function elementAt(text, pos) {
  const d = read(text);
  let n = 0;
  while (n + 1 < d.rows.length && d.starts[n + 1] <= pos) n++;
  if (d.rows.length === 0) return { begin: 0, end: 0 };
  const lineAt = (x) => d.starts[Math.min(x, d.rows.length)];
  if (d.nodes[n] === 'headline') {
    const level = /^\*+/.exec(d.rows[n])[0].length;
    let e = n + 1;
    while (e < d.rows.length && !(d.nodes[e] === 'headline' && /^\*+/.exec(d.rows[e])[0].length <= level)) e++;
    return { begin: d.starts[n], end: e === d.rows.length ? text.length : d.starts[e] };
  }
  const { lo, hi } = section(d, n);
  const go = (lo2, hi2) => {
    const list = siblings(d, lo2, hi2);
    const e = list.find((x) => n >= x.from && n < x.to);
    if (!e) return { begin: d.starts[n], end: lineAt(n + 1) };
    if ((e.kind === 'block' && !VERBATIM.has(e.name) && n > e.from && n < e.body - 1) || (e.kind === 'drawer' && n > e.from && n < e.body - 1)) return go(e.from + 1, e.body - 1);
    if (e.kind === 'list') return inList(e, pos);
    return { begin: d.starts[e.from], end: lineAt(e.to) };
  };
  const inList = (e, p) => {
    const items = [];
    for (let k = e.from; k < e.body; k++) {
      if (d.nodes[k] !== 'list-item') continue;
      const ind = indentOf(d.rows[k]);
      let end = k + 1;
      while (end < e.body && !(d.nodes[end] === 'list-item' && indentOf(d.rows[end]) <= ind) && !(d.nodes[end] !== 'blank' && indentOf(d.rows[end]) <= ind)) end++;
      items.push({ k, end, ind, bullet: ind + /^[ \t]*(?:[-+*]|\d+[.)])[ \t]*/.exec(d.rows[k])[0].length - ind });
    }
    const mine = items.filter((it) => n >= it.k && n < it.end).pop();
    if (!mine) return { begin: d.starts[e.from], end: lineAt(e.to) };
    const col = p - d.starts[mine.k];
    const first = siblings(d, mine.k + 1, mine.end);
    // the item's own text: its first line after the bullet and the lines that follow up to a blank line or another element
    let pe = mine.k + 1;
    while (pe < mine.end && d.nodes[pe] === 'text') pe++;
    let post = pe;
    while (post < mine.end && d.nodes[post] === 'blank') post++;
    if (n === mine.k && col < mine.bullet) return { begin: d.starts[mine.k], end: lineAt(Math.max(post, mine.end)) };
    if (n < pe) return { begin: d.starts[mine.k] + mine.bullet, end: lineAt(post) };
    const inner = first.find((x) => n >= x.from && n < x.to);
    if (inner && inner.kind === 'list') return inList(inner, p);
    return inner ? { begin: d.starts[inner.from], end: lineAt(inner.to) } : { begin: d.starts[n], end: lineAt(n + 1) };
  };
  return go(lo, hi);
}

/**
 * M-up / M-down on a line that is not in a heading, list item or table: the element at `pos` swaps with its neighbour, the blank lines between them staying where they are.
 * Returns {text, pos} or {error}. Lines inside a list item are not handled.
 */
export function dragElement(text, pos, dir) {
  const d = read(text);
  let n = 0;
  while (n + 1 < d.rows.length && d.starts[n + 1] <= pos) n++;
  const way = dir < 0 ? 'backward' : 'forward';
  const fail = { error: `Cannot drag element ${way}` };
  if (d.rows.length === 0) return fail;
  const { lo, hi } = section(d, n);
  const c = context(d, n, lo, hi);
  if (!c) return fail;
  const { list, k } = c;
  const x = list[k];
  if (x.kind === 'list') return { error: 'Cannot drag a list item here' };
  const y = list[k + dir];
  if (!y || y.kind === 'blank') return fail;
  const [a, b] = dir < 0 ? [y, x] : [x, y];
  const rows = d.rows;
  const body = (e) => rows.slice(e.from, e.body);
  const gap = (e) => rows.slice(e.body, e.to);
  const moved = [...body(b), ...gap(a), ...body(a), ...gap(b)];
  const out = [...rows.slice(0, a.from), ...moved, ...rows.slice(b.to)];
  const newText = out.join('\n') + (d.trailing ? '\n' : '');
  // the caret goes with the element it was in
  const offsetIn = pos - d.starts[x.from];
  const newFrom = a.from + (dir < 0 ? 0 : body(b).length + gap(a).length);
  const startOf = out.slice(0, newFrom).reduce((s, r) => s + r.length + 1, 0);
  return { text: newText, pos: startOf + offsetIn };
}

/** M-S-up / M-S-down outside tables: the line swaps with the one above or below as transpose-lines does, and the caret stays in the same column of the line it was on, which is on the line that moved up (org-drag-line-backward). */
export function dragLine(text, pos, dir, count = 1) {
  if (count < 0) { dir = -dir; count = -count; } // a negative count goes the other way
  const rows = text.split('\n');
  const trailing = text.endsWith('\n');
  const starts = [];
  let at = 0;
  for (const r of rows) { starts.push(at); at += r.length + 1; }
  let n = 0;
  while (n + 1 < rows.length && starts[n + 1] <= pos) n++;
  const col = pos - starts[n];
  let row = n;
  for (let i = 0; i < count; i++) {
    if (dir < 0) {
      // at the first line transpose-lines swaps it with the second and the caret goes back to the first
      const a = row > 0 ? row - 1 : 0;
      if (a + 1 >= rows.length) return { error: 'Beginning of buffer' };
      [rows[a], rows[a + 1]] = [rows[a + 1], rows[a]];
      row = a;
    } else {
      if (row + 1 >= rows.length) return { error: 'End of buffer' };
      [rows[row], rows[row + 1]] = [rows[row + 1], rows[row]];
      row += 1;
    }
  }
  let out = rows.join('\n');
  if (trailing && !out.endsWith('\n')) out += '\n';
  const offset = rows.slice(0, row).reduce((s, r) => s + r.length + 1, 0);
  return { text: out, pos: offset + Math.min(col, rows[row].length) };
}

/**
 * M-up / M-down with an active region: the lines the region touches swap places with the line above or below, and the region becomes exactly those lines
 * (its start at the start of the first line and its end at the end of the last, whichever of point and mark was which). At the ends of the text nothing moves.
 * Returns {text, point, mark}.
 */
export function dragLines(text, point, mark, dir) {
  const trailing = text.endsWith('\n');
  const rows = text.split('\n');
  if (trailing) rows.pop();
  const starts = [];
  let at = 0;
  for (const r of rows) { starts.push(at); at += r.length + 1; }
  const rowOf = (p) => { let n = 0; while (n + 1 < rows.length && starts[n + 1] <= p) n++; return n; };
  let s = rowOf(Math.min(point, mark));
  let e = rowOf(Math.max(point, mark));
  let out = rows;
  if (dir < 0 && s > 0) { const [prev] = out.splice(s - 1, 1); out.splice(e, 0, prev); s -= 1; e -= 1; }
  else if (dir > 0 && e + 1 < rows.length) { const [next] = out.splice(e + 1, 1); out.splice(s, 0, next); s += 1; e += 1; }
  const first = out.slice(0, s).reduce((n, r) => n + r.length + 1, 0);
  const last = out.slice(0, e).reduce((n, r) => n + r.length + 1, 0) + out[e].length;
  const forward = mark <= point;
  return { text: out.join('\n') + (trailing ? '\n' : ''), point: forward ? last : first, mark: forward ? first : last };
}
