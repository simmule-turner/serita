// Elements as Org sees them in plain text: paragraphs, keywords, comments, tables, lists, blocks and drawers, each with the blank lines after it.
// M-h marks one (org-mark-element) and M-up / M-down swap it with its neighbour (org-drag-element-backward / -forward).
// A line's kind comes from the parser (core/parse.js), so there is one reading of the text.
import { treeElement } from './orgtree.js';

const BLANK = /^[ \t]*$/;
const NO_SWAP = 'Cannot swap elements';
const noDrag = (dir) => `Cannot drag element ${dir < 0 ? 'backward' : 'forward'}`;

/** The offsets of the element at `pos`: {begin, end}, from the element tree: a heading is its whole subtree, a row of a table is one of its own, and at a bullet it is the item. */
export function elementAt(text, pos) {
  const e = treeElement(text, pos);
  return { begin: e.begin, end: e.end };
}

/** The end of an element's own lines: its end without the blank lines after it. */
function bodyEnd(text, e) {
  let end = e.end;
  while (end > e.begin) {
    const s = text.lastIndexOf('\n', end - 2) + 1;
    if (s <= e.begin || !BLANK.test(text.slice(s, end).replace(/\n$/, ''))) break;
    end = s;
  }
  return end;
}

/** The first line of `e` starts with a bullet or a footnote label, so `e` begins inside it. */
const inLine = (text, e) => e.begin > 0 && text[e.begin - 1] !== '\n';

/**
 * Elements `a` and `b`, one after the other, change places and what is between them stays. The paragraph on the bullet line of an item changes places only with a paragraph,
 * which gives up its indentation while the other takes it; elsewhere the texts move as they are. Returns {text, a, b} with the new offsets, or {error, pos}.
 */
function swap(text, a, b) {
  if (inLine(text, a) && b.type !== 'paragraph') return { error: NO_SWAP, pos: a.begin };
  if (inLine(text, b)) return { error: NO_SWAP, pos: b.begin };
  const open = !text.endsWith('\n'); // the last line of a file without a final newline
  const t = open ? `${text}\n` : text;
  const ends = (e) => (open && e.end === text.length ? t.length : bodyEnd(text, e));
  const ae = ends(a), be = ends(b);
  let one = t.slice(a.begin, ae), two = t.slice(b.begin, be);
  if (inLine(text, a)) {
    const lead = /^[ \t]*/.exec(two)[0];
    two = two.slice(lead.length); one = lead + one;
  }
  let out = t.slice(0, a.begin) + two + t.slice(ae, b.begin) + one + t.slice(be);
  if (open) out = out.slice(0, -1);
  return { text: out, ae, be, first: a.begin, second: a.begin + two.length + (b.begin - ae) };
}

/** The element after the last one in an item, which no blank line follows: the next item, or what follows the list. */
function pastItem(text, x) {
  if (x.end >= text.length || bodyEnd(text, x) !== x.end || text[x.end] === '*') return null;
  const y = treeElement(text, x.end);
  return y.begin === x.end ? y : null;
}

const inItem = (x) => { for (let p = x.parent; p; p = p.parent) if (p.type === 'item') return true; return false; };

/**
 * M-up / M-down on a line that is not in a heading, list item or table: the element at `pos` swaps with its neighbour, the blank lines between them staying where they are.
 * The caret goes with the element: by the distance of the beginnings going up and of the ends going down inside an item. Returns {text, pos} or {error}.
 */
export function dragElement(text, pos, dir) {
  const x = treeElement(text, pos);
  if (x.type === 'root' || x.type === 'section') return { error: 'No element at point' };
  if (x.type === 'item') return { error: 'Cannot drag a list item here' };
  // inside a source block M-up and M-down are Babel's session commands; there are no sessions here, so they say what Emacs says when a block has none
  const src = x.type === 'block' ? /^(?:[ \t]*#\+(?!begin_)\S.*\n)*[ \t]*#\+begin_src[ \t]*(\S*)/i.exec(text.slice(x.begin)) : null;
  if (src && pos >= x.begin + src[0].lastIndexOf('\n') + 1 && pos < bodyEnd(text, x)) return { error: dir < 0 ? `No org-babel-load-session function for ${src[1]}!` : 'This block is not using a session!' };
  const list = x.parent.children;
  const y = list[list.indexOf(x) + dir] ?? (dir > 0 && inItem(x) ? pastItem(text, x) : null);
  if (!y || (y.type === 'headline') !== (x.type === 'headline')) return { error: noDrag(dir) };
  const [a, b] = dir < 0 ? [y, x] : [x, y];
  const r = swap(text, a, b);
  if (r.error) return r;
  return { text: r.text, pos: pos + (dir < 0 ? a.begin - b.begin : r.be - r.ae) };
}

/** C-M-t (org-transpose-element): the element at point (the next one when point is on blanks) swaps with the one before it; point goes after both. */
export function transposeElement(text, p) {
  let at = p;
  while (at < text.length && /\s/.test(text[at])) at++;
  const x = treeElement(text, at);
  if (x.type === 'root' || x.type === 'section') return { error: noDrag(-1), pos: at };
  let y;
  if (x.type === 'headline') {
    const list = x.parent.children;
    y = list[list.indexOf(x) - 1];
    if (y?.type !== 'headline' || at === x.begin) return { error: 'Cannot move past superior level or buffer limit', pos: x.begin };
  } else {
    // the first item of a list and the first row of a table change places with what is before the list or table, as in Emacs
    const list = x.parent.children;
    y = list[list.indexOf(x) - 1];
    if (!y && (x.type === 'item' || x.type === 'table-row')) { const up = x.parent.parent.children; y = up[up.indexOf(x.parent) - 1]; }
    if (y?.type === 'footnote-definition' && y.children.length === 1) y = y.children[0];
    if (!y || y.end > x.begin) return { error: noDrag(-1), pos: at };
  }
  const r = swap(text, y, x);
  if (r.error) return r;
  return { text: r.text, pos: x.end };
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
