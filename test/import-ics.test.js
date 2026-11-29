// Calendar import: our own design (Emacs has no Org importer), tested by round trip through core/export-ics.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { exportIcs } from '../core/export-ics.js';
import { importIcs, parseIcs } from '../core/import-ics.js';

const now = new Date('2026-11-28T00:00:00Z');
const back = (org, o = {}) => importIcs(exportIcs(org, { name: 'x', now, ...o }));

test('import ics: an event keeps its time range', () => {
  assert.match(back('* Meet\n<2026-11-27 Fri 14:00-15:30>\n', { withTimestamps: 'active' }), /^\* Meet.*\n<2026-11-27 Fri 14:00-15:30>\n/);
});
test('import ics: a task keeps state, priority and dates', () => {
  const t = back('* TODO [#A] Pay\nSCHEDULED: <2026-11-30 Mon> DEADLINE: <2026-12-01 Tue 17:00>\n', { includeTodo: true });
  assert.match(t, /^\* TODO \[#A\] Pay/);
  assert.match(t, /SCHEDULED: <2026-11-30 Mon> DEADLINE: <2026-12-01 Tue 17:00>/);
});
test('import ics: a multi-day range and a repeater', () => {
  assert.match(back('* Trip\n<2026-12-05 Sat>--<2026-12-08 Tue>\n', { withTimestamps: 'active' }), /<2026-12-05 Sat>--<2026-12-08 Tue>/);
  assert.match(back('* W\n<2026-12-02 Wed 09:00 +1w>\n', { withTimestamps: 'active' }), /\+1w>/);
});
test('import ics: folded lines and escapes', () => {
  const t = importIcs('BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nSUMMARY:A\\, b\r\nDTSTART;VALUE=DATE:20261201\r\nDESCRIPTION:one\\ntwo \r\n three\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n');
  assert.equal(t, '* A, b\n<2026-12-01 Tue>\none\ntwo three\n');
  assert.equal(parseIcs('X:1').length, 1);
});
