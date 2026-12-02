// iCalendar export against what ox-icalendar (Org 9.7.11, Emacs 30.1) wrote: rounds 103 and 105 of the conformance corpus.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { exportIcs } from '../core/export-ics.js';

const fixtures = JSON.parse(readFileSync(new URL('./fixtures/emacs-export-ics.json', import.meta.url), 'utf8'));

/** The options a case's Lisp forms set. */
function optionsOf(forms) {
  const o = {};
  const sym = (v) => (v === 't' ? true : v === 'nil' ? false : v.replace(/^'/, ''));
  const get = (name) => new RegExp(`${name} ((?:'?\\([^)]*\\)|[^\\s)]+))`).exec(forms)?.[1];
  let v;
  if ((v = get('org-icalendar-include-todo'))) o.includeTodo = sym(v);
  if ((v = get('org-icalendar-use-deadline'))) o.useDeadline = v === 'nil' ? [] : v.replace(/^'\(|\)$/g, '').split(/\s+/);
  if ((v = get('org-icalendar-use-scheduled'))) o.useScheduled = v === 'nil' ? [] : v.replace(/^'\(|\)$/g, '').split(/\s+/);
  if ((v = get('org-icalendar-with-timestamps'))) o.withTimestamps = sym(v);
  if ((v = get('org-icalendar-categories'))) o.categories = v === 'nil' ? [] : v.replace(/^'\(|\)$/g, '').split(/\s+/).filter((x) => /^[a-z-]+$/.test(x));
  if ((v = get('org-icalendar-alarm-time'))) o.alarmTime = Number(v);
  if ((v = get('org-icalendar-include-body'))) o.includeBody = /^\d+$/.test(v) ? Number(v) : sym(v);
  if ((v = get('org-export-with-archived-trees'))) o.archived = sym(v);
  if ((v = get('org-icalendar-timezone'))) o.timezone = v === 'nil' ? null : v.replace(/"/g, '');
  return o;
}
const norm = (t) => t.replace(/\r/g, '').replace(/\n /g, '').replace(/^(DTSTAMP|PRODID):.*\n/gm, '')
  .replace(/(UID:(?:TS\d+|TODO|DL|SC)-)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, '$1<uuid>');

for (const [id, c] of Object.entries(fixtures)) {
  test(`export ics: ${id}`, () => {
    const o = optionsOf(c.forms);
    const got = norm(exportIcs(c.input, { name: 'NAME', timezone: c.tz, localZone: c.tz, now: new Date('2026-11-29T00:00:00Z'), ...o }));
    assert.equal(got, c.ics);
  });
}

test('ics: exclude-tags leaves a tagged tree out, and include-sexps nil leaves sexps out', () => {
  const text = '* Keep\n<2026-12-01 Tue 10:00>\n* Skip :private:\n<2026-12-02 Wed 10:00>\n* Diary\n<%%(diary-anniversary 2000 1 1)> x\n';
  const now = new Date(Date.UTC(2026, 11, 1));
  const all = exportIcs(text, { now, withTimestamps: true });
  assert.ok(all.includes('SUMMARY:Skip') && all.includes('RRULE'));
  const some = exportIcs(text, { now, withTimestamps: true, excludeTags: ['private'], includeSexps: false });
  assert.ok(some.includes('SUMMARY:Keep') && !some.includes('SUMMARY:Skip') && !some.includes('RRULE'));
});
