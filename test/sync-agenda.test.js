// The agenda as a calendar: one event per entry the Agenda shows over the window, without the completed, overdue and warning entries.
import test from 'node:test';
import assert from 'node:assert/strict';
import { agenda } from '../core/agenda.js';
import { agendaIcs } from '../core/sync-agenda.js';
import { calendarObjects } from '../core/sync.js';

const ORG = `* Dentist
:PROPERTIES:
:LOCATION: Main St
:END:
<2026-12-07 Mon 10:00-11:00>
Bring the card.
* Pay rent :money:
DEADLINE: <2026-12-10 Thu>
* TODO Late task
SCHEDULED: <2026-12-01 Tue>
* DONE Finished
SCHEDULED: <2026-12-08 Tue>
* Hidden :nope:
<2026-12-08 Tue>
* Standup
<2026-12-04 Fri 09:00>
`;
const files = [{ name: 'plan.org', category: 'plan', text: ORG }];
const day = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
const view = agenda(files, { start: day(2026, 12, 1), span: 14, today: day(2026, 12, 3), now: '12:00', timeGrid: false, prefix: undefined });
const ics = (o = {}) => agendaIcs(view, files, { now: new Date(Date.UTC(2026, 11, 3, 12)), ...o });

test('each agenda entry in the window is one event, timed or all day', () => {
  const t = ics();
  assert.match(t, /SUMMARY:Dentist/);
  assert.match(t, /DTSTART:20261207T100000\r\nDTEND:20261207T110000/);
  assert.match(t, /SUMMARY:Pay rent[\s\S]*?DTSTART;VALUE=DATE:20261210\r\nDTEND;VALUE=DATE:20261211|DTSTART;VALUE=DATE:20261210\r\nDTEND;VALUE=DATE:20261211[\s\S]*?SUMMARY:Pay rent/);
  assert.match(t, /DTSTART:20261204T090000\r\n(?!DTEND)/);
});

test('completed, overdue and warning entries are left out', () => {
  const t = ics();
  assert.doesNotMatch(t, /Finished/);
  assert.equal((t.match(/SUMMARY:TODO Late task/g) ?? []).length, 1, 'only the day it is scheduled for, not the Sched. 2x line on today');
});

test('the heading gives the location, body and categories, and exclude tags drop an entry', () => {
  const t = ics();
  assert.match(t, /LOCATION:Main St/);
  assert.match(t, /DESCRIPTION:Bring the card\./);
  assert.match(t, /CATEGORIES:money,plan/);
  assert.doesNotMatch(ics({ excludeTags: ['nope'] }), /Hidden/);
  assert.match(ics(), /Hidden/);
  assert.doesNotMatch(ics({ includeBody: false }), /Bring the card/);
});

test('a timed event gets an alarm when the warning time is above zero', () => {
  assert.match(ics({ alarm: 12 }), /BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:Dentist\r\nTRIGGER:-PT12M/);
  assert.doesNotMatch(ics({ alarm: 0 }), /VALARM/);
  assert.equal((ics({ alarm: 5 }).match(/BEGIN:VALARM/g) ?? []).length, 2, 'only the two timed events');
});

test('the events split into objects named from stable UIDs', () => {
  const a = calendarObjects(ics()); const b = calendarObjects(ics({ now: new Date(Date.UTC(2026, 11, 20)) }));
  assert.ok(a.length >= 4);
  assert.deepEqual(a.map((x) => x.name), b.map((x) => x.name), 'the names do not depend on the export time');
});

test('a day outside the window has no events', () => {
  const narrow = agenda(files, { start: day(2026, 12, 5), span: 2, today: day(2026, 12, 3), now: '12:00', timeGrid: false });
  const t = agendaIcs(narrow, files, { now: new Date(0) });
  assert.doesNotMatch(t, /Dentist|Standup/);
});

test('a bare %%(...) line in an agenda file is an event without a heading to read properties from', () => {
  const text = "* Plan\n%%(diary-float t 4 1) Thursday thing\n* Standup\n<2026-12-04 Fri 09:00>\n";
  const fs = [{ name: 'plan.org', category: 'plan', text }];
  const v = agenda(fs, { start: day(2026, 12, 1), span: 14, today: day(2026, 12, 3), now: '12:00', timeGrid: false, prefix: undefined });
  assert.ok(v.days.some((d) => d.entries.some((e) => e.kind === 'sexp')), 'the agenda has the sexp entry');
  const out = agendaIcs(v, fs, { now: new Date(Date.UTC(2026, 11, 3, 12)) });
  assert.match(out, /SUMMARY:Thursday thing/);
  assert.match(out, /SUMMARY:Standup/);
});
