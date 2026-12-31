// The motions of the Calendar's keys, as the Emacs manual describes them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CALENDAR_KEYS, CALENDAR_PAD, dateInMonth, moveDate, readMonth } from '../core/calendar-keys.js';
import { AGENDA_KEYS, AGENDA_PAD } from '../core/agenda-keys.js';
import { monthGrid, weeksOf } from '../core/calendar.js';

const at = (s) => { const [y, m, d] = s.split('-').map(Number); return { y, m, d }; };
const text = (o) => `${o.y}-${o.m}-${o.d}`;
for (const [from, key, n, to] of [
  ['2026-12-31', 'C-f', 1, '2027-1-1'], ['2027-1-1', 'C-b', 1, '2026-12-31'], ['2026-12-31', 'C-n', 2, '2027-1-14'], ['2026-12-31', 'C-p', 1, '2026-12-24'], ['2026-12-31', 'C-f', -2, '2026-12-29'],
  ['2027-1-31', 'M-}', 1, '2027-2-28'], ['2027-3-31', 'M-{', 1, '2027-2-28'], ['2026-12-31', 'M-}', 14, '2028-2-29'], ['2028-2-29', 'C-x ]', 1, '2029-2-28'], ['2026-12-31', 'C-x [', 3, '2023-12-31'],
  ['2026-12-31', 'C-a', 1, '2026-12-27'], ['2026-12-31', 'C-e', 1, '2027-1-2'], ['2026-12-31', 'C-e', 2, '2027-1-9'], ['2026-12-27', 'C-a', 1, '2026-12-20'],
  ['2026-12-15', 'M-a', 1, '2026-12-1'], ['2026-12-15', 'M-e', 1, '2026-12-31'], ['2026-12-1', 'M-a', 1, '2026-11-1'], ['2026-12-31', 'M-e', 2, '2027-2-28'],
  ['2026-12-15', 'M-<', 1, '2026-1-1'], ['2026-12-15', 'M->', 2, '2027-12-31'],
]) test(`calendar: ${n === 1 ? '' : `${n} `}${key} from ${from}`, () => assert.equal(text(moveDate(at(from), CALENDAR_KEYS[key], n)), to));
test('calendar: the date comes along to a month that does not have it', () => {
  assert.deepEqual(dateInMonth(at('2026-12-31'), 2027, 2), { y: 2027, m: 2, d: 1 });
  assert.deepEqual(dateInMonth(at('2026-12-31'), 2026, 12), at('2026-12-31'));
});
test('calendar: a month as it is typed', () => {
  for (const [t, y, m] of [['March 2027', 2027, 3], ['mar 2027', 2027, 3], ['3 2027', 2027, 3], ['3/2027', 2027, 3], ['2027-03', 2027, 3], ['june', 2026, 6], ['12', 2026, 12]]) assert.deepEqual(readMonth(t, 2026), { y, m }, t);
  for (const t of ['13 2027', 'ma', 'smarch 2027', '', '0']) assert.equal(readMonth(t, 2026), null, t);
});
test('every key of the panels is one the screen knows', () => {
  for (const [pad, table] of [[CALENDAR_PAD, CALENDAR_KEYS], [AGENDA_PAD, AGENDA_KEYS]]) for (const { key, label } of pad.flat(2)) { assert.ok(table[key], key); assert.ok(label); }
});
test('a month shows only the weeks it has days in', () => {
  const weeks = (y, m) => weeksOf(monthGrid(y, m)).length / 7;
  assert.deepEqual([weeks(2026, 12), weeks(2026, 8), weeks(2026, 2)], [5, 6, 4]); // February 2026 starts on a Sunday
  assert.ok(weeksOf(monthGrid(2026, 8)).some((c) => !c.other && c.d === 31));
});
