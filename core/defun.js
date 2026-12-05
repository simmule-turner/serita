// C-M-a, C-M-e and C-M-h: a defun starts at an open parenthesis in column 0 (Emacs's open-paren-in-column-0-is-defun-start), wherever it is,
// in a string or not. Written from what Emacs 30.1 did in conformance probes (0.1.138); no Emacs source was read.

import { forwardSexp } from './sexpkeys.js';

/** The offsets of the lines that start with an open parenthesis. */
function starts(text) {
  const out = [];
  for (let i = 0; i < text.length; i = text.indexOf('\n', i) < 0 ? text.length : text.indexOf('\n', i) + 1) if (text[i] === '(') out.push(i);
  return out;
}

/** Where the defun that begins at `s` ends: after its sexp, and past the line break when only blanks follow. */
function endOf(text, s) {
  const r = forwardSexp(text, s, 1);
  if (r.error) return text.length;
  let e = r.pos;
  const rest = /^[ \t]*(\n|$)/.exec(text.slice(e));
  if (rest) e = Math.min(text.length, e + rest[0].length);
  return e;
}

/** C-M-a: the start of the defun before point (n of them); null when there is none. */
export function beginningOfDefun(text, p, n = 1) {
  const all = starts(text);
  let at = p;
  for (let i = 0; i < n; i++) {
    const before = all.filter((s) => s < at);
    if (before.length === 0) return i === 0 ? null : at;
    at = before[before.length - 1];
  }
  return at;
}

/** C-M-e: the end of the defun at or after point (n of them); null when there is none. */
export function endOfDefun(text, p, n = 1) {
  const all = starts(text);
  let at = p;
  for (let i = 0; i < n; i++) {
    const here = all.filter((s) => s <= at).pop();
    let e = here === undefined ? -1 : endOf(text, here);
    if (e <= at) { const next = all.find((s) => s > at); if (next === undefined) return i === 0 ? null : at; e = endOf(text, next); }
    at = e;
  }
  return at;
}

/** C-M-h: the defun around point as { begin, end }; null when point is before every defun. */
export function defunAt(text, p) {
  const all = starts(text);
  const s = all.filter((x) => x <= p).pop() ?? all.find((x) => x > p);
  if (s === undefined) return null;
  const r = forwardSexp(text, s, 1);
  return { begin: s, end: r.error ? text.length : r.pos };
}
