// The agenda's keys without a screen, against Emacs 30.1 (conformance 0.1.244 ak-*, al-*): moving a date, rows kept in step, the clock report.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AGENDA_KEYS, followEdit, moveEntryDate } from '../core/agenda-keys.js';
import { agendaClockReport } from '../core/clocktable.js';
import { agenda } from '../core/agenda.js';

const read = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));
const day = (s) => new Date(`${s}T00:00:00Z`);
const today = day('2026-11-26');
const doc = '#+TODO: TODO NEXT | DONE\n* TODO Sched today :work:\nSCHEDULED: <2026-11-26 Thu>\n* TODO Late one\nDEADLINE: <2026-11-24 Tue>\n* Meeting\n<2026-11-26 Thu 14:00>\n';
const entries = () => agenda([{ category: 'x', text: doc }], { start: today, span: 'day', today }).days[0].entries;

test('S-right and S-left move the date of the entry; a past date goes to today, C-u moves an hour and C-u C-u five minutes', () => {
  for (const [title, dir, o, want] of [['Sched today', 1, {}, '<2026-11-27 Fri>'], ['Sched today', -1, {}, '<2026-11-25 Wed>'], ['Late one', 1, {}, '<2026-11-26 Thu>'], ['Late one', -1, {}, '<2026-11-23 Mon>'],
    ['Late one', 1, { unit: 'hour' }, '<2026-11-24 Tue>'], ['Meeting', 1, { unit: 'hour' }, '<2026-11-26 Thu 15:00>'], ['Meeting', 1, { unit: 'minute' }, '<2026-11-26 Thu 14:05>']]) {
    const r = moveEntryDate(doc, entries().find((e) => e.title === title), dir, { today, ...o });
    assert.equal(r.stamp, want, title);
    assert.ok(r.text.includes(want));
  }
});
test('the rows follow an edit that keeps the headings, and give up when one goes', () => {
  const es = entries();
  const after = doc.replace('* TODO Sched today :work:\n', '* DONE [#A] Sched today :work:new:\nCLOSED: [2026-11-26 Thu 09:00]\n:LOGBOOK:\n:END:\n');
  assert.ok(followEdit(es, doc, after));
  const one = es.find((e) => e.title === 'Sched today');
  assert.deepEqual([one.todo, one.priority, one.tags, one.done], ['DONE', 'A', ['work', 'new'], true]);
  assert.equal(after.split('\n')[es.find((e) => e.title === 'Meeting').line], '* Meeting');
  assert.equal(followEdit(entries(), doc, doc.replace('* Meeting\n', '')), null);
});
test('the clock report is the table Emacs puts under the agenda', () => {
  const { log } = read('agenda-rules-244.json');
  const clean = (l) => l.replace(/\[\[[^\]]*\]\[([^\]]*)\]\]/g, '$1').replace(/ +\|/g, ' |').replace(/\| +/g, '| ').replace(/-+/g, '-');
  for (const c of read('clock-report-244.json').cases) {
    const got = agendaClockReport([{ name: c.name, text: log }], day(c.week ? '2026-11-23' : '2026-11-26'), day(c.week ? '2026-11-30' : '2026-11-27'), c.plist, today);
    assert.deepEqual(got.map(clean), c.want, c.name);
  }
});
test('no key is also the start of a longer one', () => {
  const keys = Object.keys(AGENDA_KEYS);
  for (const k of keys) assert.ok(!keys.some((x) => x.startsWith(`${k} `)), k);
});
