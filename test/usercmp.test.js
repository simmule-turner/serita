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
  assert.throws(() => userCompare('string<')('a', 'b'), /number-or-marker-p, t/); // string< answers t, which Emacs 30.1 rejects (conformance 0.1.178)
  assert.equal(userCompare("'(lambda (a b) 1)")('x', 'y'), 1);
  assert.equal(userCompare('my-cmp', '(defun my-cmp (a b) (cond ((< (length a) (length b)) -1)))')('x', 'yy'), -1);
  assert.equal(userCompare('(lambda (a b) nil)')('x', 'y'), 0);
});

test('an error in the function is an error message', () => {
  assert.throws(() => userCompare('(lambda (a b) (car 1))')('x', 'y'), /wrong-type-argument|Wrong type/i);
});

// Conformance 0.1.178: the values a user-defined function may return (Emacs 30.1, Org 9.7.11).
import { userCompare as cmp178 } from '../core/sortfn.js';
test('oracle 0.1.178: only 1 and -1 order a pair; nil and other numbers tie; other values are errors', () => {
  const run = (v) => cmp178(`(lambda (a b) ${v})`)('a', 'b');
  assert.equal(run('1'), 1);
  assert.equal(run('-1'), -1);
  for (const v of ['2', '-2', '100', '0', 'nil']) assert.equal(run(v), 0, v);
  assert.throws(() => run('"x"'), /Wrong type argument: number-or-marker-p, "x"/);
  assert.throws(() => run('t'), /number-or-marker-p, t$/);
  assert.throws(() => run("'(1)"), /number-or-marker-p, \(1\)$/);
  assert.throws(() => run("'foo"), /number-or-marker-p, foo$/);
});
