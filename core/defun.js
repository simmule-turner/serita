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
import { elementAt } from './elements.js';
import { backwardElement, forwardElement, propertyDrawerEnd } from './motionkeys.js';

const lineStartOf = (t, p) => t.lastIndexOf('\n', p - 1) + 1;
/** The end of the element for C-M-e: a heading or list item ends after its last line that is not blank; the other elements keep their blank lines. */
function elementEnd(text, p) {
  const el = elementAt(text, p);
  const line = text.slice(lineStartOf(text, el.begin), text.indexOf('\n', el.begin) < 0 ? text.length : text.indexOf('\n', el.begin));
  if (!/^(?:\*+ |[ \t]*(?:[-+*]|\d+[.)])[ \t])/.test(line) || el.begin !== lineStartOf(text, el.begin)) return el.end;
  const im = !/^\*+[ \t]/.test(line) && /^([ \t]*)(?:[-+*]|\d+[.)])[ \t]/.exec(line);
  if (im) { // an item with a sub-list ends where the sub-list starts (conformance 0.1.141)
    let q = text.indexOf('\n', el.begin) < 0 ? text.length : text.indexOf('\n', el.begin) + 1;
    while (q < el.end) {
      const nl = text.indexOf('\n', q);
      const ln = text.slice(q, nl < 0 ? text.length : nl);
      const m2 = /^([ \t]*)(?:[-+*]|\d+[.)])[ \t]/.exec(ln);
      if (m2 && m2[1].length > im[1].length) return q;
      if (nl < 0) break;
      q = nl + 1;
    }
  }
  let e = el.end;
  while (e > el.begin + 1 && text[e - 1] === '\n' && text[e - 2] === '\n') e--;
  return e;
}

/** C-M-a in Org: the start of the element at point, or of the one before it when point is already there; a number repeats it, and a negative one is C-M-e. */
export function orgBeginningOfDefun(text, p, n = 1) {
  if (n < 0) return orgEndOfDefun(text, p, -n);
  let at = p;
  for (let k = 0; k < Math.max(1, n); k++) {
    const r = elementAt(text, at);
    if (at > r.begin) { at = r.begin; continue; }
    const b = backwardElement(text, at);
    if (b.error) return k === 0 ? { error: b.error, pos: p } : { pos: at };
    at = b.pos;
  }
  return { pos: at };
}
/** C-M-e in Org: the end of the element at point; a number repeats it. A negative number goes back one element further than its size (one datum, conformance 0.1.141). */
export function orgEndOfDefun(text, p, n = 1) {
  if (n < 0) return orgBeginningOfDefun(text, p, -n + 1);
  let at = p;
  for (let k = 0; k < Math.max(1, n); k++) {
    if (at >= text.length) return k === 0 ? { error: 'Cannot move further down', pos: p } : { pos: at };
    const d = propertyDrawerEnd(text, at);
    const e = d || elementEnd(text, at);
    const ls = lineStartOf(text, at);
    if (/^\*+[ \t]/.test(text.slice(ls, text.indexOf('\n', ls) < 0 ? text.length : text.indexOf('\n', ls))) && !/^\*+[ \t]/m.test(text.slice(text.indexOf('\n', ls) < 0 ? text.length : text.indexOf('\n', ls)))) return { error: 'Cannot move further down', pos: p };
    if (e <= at) { const f = forwardElement(text, at); if (f.error) return { error: f.error, pos: p }; at = f.pos; } else at = e;
  }
  return { pos: at };
}
/** C-M-h in Org (mark-defun): the defun at point, or when it ends at or before point the one that contains the end of this element; a blank line before it is taken. */
export function orgDefunAt(text, p) {
  let b = orgBeginningOfDefun(text, p);
  if (b.error) return b;
  let e = orgEndOfDefun(text, b.pos);
  if (e.error) return e;
  if (e.pos <= p) {
    const e2 = orgEndOfDefun(text, p);
    if (e2.error) return e2;
    b = orgBeginningOfDefun(text, e2.pos);
    if (b.error) return b;
    e = orgEndOfDefun(text, b.pos);
    if (e.error) return e;
  }
  let begin = lineStartOf(text, b.pos);
  if (begin > 0 && text[begin - 1] === '\n' && (begin === 1 || text[begin - 2] === '\n')) begin = lineStartOf(text, begin - 1);
  return { begin, end: e.pos };
}
