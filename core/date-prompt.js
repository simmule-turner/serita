// The calendar of the date prompt: the keys that move it while a date is asked for, and what the typed text means once it has been moved. Written from the Org
// manual's section on the date and time prompt; where the keys land and what wins are as Emacs showed them to the maintainer (conformance 0.1.273).
import { CALENDAR_KEYS, dateInMonth, moveDate } from './calendar-keys.js';

/** Key to motion, as in CALENDAR_KEYS; `today` goes to today and `diary` shows the day's diary. */
export const DATE_KEYS = Object.freeze({
  'S-<right>': 'move:day', 'S-<left>': '-move:day', 'S-<down>': 'move:week', 'S-<up>': '-move:week', 'M-S-<right>': 'move:month', 'M-S-<left>': '-move:month',
  '>': CALENDAR_KEYS['>'], '<': CALENDAR_KEYS['<'], 'C-v': CALENDAR_KEYS['C-v'], 'M-v': CALENDAR_KEYS['M-v'], 'C-.': 'today', '!': 'diary',
});

/** The date { y, m, d } a scroll by `k` months goes to. */
export function scrollDate(at, k, today) {
  const t = new Date(Date.UTC(at.y, at.m - 1 + k, 1));
  return dateInMonth(at, t.getUTCFullYear(), t.getUTCMonth() + 1, today);
}

/** The months a scroll action goes by, `n` times; null when the action is no scroll. */
export function scrollOf(action, n = 1) {
  const m = /^(-?)scroll(?::(\d+))?$/.exec(action);
  return m ? (m[1] ? -1 : 1) * Number(m[2] ?? 1) * n : null;
}

/** Where a key of the prompt takes the calendar from `at`. */
export function promptDate(at, action, today) {
  if (action === 'today') return today;
  const k = scrollOf(action);
  return k === null ? moveDate(at, action) : scrollDate(at, k, today);
}
