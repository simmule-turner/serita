// Priority ranges, the time grid and habits in a sorted agenda, checked against Emacs 30.1 / Org 9.7.11 (conformance round 173). A habit's graph is not drawn,
// so a habit case compares the order of its lines.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { agenda, todoList } from '../core/agenda.js';
import { parseStrategy } from '../core/agenda-sort.js';
import { parseTimeGrid } from '../core/timegrid.js';
import { configurePriority, parseCode, stepCode } from '../core/priority.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/emacs-sorting73.json', import.meta.url), 'utf8'));
const u = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
const tokens = (t) => t.split('\n').map((l) => (/Habit/.test(l) ? l.match(/Habit \w+/)[0] : l.replace(/\s+/g, ' ').trim())).join('|');

for (const c of fx.cases) {
  test(`round 173: ${c.id}`, () => {
    const files = fx.files[c.set].map((f, id) => ({ ...f, id }));
    configurePriority(c.prio ?? {});
    try {
      const sorting = c.strategy ? parseStrategy(c.strategy) : null;
      if (sorting && c.late) sorting.late = c.late;
      const got = c.span === 'todo' ? todoList(files, { sorting }).text
        : agenda(files, { start: c.span === 'day' ? u(2026, 11, 26) : u(2026, 11, 23), span: c.span, today: u(2026, 11, 26), now: c.now ?? '20:35', diary: null, holidays: null, sorting,
          habits: !!c.habits, ...(c.grid ? { grid: parseTimeGrid(c.grid) } : {}), ...(c.nowShown === false ? { nowShown: false } : {}), ...(c.nowText ? { nowText: c.nowText } : {}) }).text;
      const noNow = (t) => (c.now ? t.split('\n').filter((l) => !/ now - - /.test(l)).join('\n') : t);
      const g = noNow(got.replace(/\n+$/, ''));
      if (c.tokens) assert.equal(tokens(g), tokens(c.want)); else assert.equal(g.trim(), noNow(c.want).trim());
    } finally { configurePriority({}); }
  });
}

test('priority settings: letters or numbers, stepping and removing', () => {
  assert.equal(parseCode('?E'), 69);
  assert.equal(parseCode('5'), 5);
  assert.equal(parseCode('nil'), null);
  configurePriority({ highest: 1, lowest: 9, def: 5 });
  assert.equal(stepCode('5', -1), '4');
  assert.equal(stepCode('5', 1), '6');
  assert.equal(stepCode(null, -1), '9');
  assert.equal(stepCode('1', -1), null);
  configurePriority({ highest: 66, lowest: 68, def: 67 });
  assert.equal(stepCode(null, 1), 'B');
  assert.equal(stepCode('D', 1), null);
  configurePriority({});
});

test('time grid text: hours, strings and flags', () => {
  const g = parseTimeGrid('\'((weekly remove-match) (900 1330) "..." "--")');
  assert.deepEqual([...g.flags], ['weekly', 'remove-match']);
  assert.deepEqual(g.times, ['09:00', '13:30']);
  assert.throws(() => parseTimeGrid('((hourly) (900) "." "-")'), /daily, weekly/);
  assert.throws(() => parseTimeGrid('((daily) (990) "." "-")'), /times/);
  assert.equal(parseTimeGrid('nil'), null);
});
