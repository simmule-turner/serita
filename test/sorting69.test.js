// org-agenda-sorting-strategy checked against Emacs 30.1 / Org 9.7.11 (conformance round 169): every sort key in each view.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { agenda, todoList, tagsView, searchView } from '../core/agenda.js';
import { parseStrategy } from '../core/agenda-sort.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/emacs-sorting69.json', import.meta.url), 'utf8'));
const files = [{ name: 'ag.org', category: 'ag', text: fx.files.OA, id: 1 }, { name: 'other.org', category: 'other', text: fx.files.OB, id: 2 }];
const u = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
const strip = (t) => t.split('\n').filter((l) => !/ now - - /.test(l)).join('\n').replace(/\n+$/, '') + '\n';

for (const c of fx.cases) {
  test(`sorting: ${c.id}`, () => {
    const sorting = c.strategy ? parseStrategy(c.strategy) : null;
    const o = { start: u(2026, 11, 26), span: 'day', today: u(2026, 11, 26), now: '17:37', diary: null, holidays: null, sorting };
    const got = c.id.startsWith('week') ? agenda(files, { ...o, start: u(2026, 11, 23), span: 'week' }).text
      : c.view === 'day' ? agenda(files, o).text
        : c.view === 'todo' ? todoList(files, { sorting }).text
          : c.view === 'tags' ? tagsView(files, { match: 'work', sorting }).text
            : searchView(files, { words: 'task', sorting }).text;
    assert.equal(strip(got), c.want);
  });
}

test('a strategy that is not one is refused', () => {
  assert.throws(() => parseStrategy('((agenda no-such-key))'), /not a sorting key/);
  assert.throws(() => parseStrategy('((calendar time-up))'), /not a view/);
  assert.equal(parseStrategy(''), null);
  assert.deepEqual(parseStrategy("'((todo alpha-up))"), { todo: ['alpha-up'] });
});
