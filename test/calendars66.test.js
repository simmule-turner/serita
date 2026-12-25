// The calendars against what Emacs 30.1 gave in conformance rounds 166 and 167 (nine more years of weekly readings, birthdays, a Chinese anniversary, a year of Bahá’í dates, Tal Umatar around 2100, Qingming to 2060): sweeps of dates, Rosh Hodesh, the omer, the weekly readings, yahrzeits and
// candle lighting, and the full holiday lists of Hebrew (2001 to 2040), Chinese (2001 to 2040) and Islamic (seven years) calendars.
process.env.TZ = 'America/New_York';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { kindHolidays } from '../core/calendars.js';
import { diaryEntries } from '../core/diary.js';
import { where } from '../core/solar.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/emacs-calendars66.json', import.meta.url)));
const fx67 = JSON.parse(readFileSync(new URL('./fixtures/emacs-calendars67.json', import.meta.url)));
const run = (call, entry, [m, d, y], days, step) => {
  const out = [];
  for (let i = 0; i < days; i++) {
    const t = Date.UTC(y, m - 1, d + i * step);
    const day = new Date(t);
    const e = diaryEntries(`%%${call} ${entry}`, { y: day.getUTCFullYear(), m: day.getUTCMonth() + 1, d: day.getUTCDate() }, 1);
    for (const x of e) out.push([x.m, x.d, x.y, x.text]);
  }
  return out;
};

for (const s of [...fx.sweeps, ...fx67.sweeps]) {
  test(`${s.name} matches Emacs`, () => {
    assert.deepEqual(run(s.call, s.entry, s.start, s.days, s.step), s.expect);
  });
}

test('Sabbath candle lighting at a place is eighteen minutes before sunset', () => {
  Object.assign(where, { lat: 40.7128, lon: -74.006, name: 'New York' });
  try {
    assert.deepEqual(run(fx.candles.call, 'x', fx.candles.start, fx.candles.days, fx.candles.step), fx.candles.expect);
    assert.deepEqual(run(fx.candles.call, 'x', [6, 19, 2026], 1, 1), [[6, 19, 2026, '8:11pm (EDT) Sabbath candle lighting']]); // conformance 0.1.252 ny-00
  } finally {
    Object.assign(where, { lat: null, lon: null, name: null });
  }
});

test('candle lighting without a place is an error on a Friday', () => {
  assert.deepEqual(run(fx.candles.call, 'x', [12, 4, 2026], 1, 1), []);
});

for (const kind of ['hebrew', 'chinese', 'islamic']) {
  test(`${kind} holiday lists match what Emacs gave`, () => {
    for (const { year, list, kind: k } of [...fx.lists, ...fx67.lists].filter((l) => l.kind === kind)) {
      const got = kindHolidays(k, year, true).map(([m, d, name]) => `${m}/${d} ${name}`).sort();
      assert.deepEqual(got, list.map(([m, d, name]) => `${m}/${d} ${name}`).sort(), `${kind} ${year}`);
    }
  });
}
