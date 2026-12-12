// Calendar and agenda behavior checked against Emacs 30.1 / Org 9.7.11 (conformance round 168).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { kindHolidays } from '../core/calendars.js';
import { holidaysOf } from '../core/holidays.js';
import { diaryEntries } from '../core/diary.js';
import { agenda } from '../core/agenda.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/emacs-calendars68.json', import.meta.url), 'utf8'));
const utc = (y, m, d) => new Date(Date.UTC(y, m - 1, d));

for (const kind of ['hebrew', 'christian']) {
  test(`${kind} full holiday lists match Emacs`, () => {
    for (const { year, list, kind: k } of fx.lists.filter((l) => l.kind === kind)) {
      const got = k === 'christian'
        ? holidaysOf(year, { which: ['christian'], all: ['christian'], zone: 'UTC' }).map((h) => ({ m: h.m, d: h.d, name: h.name })).sort((a, b) => a.m - b.m || a.d - b.d).map((h) => `${h.m}/${h.d} ${h.name}`)
        : kindHolidays(k, year, true).map(([m, d, name]) => `${m}/${d} ${name}`).sort();
      const want = list.map(([m, d, name]) => `${m}/${d} ${name}`);
      assert.deepEqual(got, k === 'christian' ? want : want.sort(), `${kind} ${year}`);
    }
  });
}

test('the short Christian list stays Ash Wednesday, Good Friday, Easter Sunday and Christmas', () => {
  assert.deepEqual(holidaysOf(2026, { which: ['christian'], zone: 'UTC' }).map((h) => h.name), ['Ash Wednesday', 'Good Friday', 'Easter Sunday', 'Christmas']);
});

for (const r of fx.reminds) {
  test(`${r.name} matches Emacs`, () => {
    const n = r.name.replace('remind-', '');
    const count = { list: "'(1 3 7)", zero: '0', plain: '3', anniv: '3', 'anniv-marked': '3 t' }[n] ?? n;
    const sexp = n.startsWith('anniv') ? "diary-anniversary 12 25 1990" : 'diary-date 12 25 2026';
    const text = `%%(diary-remind '(${sexp}) ${count}) ${n === 'plain' ? 'Xmas' : 'Xmas (%d)'}\n`;
    const got = diaryEntries(text, { y: r.start[2], m: r.start[0], d: r.start[1] }, r.days, { style: 'american' }).map((e) => [e.m, e.d, e.y, e.text]);
    assert.deepEqual(got, r.expect);
  });
}

const DIARY = `Nov 26, 2026 Plain entry
11/26/2026 10:00 Timed entry
11/26/2026 9:00am-10:00am Range entry
%%(diary-anniversary 11 26 1990) Anna (%d)
%%(diary-date 11 26 2026) Sexp date
Nov 27 Yearly entry
Thursday Weekly
&Nov 26, 2026 Nonmarking
11/26/2026 Multiline first
  second line indented
%%(diary-float 11 4 4) Float
12/1/2026 Next month
11/25/2026 14:30 Day before
`;
const ORG = '* TODO Org task\nSCHEDULED: <2026-11-26 Thu>\n* Org timed\n<2026-11-26 Thu 11:00>\n* Org deadline\nDEADLINE: <2026-11-27 Fri>\n';
const run = (span, withOrg, extra = {}) => agenda(withOrg ? [{ name: 'ag.org', category: 'ag', text: ORG }] : [], {
  start: span === 'day' ? utc(2026, 11, 26) : utc(2026, 11, 23), span, today: utc(2026, 11, 26), now: null, diary: { text: DIARY, style: 'american' }, holidays: {}, ...extra,
}).text;
const CASES = { 'ag-day': ['day', true], 'ag-diary-only': ['day', false], 'ag-week': ['week', true], 'ag-week-diary-only': ['week', false], 'ag-no-grid': ['day', true, { timeGrid: false }], 'ag-no-holidays': ['week', true, { holidays: null }] };
for (const [name, [span, withOrg, extra]] of Object.entries(CASES)) {
  test(`${name} agenda with diary entries matches Emacs`, () => {
    // The oracle's clock line (“now - - -”) is left out of the expected text, so the agenda is made without a clock.
    assert.equal(run(span, withOrg, extra).replace(/\n+$/, '\n'), fx.agenda[name]);
  });
}
