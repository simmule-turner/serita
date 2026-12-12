import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHabit, habitGraph, graphText, withGraph, HABIT_DEFAULTS } from '../core/habit.js';
import { agenda } from '../core/agenda.js';

const day = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
const files = (text) => [{ name: 'h.org', category: 'h', text, id: 1 }];
const HABIT = `* TODO Run
SCHEDULED: <2026-11-26 Thu .+1d/3d>
:PROPERTIES:
:STYLE: habit
:END:
:LOGBOOK:
- State "DONE"       from "TODO"       [2026-11-25 Wed 10:00]
- State "DONE"       from "TODO"       [2026-11-23 Mon 10:00]
:END:
`;

test('a habit graph is 29 cells with today and done days marked', () => {
  const spec = parseHabit({ title: 'Run', style: 'habit', scheduled: day(2026, 11, 26), schedText: '<2026-11-26 Thu .+1d/3d>', body: HABIT.split('\n').slice(1), done: ['DONE'] });
  const runs = habitGraph(spec, day(2026, 11, 26), HABIT_DEFAULTS);
  const text = graphText(runs);
  assert.equal(text.length, 29);
  assert.equal(text[21], '!');
  assert.equal(text[20], '*');
  assert.equal(text[18], '*');
  assert.equal(text.at(-1), ' ');
});

test('a habit without a repeater is an error as in Emacs', () => {
  assert.throws(() => parseHabit({ title: 'X', style: 'habit', scheduled: day(2026, 11, 26), schedText: '<2026-11-26 Thu>', body: [], done: false }), /Habit ‘X’ has no scheduled repeat period or has an incorrect one/);
});

test('the graph overwrites the agenda line at its column and the row has no label', () => {
  const a = agenda(files(HABIT), { start: day(2026, 11, 26), span: 'day', today: day(2026, 11, 26), now: '20:35', habits: { ...HABIT_DEFAULTS, today: day(2026, 11, 26) } });
  const line = a.text.split('\n').find((l) => l.includes('Run'));
  assert.match(line, /^  h: {10}TODO Run {1,}.* \* \*!/);
  assert.ok(!/Scheduled:/.test(line));
  assert.equal(withGraph('abc', [{ text: 'XY', face: null }], 5), 'abc  XY');
});

test('show-habits nil leaves habits out', () => {
  const a = agenda(files(HABIT), { start: day(2026, 11, 26), span: 'day', today: day(2026, 11, 26), habits: { ...HABIT_DEFAULTS, show: false } });
  assert.ok(!a.text.includes('Run'));
});
