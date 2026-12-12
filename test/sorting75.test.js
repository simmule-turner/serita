// An agenda strategy with no keys, tags columns and the user-defined sort function in every view, checked against Emacs 30.1 / Org 9.7.11 (conformance round 175).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { agenda, todoList, tagsView, searchView } from '../core/agenda.js';
import { parseStrategy } from '../core/agenda-sort.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/emacs-sorting75.json', import.meta.url), 'utf8'));
const u = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
const norm = (t) => t.split('\n').filter((l) => !/ now - - /.test(l)).map((l) => l.replace(/ +$/, '')).join('\n').replace(/\n+$/, '');
const DEF = { agenda: '  %-12:c%?-12t% s', todo: '  %-12:c', tags: '  %-12:c', search: '  %-12:c' };

for (const c of fx.pairs) {
  test(`round 175: ${c.id}`, () => {
    const files = c.docs.map(([name, text], id) => ({ name, category: name.replace('.org', ''), text, id }));
    const got = agenda(files, { start: u(2026, 11, 26), span: 'day', today: u(2026, 11, 26), now: '09:30', diary: null, holidays: null, sorting: c.strategy ? parseStrategy(c.strategy) : null, ...(c.noGrid ? { timeGrid: false } : {}) }).text;
    assert.equal(norm(got), norm(c.want));
  });
}

const LEN = (a, b) => Math.sign(a.length - b.length);
const A = [{ name: 'ag.org', category: 'ag', text: fx.big, id: 0 }];
const day = (sorting, prefix) => agenda(A, { start: u(2026, 11, 26), span: 'day', today: u(2026, 11, 26), now: '21:45', diary: null, holidays: null, sorting, prefix }).text;
const want = (id) => fx.ud.find((x) => x.id === id).want;
const withUser = (view, user) => { const s = parseStrategy(`((${view} user-defined-up))`); s.user = user; return s; };
test('user-defined: the todo, tags and search views', () => {
  assert.equal(norm(todoList(A, { sorting: withUser('todo', LEN) }).text), norm(want('ud-todo')));
  assert.equal(norm(tagsView(A, { match: 'work|home', sorting: withUser('tags', LEN) }).text), norm(want('ud-tags')));
  assert.equal(norm(searchView(A, { words: 'task', sorting: withUser('search', LEN) }).text), norm(want('ud-search')));
});
test('user-defined: the tags column changes the lines shown, not the lines compared', () => {
  assert.equal(norm(day(withUser('agenda', LEN), { formats: DEF, icons: [], tagsColumn: 60 })), norm(want('ud-col60')));
  assert.equal(norm(day(withUser('agenda', LEN), { formats: DEF, icons: [], tagsColumn: -100 })), norm(want('ud-col100')));
  assert.equal(norm(day(withUser('agenda', LEN), { formats: { ...DEF, agenda: '  ' }, icons: [] })), norm(want('ud-noprefix')));
});
test('user-defined with no function set leaves the order as gathered', () => {
  assert.equal(norm(day(parseStrategy('((agenda user-defined-up))'), { formats: DEF, icons: [] })), norm(want('ud-unset')));
});
