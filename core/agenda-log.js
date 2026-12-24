// The agenda's log mode: what was closed, clocked and changed state on each day, read from the lines of an entry.
// Written from the Org manual's description and results recorded from Emacs 30.1 (conformance 0.1.244); no Emacs or Org source was read.

import { fromMinutes } from './duration.js';

const STAMP = String.raw`\[(\d{4})-(\d\d)-(\d\d)(?: [^\]\d]*)?(?: ?(\d{1,2}):(\d\d))?\]`;
const CLOSED = new RegExp(`CLOSED:[ \\t]*${STAMP}`);
const CLOCK = new RegExp(`^[ \\t]*CLOCK:[ \\t]*${STAMP}--${STAMP}`);
const STATE = new RegExp(`^[ \\t]*- State "([^"]*)"[ \\t]+from.*?${STAMP}`);
const two = (n) => String(n).padStart(2, '0');
const at = (m, i) => ({ date: new Date(Date.UTC(+m[i], +m[i + 1] - 1, +m[i + 2])), time: m[i + 3] === undefined ? null : `${two(+m[i + 3])}:${m[i + 4]}` });
const minutesOf = (p) => { const [h, m] = p.time.split(':').map(Number); return p.date.getTime() / 60000 + h * 60 + m; };

/** The items log mode shows and whether it shows nothing else, from the value it was turned on with: t, only, clockcheck, or a list of items. */
export function logSpec(value, rules) {
  if (!value) return null;
  const items = Array.isArray(value) ? value : value === 'clockcheck' ? ['clock'] : rules['org-agenda-log-mode-items'];
  if (!items.length) throw new Error('‘org-agenda-log-mode-items’ is empty');
  return { items, only: value === 'only' || value === 'clockcheck', notes: rules['org-agenda-log-mode-add-notes'] };
}

/**
 * The log entries in the lines of a heading (without its subheadings), in their order there.
 * @param {string[]} lines
 * @param {{ items: string[], notes: boolean }} log
 * @returns {{ kind: string, date: Date, time: string|null, until: string|null, label: string, exact: any, note: string }[]}
 */
export function logEntries(lines, { items, notes }) {
  const out = [];
  const text = (line) => (notes && line !== undefined ? line.trim() : '');
  lines.forEach((line, i) => {
    let m;
    if (items.includes('closed') && (m = CLOSED.exec(line))) out.push({ kind: 'closed', ...at(m, 1), until: null, label: 'Closed:', note: '' });
    if (items.includes('clock') && (m = CLOCK.exec(line))) {
      const a = at(m, 1), b = at(m, 6);
      const note = /^[ \t]*- +(.*)/.exec(lines[i + 1] ?? '');
      if (a.time && b.time) out.push({ kind: 'clock', ...a, until: b.time, label: `Clocked:   (${fromMinutes(minutesOf(b) - minutesOf(a), 'h:mm')})`, exact: 'raw', note: note && !/^(?:State "|Note taken on )/.test(note[1]) ? text(note[1]) : '' });
    }
    if (items.includes('state') && (m = STATE.exec(line))) out.push({ kind: 'state', ...at(m, 2), until: null, label: `State:     (${m[1]})`, exact: 'raw', note: /\\\\[ \t]*$/.test(line) ? text(lines[i + 1]) : '' });
  });
  return out;
}
