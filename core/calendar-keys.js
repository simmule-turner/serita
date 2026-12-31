// The Calendar's own keys: the table of them, and where each motion goes. Written from the Emacs manual's chapter on the calendar; where the
// cursor lands is as Emacs showed it to the maintainer (conformance 0.1.273). No Emacs source was read.

/** Key to action: `move:UNIT` by a day, week, month or year, `start:UNIT` and `end:UNIT`, `scroll` by a month or `scroll:3` by three, and those the Calendar's screen does. A minus sign in front goes earlier. */
export const CALENDAR_KEYS = Object.freeze({
  'C-f': 'move:day', '<right>': 'move:day', 'C-b': '-move:day', '<left>': '-move:day', 'C-n': 'move:week', '<down>': 'move:week', 'C-p': '-move:week', '<up>': '-move:week',
  'M-}': 'move:month', 'M-{': '-move:month', 'C-x ]': 'move:year', 'C-x [': '-move:year',
  'C-a': 'start:week', 'C-e': 'end:week', 'M-a': 'start:month', 'M-e': 'end:month', 'M-<': 'start:year', 'M->': 'end:year',
  '>': 'scroll', '<': '-scroll', 'C-x >': 'scroll', 'C-x <': '-scroll', 'C-v': 'scroll:3', 'M-v': '-scroll:3', '<next>': 'scroll:3', '<prior>': '-scroll:3', 'C-c C-l': 'redraw', 'C-l': 'redraw',
  'g d': 'goto-date', 'g D': 'goto-day-of-year', 'g w': 'goto-iso-week', 'g c': 'goto-iso-date', o: 'other-month', 'p d': 'say-day-of-year', 'p c': 'say-iso-date', '.': 'today', S: 'sun', a: 'holidays', h: 'holiday-here', x: 'mark-holidays', M: 'moon',
  d: 'diary-view', m: 'mark-diary', s: 'diary-file', u: 'unmark',
  'i d': 'insert:day', 'i w': 'insert:weekly', 'i m': 'insert:monthly', 'i y': 'insert:yearly', 'i a': 'insert:anniversary', 'i b': 'insert:block', 'i c': 'insert:cyclic',
  c: 'agenda', q: 'quit', 'C-SPC': 'set-mark', 'C-@': 'set-mark', 'C-x C-x': 'exchange-mark', 'M-=': 'count-days', 'M-x': 'execute-command', '-': 'negative-argument',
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

/** The date after going to a month: it stays when the month has it, else it is today when the month has that, else the first. */
export const dateInMonth = (at, y, m, today = null) => [at, today].find((x) => x && x.y === y && x.m === m) ?? { y, m, d: 1 };

const dayNumber = ({ y, m, d }) => Date.UTC(y, m - 1, d) / 86400000;
/** The days from one date to another, both counted. */
export const daysBetween = (a, b) => Math.abs(dayNumber(a) - dayNumber(b)) + 1;
export const daysIn = (y, m = null) => (m === null ? (lastDay(y, 2) === 29 ? 366 : 365) : lastDay(y, m));
/** The date with a number in its year; a negative number counts from the end (-1 is December 31). */
export const dayOfYear = (y, n) => parts(utc(y, 1, n < 0 ? daysIn(y) + n + 1 : n));
/** The ISO week a date is in: { y, week, day }, Monday being day 1. */
export function isoWeek(at) {
  const day = (utc(at.y, at.m, at.d).getUTCDay() + 6) % 7 + 1;
  const thursday = parts(utc(at.y, at.m, at.d + 4 - day));
  return { y: thursday.y, week: Math.ceil((dayNumber(thursday) - dayNumber({ y: thursday.y, m: 1, d: 1 }) + 1) / 7), day };
}
export const isoWeeks = (y) => isoWeek({ y, m: 12, d: 28 }).week;
export function isoDate(y, week, day = 1) {
  const jan4 = { y, m: 1, d: 4 };
  return parts(utc(y, 1, 4 - (isoWeek(jan4).day - 1) + 7 * (week - 1) + day - 1));
}
/** What p d and p c say of a date. */
export function sayDayOfYear(at) { const n = dayNumber(at) - dayNumber({ y: at.y, m: 1, d: 1 }) + 1; const left = daysIn(at.y) - n; return `Day ${n} of ${at.y}; ${left} day${left === 1 ? '' : 's'} remaining in the year`; }
export function sayIsoDate(at) { const w = isoWeek(at); return `ISO date: Day ${w.day} of week ${w.week} of ${w.y}`; }

/**
 * The Calendar's marks, the newest first, as the mark ring keeps them. Each function returns where the cursor goes, or null when no mark is set: `swap` trades places
 * with the newest one, `pop` goes to it and puts the place left at the end of the ring.
 */
export function markSwap(marks, at) { if (!marks.length) return null; const to = marks[0]; marks[0] = at; return to; }
export function markPop(marks, at) { if (!marks.length) return null; const to = marks.shift(); marks.push(at); return to; }

/** The keys of the panel under the Calendar, for a finger: rows of { key, label }; `run` is a command of the app that has no key of its own. */
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** A date in full: Wednesday, March 17, 2027. */
export const sayDate = ({ y, m, d }) => `${DAY_NAMES[utc(y, m, d).getUTCDay()]}, ${MONTHS[m - 1]} ${d}, ${y}`;
/** What h says of a day, with the names of its holidays. */
export const sayHolidays = (at, names) => (names.length ? `${sayDate(at)}:  ${names.join(';  ')}` : `No holidays known for ${sayDate(at)}`);
/** What d shows of some days, { at, holidays, entries }: the entries under each day that has any, or that there are none. */
export function diaryDays(days) {
  const has = days.filter((x) => x.entries.length);
  const named = (x) => `${sayDate(x.at)}${x.holidays.length ? `: ${x.holidays.join('; ')}` : ''}`;
  return has.length ? { text: has.map((x) => [named(x), ...x.entries.map((e) => `  ${e}`)].join('\n')).join('\n\n') } : { none: `No diary entries for ${named(days[0])}` };
}

export const CALENDAR_PAD = Object.freeze([[
  [{ key: 'C-b', label: '‹ day' }, { key: 'C-f', label: 'day ›' }, { key: 'C-p', label: '‹ week' }, { key: 'C-n', label: 'week ›' }],
  [{ key: 'C-x [', label: '‹ year' }, { key: 'C-x ]', label: 'year ›' }, { key: 'g d', label: 'date…' }, { key: 'o', label: 'month…' }],
  [{ key: 'S', label: 'sun' }, { key: 'M-x', label: 'sun month', run: 'sunrise-sunset-month' }, { key: 'a', label: 'holidays' }, { key: 'M', label: 'moon' }],
], [
  [{ key: 'i d', label: 'add entry' }, { key: 'i w', label: 'weekly' }, { key: 'i m', label: 'monthly' }, { key: 'i y', label: 'yearly' }],
  [{ key: 'i a', label: 'anniversary' }, { key: 'i b', label: 'to a day' }, { key: 'i c', label: 'every…' }, { key: 's', label: 'diary file' }],
  [{ key: 'x', label: '+ holidays' }, { key: 'm', label: '+ diary' }, { key: 'u', label: 'no marks' }, { key: 'h', label: 'holiday' }],
]]);
