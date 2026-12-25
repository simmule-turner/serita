// C-a and C-e in Org with org-special-ctrl-a/e: the start of a heading's or item's text and the end of a heading's title. Written from the Org manual and conformance 0.1.256 (mc-76, mc-79).
import { readForms, isSym } from './lisp-read.js';

/** What org-special-ctrl-a/e asks of each key: null, 't' or 'reversed'. The value is one for both, or a pair (C-a . C-e). */
export function specialEdges(text) {
  const one = (v) => (v === null || v === undefined || (isSym(v) && v.sym === 'nil') ? null : isSym(v) && v.sym === 'reversed' ? 'reversed' : 't');
  if (!text || text === 'nil') return { a: null, e: null };
  let v = readForms(text)[0];
  if (v && v.quote !== undefined) v = v.quote;
  if (Array.isArray(v)) return { a: one(v[0]), e: one(v.tail ?? v[1]) };
  return { a: one(v), e: one(v) };
}

/** The column where the text of a heading or list item starts ('a'), or where a heading's title ends before its tags ('e'); null when the line has no such place. */
export function innerEdge(line, which, keywords) {
  const stars = /^\*+ +/.exec(line);
  if (which === 'e') {
    if (!stars) return null;
    const tags = /[ \t]+:[\p{L}\p{N}_@#%:]+:[ \t]*…?$/u.exec(line);
    return tags && tags.index >= stars[0].length ? tags.index : null;
  }
  if (stars) {
    let at = stars[0].length;
    const word = /^(\S+) +/.exec(line.slice(at));
    if (word && keywords.includes(word[1])) at += word[0].length;
    const priority = /^\[#[^\]]+\] */.exec(line.slice(at));
    if (priority) at += priority[0].length;
    return at;
  }
  return /^[ \t]*(?:[-+]|\d+[.)]|[A-Za-z][.)]|(?<=[ \t])\*)[ \t]+(?:\[@\d+\][ \t]+)?(?:\[[ X-]\][ \t]+)?/.exec(line)?.[0].length ?? null;
}

/** Which of the two places a key goes to from p. 't' stops at the inner one first, 'reversed' at the edge of the line first and at the inner one when the key is pressed again. */
export function pickEdge(which, how, p, edge, inner, again) {
  if (how === 'reversed') return p === edge && again ? inner : edge;
  return p === edge || (which === 'a' ? p > inner : p < inner) ? inner : edge;
}
