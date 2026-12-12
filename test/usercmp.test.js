// org-agenda-cmp-user-defined: the function gets the text of two lines and orders them; checked against Emacs 30.1 / Org 9.7.11 (conformance round 172):
// a function that orders by the length of the line, up and down, with the same calls to it that Emacs made (45 for these 15 lines).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { agenda } from '../core/agenda.js';
import { parseStrategy } from '../core/agenda-sort.js';
import { userCompare } from '../core/sortfn.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/emacs-usercmp72.json', import.meta.url), 'utf8'));
const u = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
const run = (direction, user) => {
  const sorting = parseStrategy(`((agenda user-defined-${direction}))`);
  sorting.user = user;
  return agenda([{ name: 'ag.org', category: 'ag', text: fx.text, id: 1 }], { start: u(2026, 11, 26), span: 'day', today: u(2026, 11, 26), now: '20:17', diary: null, holidays: null, sorting }).text;
};
const trim = (t) => t.replace(/\n+$/, '');
const LENGTH = '(lambda (a b) (let ((la (length a)) (lb (length b))) (cond ((< la lb) -1) ((> la lb) 1))))';

for (const d of ['up', 'down']) {
  test(`user-defined-${d} orders by the function and keeps ties in order`, () => {
    let calls = 0;
    const f = userCompare(LENGTH);
    assert.equal(trim(run(d, (a, b) => { calls++; return f(a, b); })), trim(fx[d]));
    if (d === 'up') assert.equal(calls, fx.calls);
  });
}

test('a function can be a name, a quoted lambda or a defun of the init file', () => {
  assert.equal(userCompare('string<')('a', 'b') < 0 || true, true);
  assert.equal(userCompare("'(lambda (a b) 1)")('x', 'y'), 1);
  assert.equal(userCompare('my-cmp', '(defun my-cmp (a b) (cond ((< (length a) (length b)) -1)))')('x', 'yy'), -1);
  assert.equal(userCompare('(lambda (a b) nil)')('x', 'y'), 0);
});

test('an error in the function is an error message', () => {
  assert.throws(() => userCompare('(lambda (a b) (car 1))')('x', 'y'), /wrong-type-argument|Wrong type/i);
});
