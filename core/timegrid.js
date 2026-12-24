// org-agenda-time-grid: ((FLAGS...) (TIMES...) FILL-STRING LINE-STRING), as Emacs 30.1 with Org 9.7.11 showed it (conformance round 173).
// daily shows the grid on a day agenda, weekly on a week or longer one, today on today's date in any of them; require-timed keeps it from
// days without a timed entry; remove-match leaves out a grid line at the time of an entry. Times are written as hours and minutes (900, 1330).
import { readForms, isSym } from './lisp-read.js';

export const DEFAULT_GRID = Object.freeze({
  flags: new Set(['daily', 'today', 'require-timed']),
  times: ['08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00'],
  fill: '......', line: '-'.repeat(16),
});
export const DEFAULT_NOW = `now${' -'.repeat(25)}`;
const FLAGS = new Set(['daily', 'weekly', 'today', 'require-timed', 'remove-match']);

/** The grid a setting's text describes, or null for none set (the default grid). */
export function parseTimeGrid(text) {
  if (!text || !text.trim() || text.trim() === 'nil') return null;
  return gridOf(readForms(text)[0]);
}
/** The grid of a Lisp value. */
export function gridOf(form) {
  if (form && form.quote !== undefined) form = form.quote;
  if (!Array.isArray(form) || form.length !== 4) throw new Error('Expected ((daily today) (800 1200) "......" "----------------")');
  const [flags, times, fill, line] = form;
  if (!Array.isArray(flags) || !flags.every((f) => isSym(f) && FLAGS.has(f.sym))) throw new Error('The first list holds daily, weekly, today, require-timed or remove-match');
  if (!Array.isArray(times) || !times.every((t) => Number.isInteger(t) && t >= 0 && t % 100 < 60)) throw new Error('The second list holds times such as 900 or 1330');
  if (typeof fill !== 'string' || typeof line !== 'string') throw new Error('The last two are strings');
  const clock = (t) => `${String(Math.floor(t / 100)).padStart(2, '0')}:${String(t % 100).padStart(2, '0')}`;
  return { flags: new Set(flags.map((f) => f.sym)), times: times.map(clock), fill, line };
}
