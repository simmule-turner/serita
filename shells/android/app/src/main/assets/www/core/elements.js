// Elements as Org sees them in plain text: paragraphs, keywords, comments, tables, lists, blocks and drawers, each with the blank lines after it.
// M-h marks one (org-mark-element) and M-up / M-down swap it with its neighbour (org-drag-element-backward / -forward).
// A line's kind comes from the parser (core/parse.js), so there is one reading of the text.
import { parseNodes } from './parse.js';

const VERBATIM = new Set(['src', 'example', 'export', 'comment', 'verse']);
const indentOf = (s) => /^[ \t]*/.exec(s)[0].length;

/** The parser calls every line in a block `block-line`; the lines of a quote, center or special block are elements of their own, so they are read again as a document of their own. */
function retype(nodes, rows, lo, hi) {
  for (let i = lo; i < hi; i++) {
    if (nodes[i] !== 'block-begin') continue;
    const name = /#\+begin_(\S+)/i.exec(rows[i])?.[1].toLowerCase();
    let j = i + 1;
    while (j < hi && nodes[j] !== 'block-end') j++;
    if (name && !VERBATIM.has(name) && j > i + 1) {
      const sub = parseNodes(`${rows.slice(i + 1, j).join('\n')}\n`).nodes.map((n) => n.type);
      for (let k = 0; k < j - i - 1; k++) nodes[i + 1 + k] = sub[k] === 'headline' ? 'text' : sub[k];
      retype(nodes, rows, i + 1, j);
    }
    i = j;
  }
}

function read(text) {
  const trailing = text.endsWith('\n');
  const rows = text.split('\n');
  if (trailing) rows.pop();
  const nodes = parseNodes(text).nodes.map((n) => n.type);
  retype(nodes, rows, 0, rows.length);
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
    else if (/^\[fn:[^\]\s]+\]/.test(rows[i])) {
      // a footnote definition runs to the next definition, a heading, or two blank lines
      let blanks = 0;
      for (; j < hi; j++) {
        if (nodes[j] === 'blank') { if (++blanks >= 2) break; continue; }
        if (nodes[j] === 'headline' || /^\[fn:[^\]\s]+\]/.test(rows[j])) break;
        blanks = 0;
      }
      while (j > i + 1 && nodes[j - 1] === 'blank') j--;
      kind = 'fndef';
    } else while (j < hi && nodes[j] === 'text') j++;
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
 * Returns {text, pos} or {error}.
 */
export function dragElement(text, pos, dir) {
  const d = read(text);
  let n = 0;
  while (n + 1 < d.rows.length && d.starts[n + 1] <= pos) n++;
  const way = dir < 0 ? 'backward' : 'forward';
  const fail = { error: `Cannot drag element ${way}` };
  if (d.rows.length === 0) return fail;
  // inside a source block M-up and M-down are Babel's session commands; there are no sessions here, so they say what Emacs says when a block has none
  for (let i = n; i >= 0; i--) {
    if (i < n && d.nodes[i] === 'block-end') break;
    const m = d.nodes[i] === 'block-begin' ? /#\+begin_src[ \t]*(\S*)/i.exec(d.rows[i]) : null;
    if (m) {
      let e = i + 1;
      while (e < d.rows.length && d.nodes[e] !== 'block-end') e++;
      if (n <= e) return { error: dir < 0 ? `No org-babel-load-session function for ${m[1]}!` : 'This block is not using a session!' };
      break;
    }
  }
  const { lo, hi } = section(d, n);
  const c = context(d, n, lo, hi);
  if (!c) return fail;
  const { list, k } = c;
  const x = list[k];
  if (x.kind === 'list') return dragInItem(d, n, pos, dir, x);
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

/**
 * M-up / M-down on a line inside a list item, below its bullet line: the item's elements are its first paragraph (which starts on the bullet line) and the elements under it.
 * The element swaps with its neighbor, the blank lines between them staying where they are. A paragraph that moves into or out of the first place gives up its indentation
 * or takes that of the one it swaps with; elsewhere the texts move as they are. The last element of an item that no blank line follows swaps with the element after the item, which can be the next item.
 * The caret moves by the distance of the beginnings going up and of the ends going down, as Emacs does. A swap that would put anything but a paragraph on the bullet line is an error that leaves the caret at the start of the item's text.
 */
function dragInItem(d, n, pos, dir, listEl) {
  const { rows, nodes, starts } = d;
  const itemEnd = (k, hi) => {
    const ind = indentOf(rows[k]);
    let end = k + 1;
    while (end < hi && !(nodes[end] === 'list-item' && indentOf(rows[end]) <= ind) && !(nodes[end] !== 'blank' && indentOf(rows[end]) <= ind)) end++;
    return end;
  };
  let mine = null;
  for (let k = listEl.from; k < listEl.body; k++) {
    if (nodes[k] !== 'list-item') continue;
    const end = itemEnd(k, listEl.body);
    if (n >= k && n < end) mine = { k, end };
  }
  if (!mine || n === mine.k) return { error: 'Cannot drag a list item here' };
  const bulletLen = /^[ \t]*(?:[-+*]|\d+[.)])[ \t]*/.exec(rows[mine.k])[0].length;
  const textBegin = starts[mine.k] + bulletLen;
  let pe = mine.k + 1;
  while (pe < mine.end && nodes[pe] === 'text') pe++;
  let fe = pe;
  while (fe < mine.end && nodes[fe] === 'blank') fe++;
  const els = [{ kind: 'paragraph', from: mine.k, body: pe, to: fe }, ...siblings(d, fe, mine.end)];
  const k = els.findIndex((e) => n >= e.from && n < e.to);
  if (k < 0) return { error: `Cannot drag element ${dir < 0 ? 'backward' : 'forward'}` };
  const x = els[k];
  const fail = { error: `Cannot drag element ${dir < 0 ? 'backward' : 'forward'}` };
  const noSwap = { error: 'Cannot swap elements', pos: textBegin };
  let y = els[k + dir];
  if (y && y.kind === 'blank') return fail;
  if (!y) {
    if (dir < 0) return fail;
    if (x.to > x.body || x.to >= rows.length || nodes[x.to] === 'headline') return fail;
    if (k === 0) return noSwap;
    // the element after the item: the next item, or whatever follows the list
    if (nodes[x.to] === 'list-item') {
      const end = itemEnd(x.to, rows.length);
      let body = end;
      while (body > x.to + 1 && nodes[body - 1] === 'blank') body--;
      y = { kind: 'list', from: x.to, body, to: end };
    } else {
      let hi = x.to;
      while (hi < rows.length && nodes[hi] !== 'headline') hi++;
      y = siblings(d, x.to, hi)[0];
      if (!y || y.kind === 'blank') return fail;
    }
  }
  const [a, b] = dir < 0 ? [y, x] : [x, y];
  const first = a.from === mine.k;
  if (first && b.kind !== 'paragraph') return noSwap;
  const body = (e) => rows.slice(e.from, e.body);
  const gap = (e) => rows.slice(e.body, e.to);
  const lead = (r) => /^[ \t]*/.exec(r)[0];
  let bBody = body(b);
  let aBody = body(a);
  if (first) {
    bBody = [rows[mine.k].slice(0, bulletLen) + bBody[0].slice(lead(bBody[0]).length), ...bBody.slice(1)];
    aBody = [lead(rows[b.from]) + aBody[0].slice(bulletLen), ...aBody.slice(1)];
  }
  const out = [...rows.slice(0, a.from), ...bBody, ...gap(a), ...aBody, ...gap(b), ...rows.slice(b.to)];
  const endOf = (e) => starts[e.body - 1] + rows[e.body - 1].length;
  const beginA = first ? textBegin : starts[a.from];
  const newPos = dir < 0 ? pos + (beginA - starts[b.from]) : pos + (endOf(b) - endOf(a));
  return { text: out.join('\n') + (d.trailing ? '\n' : ''), pos: newPos };
}

/** M-S-up / M-S-down outside tables: the line swaps with the one above or below as transpose-lines does, and the caret stays in the same column of the line it was on, which is on the line that moved up (org-drag-line-backward).
 * A mark inside the line that moved up goes to the start of the two lines and one inside the line that moved down to their end, as Emacs's marker handling does; the result then has {mark}. */
export function dragLine(text, pos, dir, count = 1, mark = null) {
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
      mark = swapMark(rows, a, mark);
      [rows[a], rows[a + 1]] = [rows[a + 1], rows[a]];
      row = a;
    } else {
      if (row + 1 >= rows.length) return { error: 'End of buffer' };
      mark = swapMark(rows, row, mark);
      [rows[row], rows[row + 1]] = [rows[row + 1], rows[row]];
      row += 1;
    }
  }
  let out = rows.join('\n');
  if (trailing && !out.endsWith('\n')) out += '\n';
  const offset = rows.slice(0, row).reduce((s, r) => s + r.length + 1, 0);
  return { text: out, pos: offset + Math.min(col, rows[row].length), mark };
}

/** Where a mark goes when rows a and a+1 swap: from the first row to the start of both, from the second to the end of both, elsewhere nowhere. */
function swapMark(rows, a, mark) {
  if (mark === null) return null;
  const start = rows.slice(0, a).reduce((n, r) => n + r.length + 1, 0);
  const mid = start + rows[a].length + 1;
  const end = mid + rows[a + 1].length + 1;
  if (mark >= start && mark < mid) return start;
  if (mark >= mid && mark < end) return end;
  return mark;
}

/**
 * M-up / M-down with an active region: the lines the region touches swap places with the line above or below, and the region becomes exactly those lines
 * (its start at the start of the first line and its end at the end of the last, whichever of point and mark was which; a region ending at the start of a line leaves that line out). At the top nothing moves, and below the last line it is an error.
 * Returns {text, point, mark}.
 */
export function dragLines(text, point, mark, dir) {
  const rows = text.split('\n'); // after a final line break the last row is the empty line at the end of the text, which swaps like any other
  const starts = [];
  let at = 0;
  for (const r of rows) { starts.push(at); at += r.length + 1; }
  const rowOf = (p) => { let n = 0; while (n + 1 < rows.length && starts[n + 1] <= p) n++; return n; };
  const lo = Math.min(point, mark), hi = Math.max(point, mark);
  let s = rowOf(lo);
  let e = rowOf(hi);
  if (hi > lo && starts[e] === hi && e > s) e -= 1; // a region that ends at the start of a line does not include that line
  const out = rows;
  if (dir < 0 && s > 0) { const [prev] = out.splice(s - 1, 1); out.splice(e, 0, prev); s -= 1; e -= 1; }
  else if (dir > 0) {
    if (e + 1 >= rows.length) return { error: 'Transposed regions overlap' };
    // a region whose last line is blank does not move down: the text stays and the end of the region that came first goes one character past the start of its first line
    if (rows[e].trim() === '') {
      const from = starts[s] + 1;
      return { text, point: mark <= point ? point : from, mark: mark <= point ? from : mark };
    }
    const [next] = out.splice(e + 1, 1); out.splice(s, 0, next); s += 1; e += 1;
  }
  const first = out.slice(0, s).reduce((n, r) => n + r.length + 1, 0);
  const last = out.slice(0, e).reduce((n, r) => n + r.length + 1, 0) + out[e].length;
  const forward = mark <= point;
  return { text: out.join('\n'), point: forward ? last : first, mark: forward ? first : last };
}
