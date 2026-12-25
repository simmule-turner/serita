// org-clone-subtree-with-time-shift: copies the subtree N times, each copy's time stamps moved on by SHIFT more than the last one's, as Emacs 30.1 does it
// (conformance round 0.1.215; written from the Org manual and those results, no Emacs or Org source was read).

import { splitLines } from './parse.js';
import { analyze } from './outline.js';
import { propertiesOf, setProperty } from './properties.js';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const STAMP = /([<[])(\d{4})-(\d\d)-(\d\d)( [^\s\d>\]+.-][^\s>\]]*)?([^>\]]*)([>\]])/g;
const REPEATER = /\s[.+]?\+\d+[hdwmy](?:\/\d+[hdwmy])?/;
const two = (n) => String(n).padStart(2, '0');
const join = (lines) => lines.map((l) => l.text + l.eol).join('');

/** Reads SHIFT as Org does: an optional sign, a number and h, d, w, m or y ("+1w", "2d"); null for nothing to shift by. */
export function parseShift(text) {
  const t = String(text ?? '').trim();
  if (t === '') return null;
  const m = /^([-+]?)(\d+)([hdwmy])$/.exec(t);
  if (!m) throw new Error('Invalid time shift specification');
  return { n: Number(m[2]) * (m[1] === '-' ? -1 : 1), unit: m[3] };
}

const move = (y, mo, d, shift) => {
  if (shift.unit === 'y') return new Date(Date.UTC(y + shift.n, mo - 1, d));
  if (shift.unit === 'm') return new Date(Date.UTC(y, mo - 1 + shift.n, d)); // a day past the month's end goes into the next month, as Emacs does
  return new Date(Date.UTC(y, mo - 1, d + shift.n * (shift.unit === 'w' ? 7 : shift.unit === 'h' ? 0 : 1)));
};

/** The text with every time stamp moved by `shift` (null leaves the dates) and, unless `keepRepeaters`, its repeaters taken away. */
export function shiftStamps(text, shift, keepRepeaters) {
  return text.replace(STAMP, (all, open, y, mo, d, dow, rest, close) => {
    const date = shift ? move(+y, +mo, +d, shift) : new Date(Date.UTC(+y, +mo - 1, +d));
    const name = dow !== undefined ? ` ${DAYS[date.getUTCDay()]}` : '';
    const r = keepRepeaters ? rest : rest.replace(REPEATER, '');
    return `${open}${date.getUTCFullYear()}-${two(date.getUTCMonth() + 1)}-${two(date.getUTCDate())}${name}${r}${close}`;
  });
}

/**
 * Clones the subtree at `line` `n` times; clone k has its time stamps k times `shift` later, and sits after the subtree. A subtree with a repeater gets one clone more:
 * the repeater goes from the original and from every clone but the last, which carries it on. Every clone of a subtree that has an ID gets a new one from `newId`; the original keeps its own, so links to it still work, except when it has a repeater (conformance 0.1.215 and 0.1.257 clone).
 * @returns {{ text: string, line: number }}
 */
export function cloneSubtree(text, line, n, shift, { newId }) {
  const a = analyze(text);
  const h = [...a.heads].reverse().find((x) => x.line <= line);
  if (!h) throw new Error('Not at a heading');
  if (!Number.isInteger(n) || n < 1) throw new Error('Number of clones to produce must be at least 1');
  const lines = splitLines(text);
  const sub = lines.slice(h.line, h.end);
  const body = join(sub);
  // with no shift the copies are the text as it is, repeaters and all (conformance 0.1.258 clone)
  const repeats = shift !== null && [...body.matchAll(STAMP)].some((m) => REPEATER.test(m[6]));
  const count = repeats ? n + 1 : n;
  const hasId = sub.some((_, i) => analyze(body).heads.some((x) => x.line === i && propertiesOf(body, i).some(([k]) => k.toUpperCase() === 'ID')));
  const withId = (t) => {
    if (!hasId) return t;
    let out = t;
    for (const x of analyze(t).heads) if (propertiesOf(out, x.line).some(([k]) => k.toUpperCase() === 'ID')) out = setProperty(out, x.line, 'ID', newId()).text;
    return out;
  };
  // the clock lines, and a drawer they leave empty, stay with the original
  const noClocks = (t) => t.replace(/^[ \t]*CLOCK:.*(?:\n|$)/gm, '').replace(/^[ \t]*:(?!END:)[-\w]+:[ \t]*\n[ \t]*:END:[ \t]*(?:\n|$)/gim, '');
  const copies = [];
  for (let k = 0; k <= count; k++) { const t = shiftStamps(body, k === 0 ? null : shift && { ...shift, n: shift.n * k }, shift === null || (repeats && k === count)); copies.push(k === 0 && !repeats ? t : withId(k === 0 ? t : noClocks(t))); }
  const before = lines.slice(0, h.line);
  const after = lines.slice(h.end);
  if (after.length === 0 && sub.at(-1).eol === '') sub[sub.length - 1] = { ...sub.at(-1), eol: '\n' };
  const out = [...before, ...splitLines(copies.map((c) => (c.endsWith('\n') ? c : c + '\n')).join('')), ...after];
  return { text: join(out), line: h.line };
}
