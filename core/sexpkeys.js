// The sexp keys of Emacs in Org mode: C-M-f, C-M-b, C-M-k, C-M-@ and C-M-SPC, C-M-d, C-M-u, C-M-n, C-M-p, and C-M-t.
// A sexp is a run of word and symbol characters, a string in double quotes, or a bracketed group; spaces and punctuation between them are skipped.
// Pure functions over the text and the offset of point; each returns { text, pos } (plus `mark` or `killed`) or { error, pos }.
export { transposeElement } from './elements.js';

const PAIRS = { '(': ')', '[': ']', '{': '}', '<': '>' };
const CLOSERS = new Set(Object.values(PAIRS));
const ATOM = /[\p{L}\p{N}'_\-+*/&|=$%]/u;
const isAtom = (c) => ATOM.test(c);

/** The end of the string that opens at `i`, or -1. */
function stringEnd(text, i) {
  for (let k = i + 1; k < text.length; k++) {
    if (text[k] === '\\') k++;
    else if (text[k] === '"') return k + 1;
  }
  return -1;
}
/** The end of the group that opens at `i`, or -1 when it is not closed. */
function groupEnd(text, i) {
  const stack = [PAIRS[text[i]]];
  for (let k = i + 1; k < text.length; k++) {
    const c = text[k];
    if (c === '"') { k = stringEnd(text, k) - 1; if (k < 0) return -1; } else if (PAIRS[c]) stack.push(PAIRS[c]);
    else if (CLOSERS.has(c)) { if (stack.pop() !== c) return -1; if (!stack.length) return k + 1; }
  }
  return -1;
}
/** The start of the group that closes at `i - 1`, or -1. */
function groupStart(text, i) {
  const stack = [text[i - 1]];
  for (let k = i - 2; k >= 0; k--) {
    const c = text[k];
    if (c === '"') { let j = k - 1; while (j >= 0 && !(text[j] === '"' && text[j - 1] !== '\\')) j--; if (j < 0) return -1; k = j; } else if (CLOSERS.has(c)) stack.push(c);
    else if (PAIRS[c]) { if (PAIRS[c] !== stack.pop()) return -1; if (!stack.length) return k; }
  }
  return -1;
}

const LOSE = Symbol('lose');
/** One sexp forward from `p` (`lists` skips only bracketed groups, going over words and strings): the new offset, null at the end of the text, or LOSE when the enclosing group ends first. */
function stepForward(text, p, lists) {
  let i = p;
  while (i < text.length) {
    const c = text[i];
    if (PAIRS[c]) { const e = groupEnd(text, i); if (e < 0) return LOSE; return e; }
    if (CLOSERS.has(c)) return LOSE;
    if (c === '"') { const e = stringEnd(text, i); if (e < 0) return LOSE; if (!lists) return e; i = e; continue; }
    if (isAtom(c)) { while (i < text.length && isAtom(text[i])) i++; if (!lists) return i; continue; }
    i++;
  }
  return null;
}
function stepBackward(text, p, lists) {
  let i = p;
  while (i > 0) {
    const c = text[i - 1];
    if (CLOSERS.has(c)) { const s = groupStart(text, i); if (s < 0) return LOSE; return s; }
    if (PAIRS[c]) return LOSE;
    if (c === '"') { let j = i - 2; while (j >= 0 && !(text[j] === '"' && text[j - 1] !== '\\')) j--; if (j < 0) return LOSE; if (!lists) return j; i = j; continue; }
    if (isAtom(c)) { while (i > 0 && isAtom(text[i - 1])) i--; if (!lists) return i; continue; }
    i--;
  }
  return null;
}

function move(text, p, n, lists) {
  let at = p;
  for (let k = 0; k < Math.abs(n); k++) {
    const r = n > 0 ? stepForward(text, at, lists) : stepBackward(text, at, lists);
    if (r === LOSE) return LOSE;
    if (r === null) return n > 0 ? text.length : 0;
    at = r;
  }
  return at;
}

/** C-M-f. */
export function forwardSexp(text, p, n = 1) {
  const at = move(text, p, n, false);
  return at === LOSE ? { error: n > 0 ? 'No next sexp' : 'No previous sexp', pos: p } : { text, pos: at };
}
/** C-M-b. */
export const backwardSexp = (text, p, n = 1) => forwardSexp(text, p, -n);

/** C-M-k: kills the text from point over `n` sexps. */
export function killSexp(text, p, n = 1) {
  const r = forwardSexp(text, p, n);
  if (r.error) return r;
  const a = Math.min(p, r.pos); const b = Math.max(p, r.pos);
  return { text: text.slice(0, a) + text.slice(b), pos: a, killed: text.slice(a, b), before: n < 0 };
}

/** C-M-@ and C-M-SPC: sets the mark where C-M-f would go, leaving point. */
export function markSexp(text, p, n = 1) {
  const r = forwardSexp(text, p, n);
  return r.error ? r : { text, pos: p, mark: r.pos };
}

/** C-M-n (forward-list) and C-M-p (backward-list): over `n` bracketed groups. */
export function forwardList(text, p, n = 1) {
  const at = move(text, p, n, true);
  return at === LOSE ? { error: n > 0 ? 'No next group' : 'No previous group', pos: p } : { text, pos: at };
}
export const backwardList = (text, p, n = 1) => forwardList(text, p, -n);

/** The offset of the bracket that stands alone, or the first one when `down`, going back from `at`: one that opens (`up`) or closes (`down`); -1 when there is none. */
function scanBack(text, at, down) {
  let depth = 0;
  for (let i = at; i > 0; i--) {
    const c = text[i - 1];
    if (c === '"') { let j = i - 2; while (j >= 0 && !(text[j] === '"' && text[j - 1] !== '\\')) j--; if (j < 0) return -1; i = j + 1; } else if (CLOSERS.has(c)) { if (down) return i - 1; depth++; }
    else if (PAIRS[c]) { if (down) return -1; if (depth === 0) return i - 1; depth--; }
  }
  return -1;
}
function scanOn(text, at, down) {
  let depth = 0;
  for (let i = at; i < text.length; i++) {
    const c = text[i];
    if (c === '"') { const e = stringEnd(text, i); if (e < 0) return -1; i = e - 1; } else if (CLOSERS.has(c)) { if (down) return -1; if (depth === 0) return i; depth--; } else if (PAIRS[c]) { if (down) return i; depth++; }
  }
  return -1;
}

/** C-M-d (down-list): just inside the next opening bracket, or with a negative number inside the closing one before. Going too deep leaves point at the last one reached. */
export function downList(text, p, n = 1) {
  let at = p;
  for (let k = 0; k < Math.abs(n); k++) {
    const i = n > 0 ? scanOn(text, at, true) : scanBack(text, at, true);
    if (i < 0) return { error: 'At bottom level', pos: at };
    at = n > 0 ? i + 1 : i;
  }
  return { text, pos: at };
}

/** C-M-u (backward-up-list): the opening bracket of the group around point, or with a negative number just after the closing one. */
export function backwardUpList(text, p, n = 1) {
  let at = p;
  for (let k = 0; k < Math.abs(n); k++) {
    const i = n > 0 ? scanBack(text, at, false) : scanOn(text, at, false);
    if (i < 0) return { error: 'At top level', pos: at };
    at = n > 0 ? i : i + 1;
  }
  return { text, pos: at };
}
