// Three-way line merge for the save-conflict prompt (keep mine, keep theirs, merge).
// base is the last synced copy, mine is the local text, theirs is what is on the server now.
// Changes in different places merge on their own; a place both sides changed differently
// comes back as a conflict for the user to settle.

import { splitLines } from '../../core/parse.js';

/** Largest line-count product the matcher will take on before asking the user to pick a side. */
export const MAX_CELLS = 25_000_000;

/**
 * @typedef {{ type: 'text', lines: string[] }
 *   | { type: 'conflict', base: string[], mine: string[], theirs: string[] }} Segment
 */

const toLines = (t) => splitLines(t).map((l) => l.text + l.eol);
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * Longest common subsequence of two line arrays, as a map from index in a to index in b (or -1).
 * @param {string[]} a
 * @param {string[]} b
 * @returns {Int32Array}
 */
function match(a, b) {
  const out = new Int32Array(a.length).fill(-1);
  let lo = 0;
  while (lo < a.length && lo < b.length && a[lo] === b[lo]) { out[lo] = lo; lo++; }
  let ea = a.length;
  let eb = b.length;
  while (ea > lo && eb > lo && a[ea - 1] === b[eb - 1]) { ea--; eb--; out[ea] = eb; }
  const n = ea - lo;
  const m = eb - lo;
  if (n === 0 || m === 0) return out;
  if (n * m > MAX_CELLS) throw new RangeError('the two versions differ too much to merge by lines');
  const w = m + 1;
  const t = new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      t[i * w + j] = a[lo + i] === b[lo + j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
    }
  }
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[lo + i] === b[lo + j]) { out[lo + i] = lo + j; i++; j++; }
    else if (t[(i + 1) * w + j] >= t[i * w + j + 1]) i++;
    else j++;
  }
  return out;
}

/**
 * @param {string} base
 * @param {string} mine
 * @param {string} theirs
 * @returns {{ segments: Segment[], clean: boolean, text?: string }}
 */
export function merge3(base, mine, theirs) {
  const B = toLines(base);
  const M = toLines(mine);
  const T = toLines(theirs);
  const bm = match(B, M);
  const bt = match(B, T);

  // Anchors: base lines that survive unchanged in both versions.
  const anchors = [];
  for (let i = 0; i < B.length; i++) if (bm[i] >= 0 && bt[i] >= 0) anchors.push([i, bm[i], bt[i]]);
  anchors.push([B.length, M.length, T.length]);

  /** @type {Segment[]} */
  const segments = [];
  const pushText = (lines) => {
    if (!lines.length) return;
    const last = segments[segments.length - 1];
    if (last?.type === 'text') last.lines.push(...lines);
    else segments.push({ type: 'text', lines: [...lines] });
  };

  let pb = 0;
  let pm = 0;
  let pt = 0;
  for (const [ab, am, at] of anchors) {
    const b = B.slice(pb, ab);
    const m = M.slice(pm, am);
    const t = T.slice(pt, at);
    if (same(m, b)) pushText(t);
    else if (same(t, b) || same(m, t)) pushText(m);
    else segments.push({ type: 'conflict', base: b, mine: m, theirs: t });
    if (ab < B.length) pushText([B[ab]]);
    pb = ab + 1; pm = am + 1; pt = at + 1;
  }

  const clean = segments.every((s) => s.type === 'text');
  return clean
    ? { segments, clean, text: segments.map((s) => s.lines.join('')).join('') }
    : { segments, clean };
}

/**
 * Settle every conflict and return the text.
 * @param {Segment[]} segments
 * @param {(index: number, c: Extract<Segment, { type: 'conflict' }>) => 'mine' | 'theirs' | 'both'} pick
 * @returns {string}
 */
export function resolve(segments, pick) {
  let k = 0;
  return segments.map((s) => {
    if (s.type === 'text') return s.lines.join('');
    const choice = pick(k++, s);
    if (choice === 'mine') return s.mine.join('');
    if (choice === 'theirs') return s.theirs.join('');
    return s.mine.join('') + s.theirs.join('');
  }).join('');
}

/**
 * Every difference between the three texts, for a merge where each one is settled by a person.
 * A `change` is a place where the texts differ: `kind` says who changed it ('mine' only, 'theirs' only, or 'conflict' for both, differently);
 * `line` is its first line (one-based) in `mine`. What is the same everywhere is a `text` segment.
 * @param {string} base
 * @param {string} mine
 * @param {string} theirs
 * @returns {({ type: 'text', lines: string[] } | { type: 'change', kind: 'mine' | 'theirs' | 'conflict', base: string[], mine: string[], theirs: string[], line: number })[]}
 */
export function differences(base, mine, theirs) {
  const B = toLines(base);
  const M = toLines(mine);
  const T = toLines(theirs);
  const bm = match(B, M);
  const bt = match(B, T);
  const anchors = [];
  for (let i = 0; i < B.length; i++) if (bm[i] >= 0 && bt[i] >= 0) anchors.push([i, bm[i], bt[i]]);
  anchors.push([B.length, M.length, T.length]);
  const out = [];
  const same_ = (lines) => {
    if (!lines.length) return;
    const last = out[out.length - 1];
    if (last?.type === 'text') last.lines.push(...lines);
    else out.push({ type: 'text', lines: [...lines] });
  };
  let pb = 0;
  let pm = 0;
  let pt = 0;
  for (const [ab, am, at] of anchors) {
    const b = B.slice(pb, ab);
    const m = M.slice(pm, am);
    const t = T.slice(pt, at);
    if (same(m, t)) same_(m);
    else out.push({ type: 'change', kind: same(m, b) ? 'theirs' : same(t, b) ? 'mine' : 'conflict', base: b, mine: m, theirs: t, line: pm + 1 });
    if (ab < B.length) same_([B[ab]]);
    pb = ab + 1; pm = am + 1; pt = at + 1;
  }
  return out;
}

/** What each difference starts as in the merge sheet: a conflict keeps mine, a change by one side is kept. */
export const defaultPick = (c) => (c.kind === 'theirs' ? { mine: false, theirs: true } : c.kind === 'mine' ? { mine: true, theirs: false } : { mine: true, theirs: false });

/**
 * The text of a merge. `pick(i, change)` says for the i-th difference which sides are in the result ({ mine, theirs }): in a change by one side
 * that side is either in or left out (the text before it stays); in a conflict mine, theirs, both (mine first) or neither (the text before both).
 */
export function compose(segments, pick) {
  let k = 0;
  return segments.map((s) => {
    if (s.type === 'text') return s.lines.join('');
    const p = pick(k++, s);
    if (s.kind === 'theirs') return (p.theirs ? s.theirs : s.base).join('');
    if (s.kind === 'mine') return (p.mine ? s.mine : s.base).join('');
    if (p.mine && p.theirs) return s.mine.join('') + s.theirs.join('');
    return (p.mine ? s.mine : p.theirs ? s.theirs : s.base).join('');
  }).join('');
}
