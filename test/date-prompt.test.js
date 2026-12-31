// What an answer at the date prompt means once its calendar has been moved, and where its keys go, as Emacs 30.1 with Org 9.7.11 showed it (conformance 0.1.273).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DATE_KEYS, promptDate } from '../core/date-prompt.js';
import { formatStamp, parseDate } from '../core/timestamp.js';

const day = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const today = day('2026-12-31');
test('the answer, with the calendar moved or not', () => {
  // [the date asked from, the date of the calendar, whether a key moved it, the text, the stamp shown]
  for (const [from, at, moved, typed, want] of JSON.parse(readFileSync(new URL('./fixtures/emacs-date-calendar-273.json', import.meta.url), 'utf8'))) {
    const r = parseDate(typed, day(moved ? at : from), today, { chosen: moved });
    assert.equal(formatStamp(r.date, { time: r.time, until: r.until, active: true }), `<${want}>`, `${from} ${at} ${moved} "${typed}"`);
  }
});
test('the keys of the prompt move its calendar', () => {
  const now = { y: 2026, m: 12, d: 31 };
  const go = (key, at = { y: 2027, m: 1, d: 31 }) => { const r = promptDate(at, DATE_KEYS[key], now); return `${r.y}-${r.m}-${r.d}`; };
  assert.deepEqual(['S-<right>', 'S-<left>', 'S-<down>', 'S-<up>', 'M-S-<right>', 'M-S-<left>', '<', 'M-v', 'C-.'].map((k) => go(k)),
    ['2027-2-1', '2027-1-30', '2027-2-7', '2027-1-24', '2027-2-28', '2026-12-31', '2026-12-31', '2026-10-1', '2026-12-31']);
  assert.equal(go('C-v', { y: 2026, m: 12, d: 31 }), '2027-3-1');
  assert.equal(go('>'), '2027-2-1'); // one month shows, so the chosen day comes along
});
