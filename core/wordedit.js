// The editing keys Emacs has for characters and words: C-d, M-d, M-DEL, C-t, M-t, C-o, M-u, M-l, M-c and C-k with a count.
// Pure functions over the text and the offset of point. Each returns { text, pos } (the new text and point), plus `killed` for a kill
// (and `before` when the killed text goes in front of the kill it joins, as for a backward kill), or { error, pos } when Emacs refuses (point may still have moved).
import { forwardWord, backwardWord } from './motion.js';
import { withTags } from './outline-edit.js';

const LETTER = /[\p{L}\p{N}]/u;
const isWord = (c) => LETTER.test(c);
const END = 'End of buffer';
const START = 'Beginning of buffer';

/** Point after moving `n` words from `p` (backward when n is negative); it stops at the ends of the text without an error. */
function words(text, p, n) {
  let at = p;
  for (let i = 0; i < Math.abs(n); i++) at = n > 0 ? forwardWord(text, at) : backwardWord(text, at);
  return at;
}
/** Point after moving `n` characters from `p`, or null past either end. */
function chars(text, p, n) {
  let at = p;
  for (let i = 0; i < Math.abs(n); i++) {
    if (n > 0) { if (at >= text.length) return null; at += text.codePointAt(at) > 0xffff ? 2 : 1; }
    else { if (at <= 0) return null; at -= text.charCodeAt(at - 1) >= 0xdc00 && text.charCodeAt(at - 1) <= 0xdfff && at > 1 ? 2 : 1; }
  }
  return at;
}
const cut = (text, a, b) => text.slice(0, Math.min(a, b)) + text.slice(Math.max(a, b));

/** C-d with a count: deletes forward, or backward when the count is negative. */
export function deleteChar(text, p, n = 1) {
  const to = chars(text, p, n);
  if (to === null) return { error: n > 0 ? END : START };
  return { text: cut(text, p, to), pos: Math.min(p, to) };
}

/** M-d with a count (M-DEL is the same with the count negated). */
export function killWord(text, p, n = 1) {
  const to = words(text, p, n);
  return { text: cut(text, p, to), pos: Math.min(p, to), killed: text.slice(Math.min(p, to), Math.max(p, to)), before: n < 0 };
}

/** C-k with a count: the rest of the line and its break; a count of n takes n line breaks, and a negative count takes back to the start of the line n lines up. */
/** C-k in a heading with org-special-ctrl-k: first its text up to the tags, then the tags; at its end nothing. Null at the start of the line and elsewhere, where C-k is as usual. */
export function headingKill(text, p, column) {
  const from = text.lastIndexOf('\n', p - 1) + 1;
  const to = text.indexOf('\n', p) < 0 ? text.length : text.indexOf('\n', p);
  const row = text.slice(from, to);
  if (p === from || !/^\*+ /.test(row)) return null;
  const tags = /[ \t]+:[^\s:]+(?::[^\s:]+)*:[ \t]*$/.exec(row);
  if (!tags || p - from >= tags.index) return { text: text.slice(0, p) + text.slice(to), pos: p, killed: text.slice(p, to), before: false };
  const cutTo = from + tags.index;
  const next = text.slice(0, p) + text.slice(cutTo);
  const end = next.indexOf('\n', p) < 0 ? next.length : next.indexOf('\n', p);
  const left = text.slice(from, p);
  return { text: next.slice(0, from) + withTags(left.trimEnd() === left ? left : `${left.trimEnd()} `, tags[0].trim().slice(1, -1).split(':'), column) + next.slice(end), pos: p, killed: text.slice(p, cutTo), before: false };
}

export function killLines(text, p, n = null) {
  if (n === null) {
    const e = text.indexOf('\n', p);
    const to = e < 0 ? text.length : e === p ? e + 1 : e;
    if (to === p && p >= text.length) return { error: END };
    return { text: cut(text, p, to), pos: p, killed: text.slice(p, to), before: false };
  }
  if (n > 0) {
    let to = p;
    for (let i = 0; i < n; i++) {
      const e = text.indexOf('\n', to);
      if (e < 0) { if (to >= text.length) return i === 0 ? { error: END } : { text: cut(text, p, text.length), pos: p, killed: text.slice(p), before: false }; to = text.length; break; }
      to = e + 1;
    }
    return { text: cut(text, p, to), pos: p, killed: text.slice(p, to), before: false };
  }
  // a negative count: back to the start of the line |n| lines up (forward-line stops at the start of the text, without an error)
  let from = text.lastIndexOf('\n', p - 1) + 1;
  for (let i = 0; i < -n && from > 0; i++) from = text.lastIndexOf('\n', from - 2) + 1;
  return { text: cut(text, from, p), pos: from, killed: text.slice(from, p), before: true };
}

/** Swaps the regions [a, b] and [c, d] (a <= b <= c <= d). */
const swap = (text, a, b, c, d) => text.slice(0, a) + text.slice(c, d) + text.slice(b, c) + text.slice(a, b) + text.slice(d);

/** Emacs's transpose-subr: `move(point, count)` moves by units and gives the new point, or null when there is nothing to move over. */
export function transposeSubr(text, p, n, move) {
  return transpose(text, p, n, move);
}
function transpose(text, p, n, move) {
  let pt = p;
  const aux = (x) => {
    const a = move(pt, x); if (a === null) return null;
    pt = a;
    const b = move(pt, -x); if (b === null) return null;
    pt = b;
    return [a, b];
  };
  const fail = () => ({ error: 'Don’t have two things to transpose', pos: pt }); // Emacs leaves point where the search for the two things ended
  const first = aux(-1);
  if (!first) return fail();
  let second;
  if (n > 0) second = aux(n);
  else { pt = first[0]; second = aux(n); }
  if (!second) return fail();
  let one = first[0] > first[1] ? [first[1], first[0]] : first;
  let two = second[0] > second[1] ? [second[1], second[0]] : second;
  if (one[0] > two[0]) [one, two] = [two, one];
  if (one[1] > two[0]) return fail();
  return { text: swap(text, one[0], one[1], two[0], two[1]), pos: n > 0 ? second[0] : second[0] + (first[1] - first[0]) };
}

/** C-t. Without a count, at the end of a line it swaps the two characters before point. */
export function transposeChars(text, p, n = null) {
  let at = p;
  if (n === null && (p >= text.length || text[p] === '\n') && p > 0) at = chars(text, p, -1);
  const r = transpose(text, at, n ?? 1, (q, k) => chars(text, q, k));
  if (!r.error) return r;
  return { error: at <= 0 || chars(text, at, -1) === null ? START : END, pos: r.pos };
}

/** C-t with 0: swaps the character at point with the one at the mark. */
export function swapCharsAt(text, p, mark) {
  const a = Math.min(p, mark); const b = Math.max(p, mark);
  const ea = chars(text, a, 1); const eb = chars(text, b, 1);
  if (ea === null || eb === null) return { error: END, pos: p };
  return a === b ? { text, pos: p } : { text: swap(text, a, ea, b, eb), pos: p };
}

/** M-t in Org takes the markup characters into the words (org-transpose-words, conformance 0.1.258): `*one*` is one word there. */
const ORG_WORD = /[\p{L}\p{N}*/_=~+$]/u;
function orgWords(text, p, n) {
  let at = p;
  for (let k = 0; k < Math.abs(n); k++) {
    if (n > 0) { while (at < text.length && !ORG_WORD.test(text[at])) at++; while (at < text.length && ORG_WORD.test(text[at])) at++; }
    else { while (at > 0 && !ORG_WORD.test(text[at - 1])) at--; while (at > 0 && ORG_WORD.test(text[at - 1])) at--; }
  }
  return at;
}
/** M-t. */
export function transposeWords(text, p, n = 1, { org = false } = {}) {
  if (n === 0) return { error: 'Don’t have two things to transpose', pos: p };
  return transpose(text, p, n, (q, k) => (org ? orgWords : words)(text, q, k));
}

/** M-u, M-l and M-c: the words from point to the n-th one, which point moves past (a negative count changes the words before point and leaves it). */
export function caseWords(text, p, n, how) {
  const to = words(text, p, n);
  const a = Math.min(p, to);
  const b = Math.max(p, to);
  let inside = false;
  let out = '';
  for (const c of text.slice(a, b)) {
    out += how === 'up' ? c.toUpperCase() : how === 'down' ? c.toLowerCase() : isWord(c) ? (inside ? c.toLowerCase() : c.toUpperCase()) : c;
    inside = isWord(c);
  }
  return { text: text.slice(0, a) + out + text.slice(b), pos: n > 0 ? to : p };
}

/** C-o: n line breaks at point, which stays before them. */
export function openLine(text, p, n = 1) {
  if (n < 0) return { error: 'Repetition argument has to be non-negative' };
  if (n === 0) { const e = text.indexOf('\n', p); return { text, pos: e < 0 ? text.length : e }; } // conformance 0.1.254 mc-193
  return { text: text.slice(0, p) + '\n'.repeat(n) + text.slice(p), pos: p };
}

/**
 * C-y: the kill goes in as it is, wherever point is (no re-indenting, no level adjusting); point ends after it with the mark before it, and with C-u the other way round.
 * `fold` is the line of the yanked subtree to fold (org-yank-folded-subtrees): the kill is a subtree of several lines, it goes in at the start of a line, and its level is deeper than the heading above.
 */
export function yankText(text, p, kill, arg = false) {
  const end = p + kill.length;
  const own = /^(\*+) /.exec(kill);
  let fold = null;
  if (own && kill.replace(/\n+$/, '').includes('\n') && (p === 0 || text[p - 1] === '\n')) {
    let level = 0;
    for (const line of text.slice(0, p).split('\n')) { const m = /^(\*+) /.exec(line); if (m) level = m[1].length; }
    if (own[1].length > level) fold = text.slice(0, p).split('\n').length - 1;
  }
  return { text: text.slice(0, p) + kill + text.slice(p), pos: arg ? p : end, mark: arg ? end : p, fold };
}
