// org-agenda-sorting-strategy, follow-ups checked against Emacs 30.1 / Org 9.7.11 (conformance round 172): the TODO and tags views with deadlines and
// schedules, inherited tags, accents, two TODO sequences, habits, and the diary and holidays in a sorted agenda.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { agenda, todoList, tagsView, searchView } from '../core/agenda.js';
import { parseStrategy } from '../core/agenda-sort.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/emacs-sorting72.json', import.meta.url), 'utf8'));
const u = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
const strip = (t) => t.split('\n').filter((l) => !/ now - - /.test(l)).join('\n').replace(/\n+$/, '') + '\n';

for (const c of fx.cases) {
  test(`sorting 172: ${c.id}`, () => {
    const files = fx.files[c.set].map((f, id) => ({ ...f, id }));
    const sorting = c.strategy ? parseStrategy(c.strategy) : null;
    const o = { start: u(2026, 11, 26), span: 'day', today: u(2026, 11, 26), now: '17:37', diary: null, holidays: null, sorting, ...(c.diary ? { diary: { text: fx.diary, style: 'american' }, holidays: {} } : {}), ...(c.timeGrid === false ? { timeGrid: false } : {}) };
    const got = c.view === 'week' ? agenda(files, { ...o, start: u(2026, 11, 23), span: 'week' }).text
      : c.view === 'day' ? agenda(files, o).text
        : c.view === 'todo' ? todoList(files, { sorting }).text
          : c.view === 'tags' ? tagsView(files, { match: c.match, sorting }).text
            : searchView(files, { words: c.words, sorting }).text;
    assert.equal(strip(got), c.want);
  });
}
