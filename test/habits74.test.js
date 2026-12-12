// The habit graph, its place in the agenda line and its options, checked against Emacs 30.1 / Org 9.7.11 (conformance round 174).
// The agenda date was 2026-11-26; the graph's window follows the clock of the run, 2026-12-12, so that date is the habit "today".
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { agenda } from '../core/agenda.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/emacs-habits74.json', import.meta.url), 'utf8'));
const u = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
const norm = (t) => t.split('\n').filter((l) => !/ now - - /.test(l) && !/^ +\d+:00\.{6} -+$/.test(l)).join('\n').replace(/\n+$/, '');

for (const c of fx) {
  test(`round 174: ${c.id}`, () => {
    const week = c.span === 'week';
    const got = agenda([{ name: 'ag.org', category: 'ag', text: c.text, id: 1 }], { start: week ? u(2026, 11, 23) : u(2026, 11, 26), span: c.span, today: u(2026, 11, 26), now: '20:35', diary: null, holidays: null,
      habits: { today: u(2026, 12, 12), ...c.habits }, ...c.rest }).text;
    assert.equal(norm(got), norm(c.want));
  });
}
