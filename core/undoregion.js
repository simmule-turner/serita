// Undo in the region (C-u C-/, and C-/ while the region is active): the newest change that lies in the region is taken back, and the changes made since stay as they are.
// Written from the Emacs manual ("Undo") and answers recorded from Emacs 30.1 (conformance 0.1.263 undo-region, 0.1.268 undo-region); no Emacs source was read.

import { diff } from './outline.js';

/**
 * Lines put in or taken out next to a line that begins the same way can be told as a change a few characters further on: "** A\n" before "* B" as "* A\n*".
 * The change starts where a line does when it can.
 */
function atLineStart(d, before) {
  const s = d.from === d.to ? d.insert : d.insert === '' ? before.slice(d.from, d.to) : '';
  if (!s.includes('\n')) return d;
  let n = 0;
  while (d.from - n > 0 && before[d.from - n - 1] !== '\n') { n++; if (before[d.from - n] !== s[s.length - 1 - ((n - 1) % s.length)]) return d; }
  if (n === 0) return d;
  const from = d.from - n;
  return d.insert === '' ? { from, to: from + s.length, insert: '' } : { from, to: from, insert: before.slice(from, d.from) + s.slice(0, s.length - n) };
}

/** What a step changed: [{ from, to, insert }] in the text before it, from the start. When it only put text in or took text out on each of several lines, as the rectangle commands do, each line is a change of its own. */
function changes(before, after) {
  const d = atLineStart(diff(before, after), before);
  const old = before.slice(d.from, d.to).split('\n'); const now = d.insert.split('\n');
  if (old.length === 1 || old.length !== now.length) return [d];
  const out = [];
  let at = d.from;
  old.forEach((o, i) => { if (o !== now[i]) { const x = diff(o, now[i]); out.push({ from: at + x.from, to: at + x.to, insert: x.insert }); } at += o.length + 1; });
  return out.every((x) => x.from === x.to || x.insert === '') ? out : [d]; // lines that moved or changed otherwise stay one change, so half of a command is never undone
}

/** Where a place in a text is after a change: one inside what was replaced goes to its start, or its end; text put in at the place itself pushes it on, unless it is the `end` of something. */
function past(p, d, end) {
  const grown = d.insert.length - (d.to - d.from);
  if (d.from === d.to) return p > d.from || (p === d.from && !end) ? p + grown : p;
  return p <= d.from ? p : p >= d.to ? p + grown : end ? d.from + d.insert.length : d.from;
}
const pastAll = (p, ds, end) => ds.reduceRight((q, d) => past(q, d, end), p);

/**
 * The change to take back. `texts` holds the text before each step and the present one last; steps from `below` on are not looked at.
 * `undone` says which steps an undo in the same row took back: step to { by, start }, the step that did it and where the text came back.
 * `cursorOf(before, after)` gives the cursor when a step began, or { after } with the cursor in the text after it; the cursor goes back there.
 * @returns {{ text: string, step: number, at: number, edits: { from: number, to: number, insert: string }[] } | null} the new text, the step taken back, the cursor, and the edits of the present text that do it
 */
export function undoInRegion(texts, from, to, { below = texts.length - 1, undone = new Map(), cursorOf = () => undefined } = {}) {
  const now = texts[texts.length - 1];
  const later = []; // the changes of the steps after the one that is looked at, by step
  for (let i = texts.length - 2; i >= 0; i--) {
    const ds = changes(texts[i], texts[i + 1]);
    if (i < below && ds.length && texts[i] !== texts[i + 1]) {
      const edits = [];
      let grown = 0;
      for (const d of ds) {
        let a = d.from + grown; let b = a + d.insert.length; let whole = true; let inside = false;
        grown += d.insert.length - (d.to - d.from);
        for (let k = i + 1; k < texts.length - 1 && whole; k++) {
          const back = undone.get(k);
          const out = back && later[k].find((x) => x.from <= a && b <= x.to);
          if (out) { const size = b - a; a = back.start + a - out.from; b = a + size; k = back.by; inside = true; continue; } // taken out and brought back since
          const hit = later[k].find((x) => (a === b ? x.from < a && a < x.to : x.from < b && x.to > a));
          if (hit) whole = false; // a later change went into this one
          const point = a === b; const na = pastAll(a, later[k], false);
          b = point ? na : Math.max(na, pastAll(b, later[k], true)); a = na;
        }
        if (whole && (inside || (a >= from && b <= to))) edits.push({ from: a, to: b, insert: texts[i].slice(d.from, d.to), d });
      }
      if (edits.length) {
        let text = now;
        for (const e of [...edits].reverse()) text = text.slice(0, e.from) + e.insert + text.slice(e.to);
        return { text, step: i, at: cursorAfter(edits, cursorOf(texts[i], texts[i + 1]), ds, later, i, texts.length - 1), edits: edits.map(({ d, ...e }) => e) };
      }
      // a command that began in the region and changed the text away from its cursor: only the cursor goes back
      const c = undone.has(i) ? undefined : cursorOf(texts[i], texts[i + 1]);
      if (typeof c === 'number' && ds.every((d) => c < d.from || c > d.to)) {
        let p = pastAll(c, ds, false);
        for (let k = i + 1; k < texts.length - 1; k++) p = pastAll(p, later[k], true);
        if (p >= from && p <= to) return { text: now, step: i, at: p, edits: [] };
      }
    }
    later[i] = ds;
  }
  return null;
}

/** Where the cursor goes: to where it was when the step began. */
function cursorAfter(edits, c, ds, later, step, end) {
  const [first] = edits;
  if (c === undefined) return edits[edits.length - 1].from + edits[edits.length - 1].insert.length;
  const inside = typeof c === 'number' ? edits.find((e) => c >= e.d.from && c <= e.d.to) : null;
  if (inside) return inside.from + c - inside.d.from;
  let p = typeof c === 'number' ? pastAll(c, ds, false) : c.after;
  for (let k = step + 1; k < end; k++) p = pastAll(p, later[k], true);
  return p <= first.from ? p : pastAll(p, edits, true);
}
