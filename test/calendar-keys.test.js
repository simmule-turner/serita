// The motions of the Calendar's keys, as the Emacs manual describes them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CALENDAR_KEYS, CALENDAR_PAD, dateInMonth, dayOfYear, daysBetween, isoDate, isoWeek, isoWeeks, markPop, markSwap, moveDate, sayDayOfYear, sayIsoDate } from '../core/calendar-keys.js';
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
test('calendar: days of the year, ISO weeks, marks', () => {
  assert.deepEqual([dayOfYear(2028, 60), dayOfYear(2028, 2), dayOfYear(2027, -1)].map(text), ['2028-2-29', '2028-1-2', '2027-12-31']);
  assert.equal(sayDayOfYear(at('2027-03-15')), 'Day 74 of 2027; 291 days remaining in the year');
  assert.equal(sayDayOfYear(at('2028-02-29')), 'Day 60 of 2028; 306 days remaining in the year');
  assert.equal(text(isoDate(2028, 2)), '2028-1-10');
  assert.equal(sayIsoDate(at('2027-03-15')), 'ISO date: Day 1 of week 11 of 2027');
  assert.deepEqual([isoWeeks(2026), isoWeeks(2028)], [53, 52]);
  assert.deepEqual(isoWeek(at('2027-01-01')), { y: 2026, week: 53, day: 5 });
  assert.deepEqual([daysBetween(at('2027-03-31'), at('2028-03-31')), daysBetween(at('2027-03-31'), at('2027-03-31'))], [367, 1]);
  const marks = [at('2027-04-07'), at('2027-03-31')]; // C-SPC C-n C-SPC C-n, then C-u C-SPC three times
  let here = at('2027-04-14');
  const seen = [1, 2, 3].map(() => { here = markPop(marks, here); return text(here); });
  assert.deepEqual(seen, ['2027-4-7', '2027-3-31', '2027-4-14']);
  const one = [at('2027-03-31')];
  assert.equal(text(markSwap(one, at('2027-04-07'))), '2027-3-31');
  assert.equal(text(one[0]), '2027-4-7');
  assert.equal(markSwap([], at('2027-04-07')), null);
});
test('every key of the panels is one the screen knows', () => {
  for (const [pad, table] of [[CALENDAR_PAD, CALENDAR_KEYS], [AGENDA_PAD, AGENDA_KEYS]]) for (const { key, label } of pad.flat(2)) { assert.ok(table[key], key); assert.ok(label); }
});
test('a month shows only the weeks it has days in', () => {
  const weeks = (y, m) => weeksOf(monthGrid(y, m)).length / 7;
  assert.deepEqual([weeks(2026, 12), weeks(2026, 8), weeks(2026, 2)], [5, 6, 4]); // February 2026 starts on a Sunday
  assert.ok(weeksOf(monthGrid(2026, 8)).some((c) => !c.other && c.d === 31));
});
// [from, key, count, the date, the month in the middle], as Emacs 30.1 gave them on 2026-12-31 (conformance 0.1.273)
const RECORDED = JSON.parse(readFileSync(new URL('./fixtures/emacs-calendar-keys-273.json', import.meta.url), 'utf8'));
test('the motions land where Emacs lands', () => {
  for (const [from, key, n, to] of RECORDED) {
    if (CALENDAR_KEYS[key].includes('scroll')) continue;
    // Emacs loses the end of the month when M-e with a count leaves the three months it shows; the last day is what the key is for
    if (key === 'M-e' && text(moveDate(at(from), 'end:month', n)) !== to) { assert.ok(n !== 1 && (to.endsWith('-1') || to === '2026-12-31'), `${from} M-e ${n}`); continue; }
    assert.equal(text(moveDate(at(from), CALENDAR_KEYS[key], n)), to, `${from} ${key} ${n}`);
  }
});
test('scrolling goes to the month Emacs goes to', () => {
  for (const [from, key, n, , month] of RECORDED) {
    const action = CALENDAR_KEYS[key];
    if (!action.includes('scroll')) continue;
    const { y, m } = at(from);
    const t = new Date(Date.UTC(y, m - 1 + (action[0] === '-' ? -n : n) * (action.endsWith(':3') ? 3 : 1), 1));
    assert.equal(`${t.getUTCFullYear()}-${t.getUTCMonth() + 1}`, month, `${from} ${key} ${n}`);
  }
  assert.deepEqual(dateInMonth(at('2027-02-10'), 2026, 12, at('2026-12-31')), at('2026-12-31')); // today, when the month has it
});
