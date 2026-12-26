// What the Text view shows: the document with folded lines left out and "..." after a heading that
// hides something. The text itself never changes; these functions map between the shown text and
// the real text, so an edit made in the view lands in the right place.

import { splitLines } from './parse.js';

/**
 * @param {string} text
 * @param {Set<number>} hidden   line numbers to leave out
 * @param {Set<number>} dots     line numbers that get "..." after them
 * @param {{ hideStars?: boolean, indent?: boolean }} [o]  hideStars shows all but the last leading star as a space (same length);
 *   cuts (a Map from a line to ranges of its text) leaves out part of a line and puts one character in its place, as a shrunk table column has it;
 *   indent (org-indent-mode) puts two columns per level before each line, text under a heading lining up with the heading's text, and hides the stars
 */
export function project(text, hidden, dots, { hideStars = false, indent = false, cuts = null } = {}) {
  const segs = [];
  let value = '';
  let full = 0;
  let level = 0;
  splitLines(text).forEach((l, line) => {
    const star = /^\*+(?= )/.exec(l.text);
    if (star) level = star[0].length;
    if (!hidden.has(line)) {
      const pre = !indent ? '' : ' '.repeat(star ? star[0].length - 1 : level * 2);
      const shown = hideStars || indent ? l.text.replace(/^\*+(?= )/, (m) => ' '.repeat(m.length - 1) + '*') : l.text;
      const mark = dots.has(line) ? '...' : '';
      const gone = cuts?.get(line);
      if (gone) {
        let at = 0;
        value += pre;
        gone.forEach(([a, b, sign], i) => {
          segs.push({ line, pv: value.length - (i === 0 ? pre.length : 0), pre: i === 0 ? pre.length : 0, full: full + at, textLen: a - at, dots: 1, cut: true });
          value += shown.slice(at, a) + sign;
          at = b;
        });
        segs.push({ line, pv: value.length, pre: 0, full: full + at, textLen: l.text.length - at, dots: mark.length });
        value += shown.slice(at) + mark + l.eol;
      } else {
        segs.push({ line, pv: value.length, pre: pre.length, full, textLen: l.text.length, dots: mark.length });
        value += pre + shown + mark + l.eol;
      }
    }
    full += l.text.length + l.eol.length;
  });
  return { value, segs, size: full, open: /\n$/.test(value) };
}

function segAt(segs, key, p) {
  let lo = 0;
  let hi = segs.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (segs[mid][key] <= p) { found = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return found < 0 ? null : segs[found];
}

/** An offset in the shown text to the same place in the real text. Inside "..." it is the end of the heading's text. */
export function toFull({ segs, size, open }, p) {
  const s = segAt(segs, 'pv', p);
  if (!s) return 0;
  const off = p - s.pv - s.pre;
  if (off < 0) return s.full;
  if (off <= s.textLen) return s.full + off;
  if (off <= s.textLen + s.dots) return s.full + s.textLen;
  if (open && s.dots && !s.cut && s === segs.at(-1)) return size; // after the line break of a folded last line: the end of the text, past what is hidden (conformance 0.1.262 t02091, t02104)
  return s.full + off - s.dots;
}

/**
 * Where an edit of the shown text from `from` to `to` ends in the real text. One that takes a line's text and its whole "..." away takes away what is hidden too,
 * as a region over folded text does in Emacs.
 */
export function editEnd(proj, from, to) {
  const s = segAt(proj.segs, 'pv', to);
  if (!s || s.cut || !s.dots || to !== s.pv + s.pre + s.textLen + s.dots || from >= s.pv + s.pre + s.textLen) return toFull(proj, to);
  const next = proj.segs[proj.segs.indexOf(s) + 1];
  return next ? next.full - 1 : proj.size - (proj.open ? 1 : 0);
}

/** An offset in the real text to the shown text. A place inside folded text becomes the end of the heading above it. */
export function toShown({ value, segs, size, open }, f) {
  if (open && f === size) return value.length;
  const s = segAt(segs, 'full', f);
  return s ? s.pv + s.pre + Math.min(f - s.full, s.textLen + (s.dots === 0 ? 1 : 0)) : 0; // the line after the last line break is empty and has no segment: the place after the break is the end of the shown text
}

/** The line number (in the real text) at a place in the shown text. */
export function lineAt({ segs }, p) {
  return segAt(segs, 'pv', p)?.line ?? 0;
}

/** Whether an edit takes away the sign of a shrunk column and nothing else: the text behind it cannot be seen, so the column opens instead. */
export const touchedCut = ({ segs }, from, to) => segs.some((s) => s.cut && from === s.pv + s.pre + s.textLen && to === from + 1);

/**
 * If an edit of the shown text touches a "..." (or the line break after it) or adds text right before it, the heading it belongs to.
 * Such an edit opens the fold first, so nothing is changed in text the person cannot see.
 */
export function touchedFold({ segs }, from, to, insert) {
  for (const s of segs) {
    if (s.dots === 0 || s.cut) continue;
    const a = s.pv + s.pre + s.textLen;
    if ((from < a + s.dots + 1 && to > a) || (insert !== '' && from >= a && from <= a + s.dots)) return s.line;
  }
  return null;
}
