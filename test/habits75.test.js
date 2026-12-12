// The habit graph's first completion and always-green, and the priority habits get, checked against Emacs 30.1 / Org 9.7.11 (conformance round 175).
// A day number counts from 1970-01-01 here; `today` in the fixture is 2026-11-26.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { habitGraph, graphText, habitAdjust } from '../core/habit.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/emacs-habits75.json', import.meta.url), 'utf8'));
const day = (n) => new Date(n * 86400000);
const L = { clear: 'c', 'clear-future': 'C', ready: 'r', 'ready-future': 'R', alert: 'a', 'alert-future': 'A', overdue: 'o', 'overdue-future': 'O' };

for (const c of fx.graphs) {
  test(`round 175 graph: ${c.id}`, () => {
    const runs = habitGraph(c.habit, day(fx.today), c.opts);
    assert.equal(graphText(runs), c.text);
    assert.equal(runs.map((r) => (r.face ? L[r.face] : '-').repeat(r.text.length)).join(''), c.faces);
  });
}
test('the priority a habit adds follows Emacs for 55 habits', () => {
  for (const p of fx.priorities) {
    const sched = fx.today + p.s - 0;
    assert.equal(1000 + habitAdjust({ sched, deadline: p.dl === null ? null : fx.today + p.dl }, day(fx.today)), p.want, p.id);
  }
});
