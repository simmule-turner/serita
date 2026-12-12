// The agenda search with body lines (serita-agenda-search-context): the entries are the ones Emacs lists; each also carries the body lines that matched.
import test from 'node:test';
import assert from 'node:assert/strict';
import { searchView } from '../core/agenda.js';

const text = '* TODO Plan budget\nSome text about the budget here.\nnothing\nBudget again, budget twice.\n* Other\nbudget in the body only\n* Quiet\nnone\n';
const files = [{ name: 'a.org', category: 'a', text }];
const run = (words, extra = {}) => searchView(files, { words, ...extra });

test('without the option the entries carry no lines and the text is as Emacs lists it', () => {
  const v = run('budget');
  assert.equal(v.entries.length, 2);
  assert.ok(v.entries.every((e) => e.context === undefined));
});

test('the option adds the matching body lines with the spans of the words', () => {
  const v = run('budget', { context: true });
  const plan = v.entries.find((e) => e.title === 'Plan budget');
  assert.deepEqual(plan.context.map((c) => c.text), ['Some text about the budget here.', 'Budget again, budget twice.']);
  assert.deepEqual(plan.context[0].spans, [[20, 26]]);
  assert.deepEqual(plan.context[1].spans, [[0, 6], [14, 20]]);
  assert.deepEqual(v.entries.find((e) => e.title === 'Other').context.map((c) => c.text), ['budget in the body only']);
});

test('the option leaves the text of the view and the order unchanged', () => {
  assert.equal(run('budget', { context: true }).text, run('budget').text);
});

test('a boolean search marks only the words that must be present', () => {
  const v = run('+budget -nothing', { context: true });
  assert.deepEqual(v.entries.map((e) => e.title), ['Other']);
  const w = run('+twice -zzz', { context: true });
  assert.deepEqual(w.entries[0].context.map((c) => c.spans), [[[21, 26]]]);
});

test('a headline-only search lists no lines', () => {
  const v = run('*budget', { context: true });
  assert.ok(v.entries.length && v.entries.every((e) => !e.context));
});
