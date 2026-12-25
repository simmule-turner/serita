// Priorities: org-priority-highest, org-priority-lowest and org-priority-default (a letter or a number), as Emacs 30.1 with Org 9.7.11 showed them
// (conformance rounds 172 and 173): an entry with no priority counts as the default when entries are sorted; org-priority steps one at a time, and a
// heading with none goes to the lowest on "up" and the highest on "down"; stepping past either end removes the priority.
import { isOn } from './editsettings.js';

const range = { highest: 65, lowest: 67, def: 66 };

/** The value of a priority cookie's text: a number for digits, otherwise the letter's code. */
export const codeOf = (p) => (/^\d+$/.test(p) ? Number(p) : p.toUpperCase().charCodeAt(0));
/** The cookie text of a value: a letter, or a number when the range is numbers. */
export const cookieOf = (code) => (range.highest <= 64 ? String(code) : String.fromCharCode(code));
/** Reads a setting's text: ?A, a letter, or a number; null when it is empty. */
export function parseCode(text) {
  const t = String(text ?? '').trim();
  if (!t || t === 'nil') return null;
  const m = /^\?(.)$/s.exec(t);
  if (m) return m[1].codePointAt(0);
  if (/^\d+$/.test(t)) return Number(t);
  throw new Error('Expected a priority such as ?A or 5');
}
/** Sets the range (any part may be null for its Org default). */
export function configurePriority({ highest = null, lowest = null, def = null } = {}) {
  range.highest = highest ?? 65; range.lowest = lowest ?? 67;
  range.def = def ?? 66;
}
export const priorityRange = () => ({ ...range });
/** How high a priority ranks for sorting: the highest priority is the biggest number; an entry with none counts as the default. */
export const prioRank = (p) => range.lowest - (p ? codeOf(p) : range.def) + 1;
/** Every priority from the highest to the lowest, as cookie text. */
export const priorityList = () => { const out = []; for (let c = range.highest; c <= range.lowest; c++) out.push(cookieOf(c)); return out; };
/** The priority after stepping one (dir -1 is up, 1 is down); null when it is removed. */
export function stepCode(p, dir) {
  if (!p && !isOn('org-priority-start-cycle-with-default', true)) return cookieOf(Math.min(range.lowest, Math.max(range.highest, range.def + dir)));
  if (!p) return cookieOf(dir < 0 ? range.lowest : range.highest);
  const c = codeOf(p) + dir;
  return c < range.highest || c > range.lowest ? null : cookieOf(c);
}
/** Whether text is a priority inside the range. */
export const inRange = (p) => { const c = codeOf(p); return c >= range.highest && c <= range.lowest; };
