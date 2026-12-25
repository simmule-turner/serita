// Sunrise and sunset in the forms Emacs 30.1 gives (conformance v0.1.80 and v0.1.81: sun-*, sn-*), with times for New York from an ephemeris (see the fixture).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { sunriseSunset } from '../core/solar.js';

const F = JSON.parse(fs.readFileSync(new URL('./fixtures/emacs-sunrise.json', import.meta.url)));
const here = { lat: 40.7128, lon: -74.006 };
const ny = (y, m, d) => (m > 3 && m < 11 || (m === 3 && d >= 8) ? { offset: -4, name: 'EDT' } : { offset: -5, name: 'EST' });
const minutes = (s) => { const m = /^(\d+):(\d\d)(am|pm)$/.exec(s); return ((+m[1] % 12) + (m[3] === 'pm' ? 12 : 0)) * 60 + +m[2]; };

test('times fall within a minute of the ephemeris on 13 dates', () => {
  for (const c of F.dates) {
    const s = sunriseSunset({ y: 2026, m: c.m, d: c.d }, { ...here, zone: ny });
    const [, rise, set] = /Sunrise (\S+) \(\w+\), sunset (\S+) \(/.exec(s);
    assert.ok(Math.abs(minutes(rise) - Math.round(c.rise * 60)) <= 1, `${c.m}/${c.d} sunrise ${rise}`);
    assert.ok(Math.abs(minutes(set) - Math.round(c.set * 60)) <= 1, `${c.m}/${c.d} sunset ${set}`);
    assert.ok(s.includes(`(${c.zone})`));
  }
});

test('the sentence has the form Emacs uses, with the coordinates as the place', () => {
  for (const c of F.strings) {
    const s = sunriseSunset({ y: 2026, m: c.m, d: c.d }, { ...here, zone: ny });
    assert.equal(s.replace(/\d{1,2}:\d\d(am|pm)/g, 'T').replace(/\(\d+:\d\d hrs/, '(D hrs'), c.text.replace(/\d{1,2}:\d\d(am|pm)/g, 'T').replace(/\(\d+:\d\d hrs/, '(D hrs'));
  }
});

test('a day with no sunrise or sunset says how long the sun is up', () => {
  for (const c of F.polar) {
    const s = sunriseSunset({ y: 2026, m: c.m, d: c.d }, { lat: 70, lon: 25, zone: () => ({ offset: 1, name: 'CET' }), place: 'nil' });
    assert.equal(s, c.text);
  }
});

test('a place name replaces the coordinates', () => {
  assert.match(sunriseSunset({ y: 2026, m: 11, d: 26 }, { ...here, zone: ny, place: 'New York' }), / at New York \(/);
});

import { diaryEntries } from '../core/diary.js';
import { where } from '../core/solar.js';
test('the diary sexp diary-sunrise-sunset gives the sentence for each day, and nothing without a place', () => {
  process.env.TZ = 'America/New_York'; // the sexp reads the device's time zone
  const run = () => diaryEntries('%%(diary-sunrise-sunset)\n', { y: 2026, m: 11, d: 26 }, 2).map((e) => e.text);
  Object.assign(where, { lat: null, lon: null, name: null });
  assert.deepEqual(run(), []);
  Object.assign(where, { lat: 40.7128, lon: -74.006, name: 'New York' });
  const t = run();
  assert.equal(t.length, 2);
  assert.match(t[0], /^Sunrise \d+:\d\dam \(\w+\), sunset \d+:\d\dpm \(\w+\) at New York \(\d+:\d\d hrs daylight\)$/);
  Object.assign(where, { lat: null, lon: null, name: null });
});

import { readForms } from '../core/lisp-read.js';
import { now } from '../core/diary.js';
import { timeString } from '../core/solar.js';
const shape = (s) => s.replace(/\d{1,2}:\d\d/g, 'T').replace(/\(T hrs/, '(D hrs');
test('calendar-time-display-form shapes the times (Emacs: sun-h24, sun-h12ampm)', () => {
  for (const c of F.forms) {
    where.form = readForms(c.form)[0];
    const s = sunriseSunset({ y: 2026, m: 11, d: 26 }, { ...here, zone: ny, place: 'nil' });
    assert.equal(shape(s), shape(c.text));
  }
  where.form = null;
});

test('the sexps solar-sunrise-sunset, solar-time-string, let, apply, format and when build a custom line', () => {
  process.env.TZ = 'America/New_York';
  Object.assign(where, { lat: 40.7128, lon: -74.006, name: 'New York', form: null });
  now.date = () => new Date(2026, 10, 26, 9);
  const entry = '%%(when (equal date (calendar-current-date)) (let ((l (solar-sunrise-sunset date))) (format "Sun times: 🌅 %s | 🌇 %s | ⌛ %s" (apply \'solar-time-string (car l)) (apply \'solar-time-string (cadr l)) (nth 2 l))))\n';
  const t = diaryEntries(entry, { y: 2026, m: 11, d: 25 }, 3).map((e) => [e.d, e.text]);
  assert.equal(t.length, 1, 'only the current day shows');
  assert.equal(t[0][0], 26);
  assert.match(t[0][1], /^Sun times: 🌅 \d+:\d\dam \(\w+\) \| 🌇 \d+:\d\dpm \(\w+\) \| ⌛ \d+:\d\d$/);
  where.form = readForms('(24-hours ":" minutes)')[0];
  assert.match(diaryEntries(entry, { y: 2026, m: 11, d: 26 }, 1)[0].text, /^Sun times: 🌅 06:5\d \| 🌇 16:3\d \| ⌛ 9:3\d$/);
  now.date = () => new Date();
  Object.assign(where, { lat: null, lon: null, name: null, form: null });
});

test('timeString follows the form for any hours', () => {
  where.form = readForms('(24-hours "h" minutes)')[0];
  assert.equal(timeString(17.5, 'EST'), '17h30');
  where.form = null;
  assert.equal(timeString(0.25, 'EST'), '12:15am (EST)');
  assert.equal(timeString(13.5, null), '1:30pm');
});

test('string-replace and replace-regexp-in-string reshape the duration', () => {
  const one = (src) => diaryEntries(`%%(${src})\n`, { y: 2026, m: 11, d: 26 }, 1)[0].text;
  assert.equal(one('string-replace ":" "h" "9:56"'), '9h56');
  assert.equal(one('replace-regexp-in-string "\\\\([0-9]+\\\\):\\\\([0-9]+\\\\)" "\\\\1h\\\\2" "9:56"'), '9h56');
  assert.equal(one('replace-regexp-in-string ":" "[\\\\&]" "9:56"'), '9[:]56');
});

import { monthSunTimes, dateLabel } from '../core/solar.js';
const M = JSON.parse(fs.readFileSync(new URL('./fixtures/emacs-sunrise-month.json', import.meta.url)));
test('the month list has the lines Emacs shows (calendar-sunrise-sunset-month), times within a minute', () => {
  for (const c of M) {
    where.form = c.form ? readForms(c.form)[0] : null;
    const mine = monthSunTimes({ y: c.y, m: c.m }, { ...here, zone: ny, place: c.place }).split('\n');
    const theirs = c.text.replace(/ at nil:/, ` at ${c.place ?? '40.7N, 74.0W'}:`).split('\n');
    assert.equal(mine.length, theirs.length, c.id);
    mine.forEach((l, i) => {
      const t = (x) => x.replace(/\d{1,2}:\d\d/g, 'T');
      assert.equal(t(l), t(theirs[i]), `${c.id} line ${i}`);
      const a = [...l.matchAll(/(\d{1,2}):(\d\d)/g)].map((x) => +x[1] * 60 + +x[2]);
      const b = [...theirs[i].matchAll(/(\d{1,2}):(\d\d)/g)].map((x) => +x[1] * 60 + +x[2]);
      a.forEach((v, k) => assert.ok(Math.abs(v - b[k]) <= (k === 2 ? 2 : 1) || Math.abs(Math.abs(v - b[k]) - 720) <= 1, `${c.id} line ${i}: ${l} vs ${theirs[i]}`));
    });
  }
  where.form = null;
});

test('a polar month says there is no sunrise and no sunset on each day', () => {
  const t = monthSunTimes({ y: 2026, m: 6 }, { lat: 70, lon: 25, zone: () => ({ offset: 2, name: 'CEST' }) }).split('\n');
  assert.equal(t[0], 'Sunrise/sunset times for June 2026 at 70.0N, 25.0E:');
  assert.equal(t[2], 'Jun  1: No sunrise, no sunset (24:00 hrs daylight)');
});

test('the date a one-day message starts with', () => {
  assert.equal(dateLabel({ y: 2026, m: 11, d: 26 }), 'Nov 26, 2026');
  assert.equal(dateLabel({ y: 2026, m: 6, d: 21 }, true), 'Sun, Jun 21, 2026');
});
