// C-M-a, C-M-e and C-M-h: a defun starts at an open parenthesis in column 0 that is not inside a string or a comment, as Emacs 30.1 answered in
// conformance probes (0.1.138 and 0.1.139); no Emacs source was read. In Org buffers the same keys move over elements.

import { forwardSexp } from './sexpkeys.js';

/** The offsets of the lines that start with an open parenthesis outside strings and comments. */
function starts(text) {
  const out = [];
  let str = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (str) { if (ch === '\\') i++; else if (ch === '"') str = false; continue; }
    if (ch === '(' && (i === 0 || text[i - 1] === '\n')) out.push(i);
    if (ch === '"') str = true;
    else if (ch === ';') { const e = text.indexOf('\n', i); if (e < 0) break; i = e; }
    else if (ch === '?') i += text[i + 1] === '\\' ? 2 : 1;
  }
  return out;
}

/** Where the defun that begins at `s` ends: after its sexp and any blanks, and past the line break when that is where it stands. */
function endOf(text, s) {
  const r = forwardSexp(text, s, 1);
  if (r.error) return text.length;
  let e = r.pos;
  while (text[e] === ' ' || text[e] === '\t') e++;
  if (text[e] === '\n') e++;
  return e;
}

/** C-M-a: the start of the defun before point (n of them); a negative n goes to the start of the next ones. Point-min when there are none. */
export function beginningOfDefun(text, p, n = 1) {
  const all = starts(text);
  let at = p;
  for (let i = 0; i < Math.abs(n); i++) {
    if (n > 0) at = all.filter((s) => s < at).pop() ?? 0;
    else { const next = all.find((s) => s > at); if (next === undefined) return text.length; at = next; }
  }
  return at;
}

/** C-M-e: the end of the defun at or after point (n of them); a negative n goes to the ends of the ones before it. */
export function endOfDefun(text, p, n = 1) {
  const all = starts(text);
  const ends = all.map((s) => endOf(text, s));
  let at = p;
  for (let i = 0; i < Math.abs(n); i++) {
    if (n > 0) {
      const here = all.filter((s) => s <= at).pop();
      let e = here === undefined ? endOf(text, 0) : ends[all.indexOf(here)];
      if (e <= at) { const k = all.findIndex((s) => s > at); if (k < 0) return text.length; e = ends[k]; }
      at = e;
    } else {
      const before = ends.filter((e) => e < at).pop();
      if (before === undefined) return 0;
      at = before;
    }
  }
  return at;
}

/** C-M-h: the defun around point, or the next one, as { begin, end }; its comments and blank lines before it belong to it. Null when there is no defun. */
export function defunAt(text, p) {
  const all = starts(text);
  if (all.length === 0) return null;
  const ends = all.map((s) => endOf(text, s));
  let k = all.findIndex((s, i) => s <= p && p < ends[i]);
  if (k < 0) k = all.findIndex((s) => s > p);
  if (k < 0) k = all.length - 1;
  let begin = all[k];
  const lines = text.slice(0, begin).split('\n');
  lines.pop();
  let i = lines.length - 1;
  while (i >= 0 && /^[ \t]*(;.*)?$/.test(lines[i])) i--;
  begin = lines.slice(i + 1).reduce((a, l) => a - l.length - 1, begin);
  return { begin, end: ends[k] };
}

// ---- Org buffers (Emacs 30.1, conformance 0.1.139 to 0.1.141): the defun keys move over elements.
import { backward as treeBackward, forward as treeForward, parseTree } from './orgtree.js';

const lineStartOf = (t, p) => t.lastIndexOf('\n', p - 1) + 1;
// The Org defun keys walk the element tree with the same steps as Emacs's defun commands (conformance 0.1.143 to 0.1.145).
class Stop { constructor(error) { this.error = error; } }
function walker(text, at) {
  const s = { pt: at };
  const move = (f) => { const r = f(text, s.pt); if (r.error) throw new Stop(r.error); s.pt = r.pos; };
  const atHeading = () => { const b = lineStartOf(text, s.pt), e = text.indexOf('\n', b); return /^\*+([ \t]|$)/.test(text.slice(b, e < 0 ? text.length : e)); };
  // The end of the element; from a heading line it stops one character short, so that the line break is still ahead.
  const ending = () => { const h = atHeading(); move(treeForward); if (h) s.pt--; };
  // n > 0: n elements back; n < 0: |n| ends forward.
  // Inside a table row (not at its start) C-M-a goes to the start of that row (Emacs 30.1, 0.1.149).
  const inRow = () => { const b = lineStartOf(text, s.pt), e = text.indexOf('\n', b); return s.pt > b && /^[ \t]*\|/.test(text.slice(b, e < 0 ? text.length : e)); };
  const back = () => { if (inRow()) s.pt = lineStartOf(text, s.pt); else move(treeBackward); };
  const step = (n) => { if (n > 0) for (let i = 0; i < n; i++) back(); else for (let i = 0; i < -n; i++) ending(); };
  const skip = () => { if (s.pt > 0 && text[s.pt - 1] !== '\n') { while (text[s.pt] === ' ' || text[s.pt] === '\t') s.pt++; if (text[s.pt] === '\n') s.pt++; } };
  const endOfDefun = (n) => {
    n = n || 1;
    const pos = s.pt, eol = text.indexOf('\n', pos);
    s.pt = eol < 0 ? text.length : eol;
    try { step(1); } catch (e) { if (e instanceof Stop) { s.pt = lineStartOf(text, pos); throw new Stop('Cannot move further down'); } throw e; } // nothing before it to go back to: down is what is missing
    let beg = s.pt;
    ending();
    if (n <= 1) skip();
    if (n > 0) {
      if (s.pt > pos) n--; else s.pt = pos;
      if (n) { step(-n); }
    } else {
      if (s.pt < pos) n++; else s.pt = beg;
      if (n) { step(-n); beg = s.pt; }
    }
    if (n >= 0) skip();
  };
  return { s, step, endOfDefun };
}
function run(text, p, f) {
  const w = walker(text, p);
  try { f(w); } catch (e) { if (e instanceof Stop) return { error: e.error, pos: w.s.pt }; throw e; }
  return { pos: w.s.pt };
}
/** C-M-a in Org: the start of the element at point, or of the one before it when point is already there; a number repeats it, and a negative one moves forward over that many elements. */
export function orgBeginningOfDefun(text, p, n = 1) { return run(text, p, (w) => w.step(n)); }
/** C-M-e in Org: the end of the element at point; a number repeats it. A negative number goes back to the start of an earlier element. */
export function orgEndOfDefun(text, p, n = 1) { return run(text, p, (w) => w.endOfDefun(n)); }
/**
 * C-M-h in Org (mark-defun): as { begin, end }, or { error, pos }. The defun that starts where C-M-a from point goes and ends where C-M-e from there goes;
 * when point is at the start (other than a heading) of the element that ends where C-M-e from point goes, that one; when the first one ends at or before point, the one that
 * contains the end of this element, if it starts somewhere else. A blank line before it is taken.
 */
export function orgDefunAt(text, p) {
  const fix = (b) => {
    b = lineStartOf(text, b);
    while (b > 0 && text[b - 1] === '\n' && (b === 1 || text[b - 2] === '\n')) b = lineStartOf(text, b - 1); // the blank lines before it belong to it
    return b;
  };
  const a = orgBeginningOfDefun(text, p);
  if (a.error) return a;
  if (p > 0 && p === lineStartOf(text, p) && /^\*{2,}[ \t]/.test(text.slice(p, p + 80)) && !/^\*+[ \t]/.test(text.slice(lineStartOf(text, p - 1), p)) && /^\*[ \t]/.test(text)) { const own = orgEndOfDefun(text, p), all = orgEndOfDefun(text, 0); if (!own.error && !all.error && own.pos < all.pos) return { begin: p, end: own.pos }; } // at the start of a heading below the first level, after body text of a first heading that starts the buffer, and not its last child: that heading
  { // a nested heading that starts the buffer, its line or the start of the next one, when a blank line ends its text and another heading follows: the first element of the text (Emacs 30.1, 0.1.154 and 0.1.156)
    const first = /^\*{2,}[ \t][^\n]*\n/.exec(text);
    if (first && p > 0 && p <= first[0].length) {
      let body = 0, level = 0, m;
      while ((m = /^(\*+)[ \t][^\n]*\n/.exec(text.slice(body))) && m[1].length > level) { level = m[1].length; body += m[0].length; }
      const next = text.slice(body).search(/^\*+[ \t]/m);
      if (body < text.length && next > 0 && /\n\n$/.test(text.slice(body, body + next))) { const own = orgEndOfDefun(text, body); if (!own.error) return { begin: body, end: own.pos }; }
      const nx = /^(\*+)[ \t]/.exec(text.slice(body + next));
      if (body < text.length && next > 0 && nx && nx[1].length < /^\*+/.exec(text)[0].length) { // no blank line, and the heading after it is higher: on the first line, or on the next one when its element has no sub-items, there is nothing further up
        const own = orgEndOfDefun(text, body);
        if (p < body || own.error || own.pos >= body + next) return { error: 'Cannot move further up', pos: body + next };
        return { begin: body, end: own.pos };
      }
    }
  }
  const top = parseTree(text).children[0];
  if (top && top.type === 'section' && top.begin === 0 && top.children.length === 1 && (top.children[0].type !== 'plain-list' || top.children[0].children.length === 1) && p < top.end && top.end < text.length) return { error: 'Cannot move further up', pos: p === 0 ? p : top.end }; // one element before the first heading
  const e = orgEndOfDefun(text, a.pos);
  if (e.error) return e;
  const byEnd = (at) => {
    const end = orgEndOfDefun(text, at);
    if (end.error) return end;
    const beg = orgBeginningOfDefun(text, end.pos);
    if (beg.error) return beg;
    const own = orgEndOfDefun(text, beg.pos);
    return own.error ? own : { begin: fix(beg.pos), end: own.pos, start: lineStartOf(text, beg.pos) };
  };
  const ef = byEnd(p);
  const before = text.slice(0, lineStartOf(text, p));
  const row = text.slice(lineStartOf(text, p), (text.indexOf('\n', p) + 1 || text.length + 1) - 1);
  if (/^\*[ \t]/.test(row) && p > lineStartOf(text, p) && ef.begin > lineStartOf(text, p) && !/\n\*+[ \t]/.test(text.slice(p, orgEndOfDefun(text, p).pos))) return { begin: ef.begin, end: ef.end }; // inside a first-level heading line with no sub-heading: the last defun of its text
  if (ef.error && /^[ \t]*$/.test(row) && /^[ \t]*([-+]|\d+[.)])[ \t]/.test(text.slice(text.indexOf('\n', p) + 1).replace(/^(?:[ \t]*\n)+/, ''))) return ef; // on a blank line before another list item
  const under = /^\*{2,}[ \t][^\n]*\n$/.test(before.slice(before.lastIndexOf('\n', before.length - 2) + 1));
  if (!under && !ef.error && (ef.start === p || ef.begin === p) && !/^\*+[ \t]/.test(text.slice(p, p + 80))) return { begin: ef.begin, end: ef.end }; // not at a heading: there the defun is the one that starts at the heading above
  const first = { begin: fix(a.pos), end: e.pos };
  if (first.end <= p) {
    const again = byEnd(p);
    if (again.error) return again;
    if (again.begin !== first.begin) return { begin: again.begin, end: again.end };
  }
  return first;
}

/**
 * C-M-h in Org with a count or repeated (Emacs 30.1, conformance 0.1.154): C-u N C-M-h and N times C-M-h mark from the start of the defun at point through the end of the Nth one,
 * each further one ending where C-M-e from the end of the one before goes. `from` is the region a C-M-h just marked, which a repeated C-M-h extends. When there is no further
 * defun the error is raised with point at the start of the region (a repeat) or at the end reached (a count).
 */
export function orgMarkDefun(text, p, n = 1, from = null) {
  let begin, end;
  if (from) { begin = from.begin; end = from.end; } else {
    const d = orgDefunAt(text, p);
    if (d.error) return d;
    begin = d.begin; end = d.end; n--;
  }
  for (; n > 0; n--) {
    const x = orgEndOfDefun(text, end);
    if (x.error) return { error: x.error, pos: from ? begin : end };
    end = x.pos;
  }
  return { begin, end };
}

/**
 * C-M-h in Org with a count of 0 or less (conformance 0.1.261), as { begin, end } or { error, pos }. A count of -1 marks from the start of the element at or before point to
 * its end, and each one more takes in the element before; 0 leaves point at the blank lines the element ends with, or where it ends. `from` is a region that is marked already:
 * its start moves back and its end stays.
 */
export function orgMarkDefunBack(text, p, n, from = null) {
  const top = parseTree(text).children[0];
  const upTo = (b) => { b = lineStartOf(text, b); while (b > 0 && text[b - 1] === '\n' && (b === 1 || text[b - 2] === '\n')) b = lineStartOf(text, b - 1); return b; }; // with the blank lines before it
  if (!from && p > 1 && text.slice(p - 2, p) === '\n\n' && text[p] !== '\n' && top?.type === 'section' && p < top.end && top.end < text.length) return { error: 'Cannot move further up', pos: top.end };
  let start; let end; let left = -n;
  if (from) { start = from.begin; end = from.end; } else {
    const a = orgBeginningOfDefun(text, p);
    if (a.error) return a;
    const e = orgEndOfDefun(text, a.pos);
    if (e.error) return e;
    if (n === 0) {
      const indent = (at) => /^( *)(?:[-+]|\d+[.)]) /.exec(text.slice(lineStartOf(text, at)))?.[1].length ?? -1;
      let q = e.pos;
      if (indent(a.pos) >= 0 && indent(q) > indent(a.pos)) { // the text of an item that has items of its own: to the end of the list
        while (q < text.length && (indent(q) >= 0 || /^ +\S/.test(text.slice(q)))) q = text.indexOf('\n', q) + 1 || text.length;
        while (text[q] === '\n') q++;
      }
      return { begin: upTo(q), end: e.pos };
    }
    const far = orgBeginningOfDefun(text, p, left); // from a heading the way up may be shorter than the count
    if (far.error) return far;
    start = upTo(a.pos); end = e.pos; left--;
  }
  for (; left > 0; left--) {
    const x = orgBeginningOfDefun(text, start);
    if (x.error) return { error: x.error, pos: from ? start : x.pos };
    start = upTo(x.pos);
  }
  return { begin: start, end };
}
