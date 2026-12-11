// M-/ (dabbrev-expand) and C-M-/ (dabbrev-completion): complete the word before point from the words of the text.
// Matches what Emacs 30.1 does in an Org buffer, observed by running it; no Emacs source was read. The search covers the text it is in
// and then the other open tabs, the one visited last first, each from its start, as Emacs reads its other buffers.
// The word before point is made of letters, digits, - and _ ; after a space or other punctuation it is the word before it together with what follows.
// Candidates come nearest first backward from the word, then forward from point, each only once. The case of the typed word decides the case of
// the result: all lowercase gives lowercase, a capital first letter capitalizes, all capitals gives capitals.

const WORD = /[\p{L}\p{N}_-]/u;
const isWord = (c) => c !== undefined && WORD.test(c);

/** Where the word to expand starts, or p when the word is empty. */
export function abbrevStart(text, p) {
  let i = p;
  while (i > 0 && isWord(text[i - 1])) i--;
  if (i < p) return i;
  // after a space: the word before it and the space belong to the abbreviation
  let j = p;
  while (j > 0 && !isWord(text[j - 1]) && text[j - 1] !== '\n') j--;
  if (j === p || j === 0 || !isWord(text[j - 1])) return p;
  while (j > 0 && isWord(text[j - 1])) j--;
  return j;
}

/** The expansions of `abbrev` in the text: backward from `start` (nearest first), then forward from `from`; each once. */
export function candidates(text, abbrev, start, from, others = []) {
  if (abbrev === '') return [];
  const low = text.toLowerCase(), a = abbrev.toLowerCase();
  const found = [];
  const grab = (i) => {
    if (isWord(text[i - 1]) && isWord(a[0])) return null;
    let j = i + a.length;
    if (!isWord(text[j])) return null;
    while (isWord(text[j])) j++;
    return text.slice(i, j);
  };
  const back = [];
  for (let i = low.indexOf(a); i !== -1 && i < start; i = low.indexOf(a, i + 1)) { const w = grab(i); if (w !== null) back.push(w); }
  const fwd = [];
  for (let i = low.indexOf(a, from); i !== -1; i = low.indexOf(a, i + 1)) { const w = grab(i); if (w !== null) fwd.push(w); }
  // the other buffers, the one visited last first, each from its start
  const rest = [];
  for (const other of others) {
    const lo = other.toLowerCase();
    for (let i = lo.indexOf(a); i !== -1; i = lo.indexOf(a, i + 1)) {
      if (isWord(other[i - 1]) && isWord(a[0])) continue;
      let j = i + a.length;
      if (!isWord(other[j])) continue;
      while (isWord(other[j])) j++;
      rest.push(other.slice(i, j));
    }
  }
  for (const w of [...back.reverse(), ...fwd, ...rest]) if (!found.includes(w)) found.push(w);
  return found;
}

/** The expansion in the case of the abbreviation. */
export function caseOf(abbrev, word) {
  if (/\p{Lu}/u.test(abbrev)) {
    if (abbrev.length > 1 && abbrev === abbrev.toUpperCase()) return word.toUpperCase();
    if (/^\p{Lu}[^\p{Lu}]*$/u.test(abbrev)) return word[0].toUpperCase() + word.slice(1).toLowerCase();
    return word;
  }
  return word.toLowerCase();
}

const quote = (s) => `‘${s}’`;

/**
 * M-/. `state` is what the previous M-/ returned (when it was the last command), to go on to the next candidate.
 * @returns {{ text: string, pos: number, state: object } | { error: string, text?: string, pos?: number }}
 */
export function expand(text, p, state = null, others = []) {
  let st = state;
  if (!st) {
    const start = abbrevStart(text, p);
    const abbrev = text.slice(start, p);
    const cands = candidates(text, abbrev, start, p, others);
    if (!cands.length) return { error: `No dynamic expansion for ${quote(abbrev)} found` };
    st = { start, abbrev, cands, i: -1, end: p };
  }
  const i = st.i + 1;
  const base = text.slice(0, st.start) + st.abbrev + text.slice(st.end);
  if (i >= st.cands.length) return { error: `No further dynamic expansion for ${quote(st.abbrev)} found`, text: base, pos: st.start + st.abbrev.length };
  const word = caseOf(st.abbrev, st.cands[i]);
  return { text: text.slice(0, st.start) + word + text.slice(st.end), pos: st.start + word.length, state: { ...st, i, end: st.start + word.length } };
}

/** C-M-/: completes to what all the candidates of this text share; the other tabs are not read. */
export function complete(text, p) {
  const start = abbrevStart(text, p);
  const abbrev = text.slice(start, p);
  const cands = candidates(text, abbrev, start, p);
  if (!cands.length) return { error: `No dynamic expansion for "${abbrev}" found in this-buffer` };
  let common = cands[0];
  for (const w of cands.slice(1)) {
    let k = 0;
    while (k < common.length && k < w.length && common[k].toLowerCase() === w[k].toLowerCase()) k++;
    common = common.slice(0, k);
  }
  const word = caseOf(abbrev, common);
  if (word.length <= abbrev.length) return { text, pos: p };
  return { text: text.slice(0, start) + word + text.slice(p), pos: start + word.length };
}
