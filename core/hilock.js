// Hi Lock (M-s h): the patterns a person asked to keep highlighted, and where they match. No DOM here.
// Written from the Emacs manual, "Interactive Highlighting", and results recorded from Emacs 30.1 (conformance 0.1.261); no Emacs source was read.

import { emacsRegexp, hasUpper } from './regexp.js';

/** The faces with a background, in the order they are offered. The bold and colored ones are left out: the text area draws its letters in one weight and color. */
export const HI_FACES = Object.freeze(['hi-yellow', 'hi-pink', 'hi-green', 'hi-blue', 'hi-salmon', 'hi-aquamarine']);

/** The face offered next: the first one no pattern has, else the first. */
export const nextFace = (patterns) => HI_FACES.find((f) => !patterns.some((p) => p.face === f)) ?? HI_FACES[0];

/** A pattern as it is kept. `lines` takes the whole line of a match. Throws the message of a regexp that cannot be read. */
export function hiPattern(regexp, { face, fold = !hasUpper(regexp), lines = false, name = regexp }) {
  emacsRegexp(regexp, fold);
  return { regexp, face, fold, lines, name };
}

/** highlight-phrase: spaces match any run of white space, and a word's first letter, when it is small, matches a capital too. */
export const phraseRegexp = (phrase) => phrase.replace(/(^|\s)([a-z])/g, (_, s, c) => `${s}[${c}${c.toUpperCase()}]`).replace(/\s+/g, '[ \t\n]+');

/** The symbol at an offset, or the one that ends there: its text, or null. */
export function symbolAt(text, at) {
  const part = /[\p{L}\p{N}_+\-*/=<>&%$!?~]/u;
  let a = at; let z = at;
  while (a > 0 && part.test(text[a - 1])) a--;
  while (z < text.length && part.test(text[z])) z++;
  return a === z ? null : text.slice(a, z);
}

/** Where the patterns match: { from, to, face } in order, none over another; the pattern asked for last is on top. */
export function hiRanges(text, patterns) {
  const out = [];
  for (const p of [...patterns].reverse()) {
    const re = emacsRegexp(p.regexp, p.fold);
    for (let m = re.exec(text); m; m = re.exec(text)) {
      if (m[0] === '') { re.lastIndex++; if (re.lastIndex > text.length) break; continue; }
      let from = m.index; let to = m.index + m[0].length;
      if (p.lines) { from = text.lastIndexOf('\n', from - 1) + 1; const e = text.indexOf('\n', to); to = e < 0 ? text.length : e; re.lastIndex = Math.max(to, re.lastIndex); }
      out.push({ from, to, face: p.face });
    }
  }
  const flat = [];
  for (const r of out) { // cut away what a later pattern already covers
    let parts = [r];
    if (patterns.length > 1) for (const f of flat) parts = parts.flatMap((x) => (f.to <= x.from || f.from >= x.to ? [x] : [{ ...x, to: f.from }, { ...x, from: f.to }].filter((y) => y.from < y.to)));
    flat.push(...parts);
  }
  return flat.sort((x, y) => x.from - y.from);
}
