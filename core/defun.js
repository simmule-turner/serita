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
import { backward as treeBackward, forward as treeForward } from './orgtree.js';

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
  const step = (n) => { if (n > 0) for (let i = 0; i < n; i++) move(treeBackward); else for (let i = 0; i < -n; i++) ending(); };
  const skip = () => { if (s.pt > 0 && text[s.pt - 1] !== '\n') { while (text[s.pt] === ' ' || text[s.pt] === '\t') s.pt++; if (text[s.pt] === '\n') s.pt++; } };
  const endOfDefun = (n) => {
    n = n || 1;
    const pos = s.pt, eol = text.indexOf('\n', pos);
    s.pt = eol < 0 ? text.length : eol;
    step(1);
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
export function orgBeginningOfDefun(text, p, n = 1) { return run(text, p, (w) => w.step(n || 1)); }
/** C-M-e in Org: the end of the element at point; a number repeats it. A negative number goes back to the start of an earlier element. */
export function orgEndOfDefun(text, p, n = 1) { return run(text, p, (w) => w.endOfDefun(n)); }
/** C-M-h in Org (mark-defun): the defun at point, or when it ends at or before point the one that contains the end of this element; a blank line before it is taken. */
export function orgDefunAt(text, p) {
  let begin, end;
  const r = run(text, p, (w) => {
    w.step(1); begin = w.s.pt;
    w.endOfDefun(1); end = w.s.pt;
    if (end <= p) { w.s.pt = p; w.endOfDefun(1); end = w.s.pt; w.step(1); begin = w.s.pt; }
  });
  if (r.error) return r;
  begin = lineStartOf(text, begin);
  if (begin > 0 && text[begin - 1] === '\n' && (begin === 1 || text[begin - 2] === '\n')) begin = lineStartOf(text, begin - 1);
  return { begin, end };
}
