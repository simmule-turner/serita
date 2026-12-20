// Answers of Emacs 30.1 / Org 9.7.11 from conformance rounds 0.1.236 and 0.1.237 (the examples run through the commands they show).
import test from 'node:test';
import assert from 'node:assert/strict';
import { updateBlock, clockReport } from '../core/clocktable.js';
import { exportIcs } from '../core/export-ics.js';
import { moveColumn, deleteColumn } from '../core/table.js';
import { holidayList } from '../core/holidays.js';
import { season } from '../core/solar.js';

const NOW = new Date(Date.UTC(2026, 10, 27, 17, 0));
const CLOCKS = '* Website\n** Design\nCLOCK: [2026-11-02 Mon 09:00]--[2026-11-02 Mon 12:30] =>  3:30\n** Build\nCLOCK: [2026-11-03 Tue 09:00]--[2026-11-03 Tue 10:15] =>  1:15\n';
const mask = (s) => s.replace(/\d{4}-\d\d-\d\d [A-Z][a-z][a-z]( [0-9:]+)?/g, 'DATE');

test('a clock table that names :block twice uses the last one (0.1.236)', () => {
  const text = `${CLOCKS}\n#+BEGIN: clocktable :maxlevel 2 :block 2026-11-02 :block 2026-W45\n#+END:\n`;
  const out = updateBlock(text, text.split('\n').findIndex((l) => l.startsWith('#+BEGIN')), { fileName: '/tmp/x.org', now: NOW, durationFormat: 'h:mm' }).text;
  assert.match(out, /for week 2026-W45\./);
  assert.match(out, /\| \*Total time\* \| \*4:45\* \|/);
});

test('org-clock-report on the empty line after the last newline puts the block there (0.1.236)', () => {
  const text = `${CLOCKS}\n`; // the cursor is on the line after the blank line
  const lines = text.split('\n').length - 1;
  const out = clockReport(text, lines, { fileName: '/tmp/x.org', now: NOW, durationFormat: 'h:mm' }).text;
  assert.equal(mask(out.split('\n#+BEGIN')[0]), mask(`${CLOCKS}`));
  assert.match(out, /\n\n#\+BEGIN: clocktable :scope subtree :maxlevel 2\n/);
});

test('a TIMEZONE property gives the times of the entry a TZID (0.1.236)', () => {
  const text = '* Dentist\n:PROPERTIES:\n:LOCATION: Main St 4\n:TIMEZONE: Europe/Paris\n:END:\n<2026-12-19 Sat 10:00-12:00>\n';
  const out = exportIcs(text, { now: NOW, timezone: 'UTC' }).replace(/\r\n/g, '\n');
  assert.match(out, /^DTSTART;TZID=Europe\/Paris:20261219T100000$/m);
  assert.match(out, /^DTEND;TZID=Europe\/Paris:20261219T120000$/m);
  const day = exportIcs('* Birthday\n:PROPERTIES:\n:TIMEZONE: Europe/Paris\n:END:\n<2026-12-19 Sat>\n', { now: NOW, timezone: 'UTC' });
  assert.ok(!day.includes('TZID'), 'a day with no time has none');
});

test('org-icalendar-include-todo as a list of keywords takes the entries in those states (0.1.236)', () => {
  const text = '* TODO File the taxes\nDEADLINE: <2026-12-31 Thu>\n';
  const none = exportIcs(text, { now: NOW, includeTodo: '(todo-start)' });
  assert.ok(!none.includes('VTODO'));
  assert.ok(exportIcs(text, { now: NOW, includeTodo: '("TODO" "NEXT")' }).includes('BEGIN:VTODO'));
  assert.ok(!exportIcs(text, { now: NOW, includeTodo: '(TODO NEXT)' }).includes('BEGIN:VTODO')); // bare symbols are not keywords (0.1.238)
});

test('the column commands fail on a rule line with the cursor on the next line (0.1.236)', () => {
  const t = '| Item | Qty |\n|-+-|\n| Coffee | 2 |\n';
  for (const f of [moveColumn, deleteColumn]) {
    const r = f(t, 1, 0, 1);
    assert.equal(r.error, 'Not in table data field');
    assert.equal(r.line, 2);
  }
  assert.equal(moveColumn(t, 0, 0, 1).line, 0);
});

test('on one day the holiday found last comes first (0.1.237)', () => {
  const names = holidayList(2024, 2, { which: ['general', 'christian'] }).filter((h) => h.d === 14).map((h) => h.name);
  assert.deepEqual(names, ['Ash Wednesday', "Valentine's Day"]);
  const again = holidayList(2024, 2, { which: ['general', 'christian'] }).filter((h) => h.d === 14).map((h) => h.name);
  assert.deepEqual(again, names, 'a second call gives the same order');
  const fall = holidayList(2027, 9, { which: ['general', 'hebrew'] }).filter((h) => h.m === 10 && h.d === 11).map((h) => h.name);
  assert.deepEqual(fall, ['Yom Kippur', 'Columbus Day']);
});

test('equinoxes and solstices fall in the minutes Emacs shows (0.1.237)', () => {
  const at = (y, w, off) => { const d = new Date(season(y, w).getTime() + off * 60000); return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
  assert.equal(at(2024, 0, -240), '3/19 23:06');
  assert.equal(at(2025, 1, -240), '6/20 22:41');
  assert.equal(at(2026, 0, -240), '3/20 10:44');
  assert.equal(at(2027, 3, -300), '12/21 21:41');
  assert.equal(at(2028, 0, -240), '3/19 22:16');
});
