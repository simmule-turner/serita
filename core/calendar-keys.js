// The Calendar's own keys: the table of them, and where each motion goes. Written from the Emacs manual's chapter on the calendar; the month the cursor is in after
// scrolling is as Emacs showed it to the maintainer. No Emacs source was read.

import { MONTH_NAMES } from './calendar.js';

/** Key to action: `move:UNIT` by a day, week, month or year, `start:UNIT` and `end:UNIT`, `scroll`, and those the Calendar's screen does. A minus sign in front goes earlier. */
export const CALENDAR_KEYS = Object.freeze({
  'C-f': 'move:day', '<right>': 'move:day', 'C-b': '-move:day', '<left>': '-move:day', 'C-n': 'move:week', '<down>': 'move:week', 'C-p': '-move:week', '<up>': '-move:week',
  'M-}': 'move:month', 'M-{': '-move:month', 'C-x ]': 'move:year', 'C-x [': '-move:year',
  'C-a': 'start:week', 'C-e': 'end:week', 'M-a': 'start:month', 'M-e': 'end:month', 'M-<': 'start:year', 'M->': 'end:year',
  '>': 'scroll', '<': '-scroll', 'C-v': 'scroll', 'M-v': '-scroll',
  'g d': 'goto-date', o: 'other-month', '.': 'today', S: 'sun', a: 'holidays', M: 'moon', c: 'agenda', q: 'quit', 'M-x': 'execute-command', '-': 'negative-argument',
});

const utc = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
const lastDay = (y, m) => utc(y, m + 1, 0).getUTCDate();
const parts = (t) => ({ y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() });
/** The first day of the month `k` months after a month. */
const monthFrom = (y, m, k) => parts(utc(y, m + k, 1));

/** Where a motion goes from a date { y, m, d }, `n` times: a month or a year later keeps the day, or takes the last one of a shorter month. */
export function moveDate(at, action, n = 1) {
  const back = action.startsWith('-');
  const [verb, unit] = action.replace(/^-/, '').split(':');
  const k = back ? -n : n;
  if (verb === 'move') {
    if (unit === 'day' || unit === 'week') return parts(utc(at.y, at.m, at.d + k * (unit === 'week' ? 7 : 1)));
    const to = monthFrom(at.y, at.m, k * (unit === 'year' ? 12 : 1));
    return { ...to, d: Math.min(at.d, lastDay(to.y, to.m)) };
  }
  // the start or the end of the unit the date is in counts as the first one, unless the date is there already
  const start = verb === 'start';
  const dow = utc(at.y, at.m, at.d).getUTCDay();
  if (unit === 'week') return parts(utc(at.y, at.m, at.d + (start ? -(dow === 0 ? 7 * n : dow + 7 * (n - 1)) : dow === 6 ? 7 * n : 6 - dow + 7 * (n - 1))));
  if (unit === 'month') {
    const there = start ? at.d === 1 : at.d === lastDay(at.y, at.m);
    const to = monthFrom(at.y, at.m, (start ? -1 : 1) * (there ? n : n - 1));
    return start ? to : { ...to, d: lastDay(to.y, to.m) };
  }
  if (start) return { y: at.y - (at.m === 1 && at.d === 1 ? n : n - 1), m: 1, d: 1 };
  return { y: at.y + (at.m === 12 && at.d === 31 ? n : n - 1), m: 12, d: 31 };
}

/** The date after scrolling to a month: it stays when the month has it, else it is the first of that month. */
export const dateInMonth = (at, y, m) => (at.y === y && at.m === m ? at : { y, m, d: 1 });

/** The month an answer names: March 2027, mar 2027, 3 2027, 3/2027 or 2027-03; without a year it is `year`. Null when it names none. */
export function readMonth(text, year) {
  const t = text.trim().toLowerCase();
  const iso = /^(\d{4})[-/ ](\d{1,2})$/.exec(t);
  const m = iso ? [t, iso[2], iso[1]] : /^([a-z]+|\d{1,2})\.?(?:[-/, ]+(\d{4}))?$/.exec(t);
  if (!m) return null;
  const month = /\d/.test(m[1]) ? Number(m[1]) : m[1].length < 3 ? 0 : MONTH_NAMES.findIndex((n) => n.toLowerCase().startsWith(m[1])) + 1;
  return month >= 1 && month <= 12 ? { y: m[2] ? Number(m[2]) : year, m: month } : null;
}

/** The keys of the panel under the Calendar, for a finger: rows of { key, label }; `run` is a command of the app that has no key of its own. */
export const CALENDAR_PAD = Object.freeze([[
  [{ key: 'C-b', label: '‹ day' }, { key: 'C-f', label: 'day ›' }, { key: 'C-p', label: '‹ week' }, { key: 'C-n', label: 'week ›' }],
  [{ key: 'C-x [', label: '‹ year' }, { key: 'C-x ]', label: 'year ›' }, { key: 'g d', label: 'date…' }, { key: 'o', label: 'month…' }],
  [{ key: 'S', label: 'sun' }, { key: 'M-x', label: 'sun month', run: 'sunrise-sunset-month' }, { key: 'a', label: 'holidays' }, { key: 'M', label: 'moon' }, { key: 'M-x', label: 'other…' }],
]]);
