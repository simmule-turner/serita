// The Hebrew, Islamic, Bahá’í and Chinese calendars against what Emacs 30.1 gave (conformance round 165): the holiday lists of twelve years,
// the full lists of three, and the diary expressions on twelve dates.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { kindHolidays } from '../core/calendars.js';
import { ev } from '../core/diary.js';
import { readForms } from '../core/lisp-read.js';
import { holidaysOf } from '../core/holidays.js';
import * as heb from '../core/cal-hebrew.js';
import * as chn from '../core/cal-china.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/emacs-calendars.json', import.meta.url)));
const list = (kind, y, all) => kindHolidays(kind, y, all).map(([m, d, name]) => [m, d, y, name]);

for (const kind of Object.keys(fx.holidays)) {
  test(`${kind} holidays match the lists Emacs gave`, () => {
    for (const [y, want] of Object.entries(fx.holidays[kind])) assert.deepEqual(list(kind, Number(y), false), want, `${kind} ${y}`);
  });
  test(`${kind} holidays with the full-list flag match`, () => {
    for (const [y, want] of Object.entries(fx.all[kind])) assert.deepEqual(list(kind, Number(y), true), want, `${kind} ${y} (all)`);
  });
}

test('diary expressions give what Emacs gave on twelve dates', () => {
  for (const [call, wants] of Object.entries(fx.diary)) {
    fx.dates.forEach((date, i) => {
      const want = wants[i];
      let got;
      try { got = ev(readForms(call)[0], date); } catch (e) { got = { error: e.message }; }
      if (want.error) assert.equal(got?.error, want.error, `${call} ${date}`);
      else if (want.nil) assert.ok(got === null || got === false, `${call} ${date}: ${JSON.stringify(got)}`);
      else assert.equal(got, want.text, `${call} ${date}`);
    });
  }
});

test('the default list holds every kind, a calendar at a time', () => {
  const all = holidaysOf(2025, { zone: 'UTC' }).map((h) => h.name);
  for (const n of ['Passover', 'Ramadan Begins', 'Chinese New Year (Yi-Si)', 'Bahá’í New Year (Naw-Ruz) 182', 'Easter Sunday']) assert.ok(all.includes(n), n);
  assert.ok(!all.includes('Lantern Festival'));
  assert.ok(holidaysOf(2025, { zone: 'UTC', all: ['chinese'] }).some((h) => h.name === 'Lantern Festival'));
});

test('a Hebrew birthday shows on its day, and the leap years of the Hebrew calendar follow the nineteen-year cycle', () => {
  const day = heb.hebrewOf(heb.fixedOf(2026, 12, 11)); // 1 Teveth 5787
  assert.deepEqual([day.m, day.d, day.y], [10, 1, 5787]);
  // the birth date is given in the usual calendar: 1 January 2000 was 23 Teveth 5760, which is 12 January in 2026 (Emacs matched nothing with Hebrew arguments)
  assert.equal(ev(readForms('(diary-hebrew-birthday 1 1 2000)')[0], [1, 12, 2026], new Map([['entry', 'Dana']])), "Dana's 26th Hebrew birthday");
  assert.equal(ev(readForms('(diary-hebrew-birthday 1 1 2000)')[0], [1, 14, 2026]), null);
  assert.deepEqual([5784, 5785, 5787].map(heb.isLeap), [true, false, true]);
});

test('Chinese new years of 1950 to 2100 fall in the weeks Emacs and the almanacs give', () => {
  for (let y = 1950; y <= 2100; y++) {
    const g = heb.gregorianOf(chn.newYearOf(y));
    assert.ok(g[2] === y && (g[0] === 1 && g[1] >= 21 || g[0] === 2 && g[1] <= 21), `${y}: ${g}`);
  }
});
