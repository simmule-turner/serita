// Time away from a running clock, and clocks that were left open: what each answer of org-resolve-clocks and org-clock-idle-time does.
// Written from the Org manual (Resolving idle time) and what Emacs 30.1 did (conformance 0.1.271). No DOM and no text edits here: core/clock.js writes the lines.

import { analyze } from './outline.js';
import { splitLines } from './parse.js';
import { startOfClock } from './clock.js';

const MINUTE = 60000;
export const KEYS = 'jJkKtTgGsScCiq'; // Emacs's question does not name J, and takes it
/** The answers that ask for a number of minutes, and those that ask for a date and time. */
export const asksMinutes = (key) => 'kKgG'.includes(key);
export const asksTime = (key) => 'tT'.includes(key);

/** Every clock in the text that was started and not stopped, the last one first, as Emacs asks about them: { clockLine, headLine, title, start }. */
export function openClocks(text) {
  if (!text.includes('CLOCK:')) return [];
  const lines = splitLines(text);
  const out = [];
  for (const h of analyze(text).heads) for (let i = h.line + 1; i < h.bodyEnd; i++) { const start = startOfClock(lines[i].text); if (start) out.push({ clockLine: i, headLine: h.line, title: h.title, start }); }
  return out.reverse();
}

/** The whole minutes from `since` to `now`: what Keep and Got back offer. */
export const minutesAway = (since, now) => Math.max(0, Math.floor((now.getTime() - since.getTime()) / MINUTE));
/** Whether org-clock-idle-time (its setting) asks after this many minutes: only when there were more. */
export const idleLimit = (value) => (value === undefined || value === '' || value === 'nil' || !Number.isFinite(Number(value)) ? null : Number(value));
export const idleTooLong = (value, minutes) => { const limit = idleLimit(value); return limit !== null && minutes > limit; };

/**
 * What an answer does to a clock that began at `start`, when nothing is known of the time since `since` (the last key or tap; for a clock left open, its start):
 *   close   when the clock is stopped, or null; cancel: its line goes instead
 *   restart when a new clock starts on the same heading, or null
 *   resume  the clock goes on as it is; go: the cursor moves to its heading; leave: nothing changes
 * `value` is the minutes typed (k K g G) or the time (t T). `moving` says that another heading is about to be clocked in, so this one does not go on.
 */
export function resolvePlan(key, { start, since, now, value, moving = false }) {
  const none = { close: null, cancel: false, restart: null, resume: false, go: false, leave: false };
  const goOn = moving ? { ...none, close: now } : { ...none, resume: true };
  const total = minutesAway(since, now);
  if (asksMinutes(key) && !(Number.isInteger(value) && value >= 0 && value <= total)) throw new Error(`Type a whole number from 0 to ${total}`);
  const until = (close, on) => ({ ...none, close, restart: on && !moving ? now : null });
  switch (key) {
    case 'i': case 'q': return { ...none, leave: true };
    case 'j': return { ...none, go: true };
    case 'J': return { ...none, go: true, close: now };
    case 'k': return value === total ? goOn : until(new Date(since.getTime() + value * MINUTE), true);
    case 'K': return until(value === total ? now : new Date(since.getTime() + value * MINUTE), false);
    case 't': case 'T':
      if (value > now) throw new Error('The time must not be in the future');
      if (value < start) throw new Error('The time is before the clock started');
      if (minutesAway(value, now) === 0) return key === 't' ? goOn : until(now, false);
      return until(value, key === 't');
    case 'g': return value === total ? goOn : { ...none, close: since, restart: moving ? null : new Date(now.getTime() - value * MINUTE) };
    case 'G': return until(since, false);
    case 's': case 'S': { // all the time away goes; a clock with nothing left goes with it
      const p = until(since, key === 's');
      return since.getTime() - start.getTime() < MINUTE ? { ...p, close: null, cancel: true } : p;
    }
    case 'C': case 'c': return { ...none, cancel: true };
    default: return null;
  }
}

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/** "20 minutes", "17 hours 22 minutes", "2 days 3 hours". */
export function spelled(minutes) {
  const [d, h, m] = [Math.floor(minutes / 1440), Math.floor((minutes % 1440) / 60), minutes % 60];
  if (d) return `${count(d, 'day', 'days')}${h ? ` ${count(h, 'hour', 'hours')}` : ''}`;
  if (h) return `${count(h, 'hour', 'hours')}${m ? ` ${count(m, 'minute', 'minutes')}` : ''}`;
  return count(m, 'minute', 'minutes');
}
/** The time a clock began, as short as the day allows: "9:02", "yesterday 16:40", "Fri 18 Dec 16:40". Dates are wall-clock times kept as UTC. */
export function whenSaid(date, now) {
  const time = `${date.getUTCHours()}:${String(date.getUTCMinutes()).padStart(2, '0')}`;
  const day = (d) => Math.floor(d.getTime() / 86400000);
  const ago = day(now) - day(date);
  if (ago === 0) return time;
  if (ago === 1) return `yesterday ${time}`;
  return `${date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...(date.getUTCFullYear() === now.getUTCFullYear() ? {} : { year: 'numeric' }), timeZone: 'UTC' })} ${time}`;
}
