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

// Conformance 0.1.177: a function that closes over a let variable keeps the variable (Emacs 30.1, Org 9.7.11).
import { todoList } from '../core/agenda.js';
import { show } from '../core/lisp-lib.js';
const DOC = '* TODO charlie task\n* TODO alpha task\n* TODO bravo task\n* TODO delta task\n* TODO echo task\n';
const todoOrder = (fn) => {
  const sorting = parseStrategy("((todo user-defined-up))");
  sorting.user = fn;
  return todoList([{ name: 'ag.org', category: 'ag', text: DOC, id: 1 }], { sorting }).text.split('\n').filter((l) => /^ +ag: +TODO /.test(l)).map((l) => l.replace(/^.*TODO /, ''));
};
const CLOSURES = {
  'const-neg': ['(let ((k -1)) (lambda (a b) k))', ['echo task', 'delta task', 'bravo task', 'alpha task', 'charlie task'], '#[(a b) (k) ((k . -1))]'],
  'const-pos': ['(let ((k 1)) (lambda (a b) k))', ['charlie task', 'alpha task', 'bravo task', 'delta task', 'echo task'], '#[(a b) (k) ((k . 1))]'],
  counter: ['(let ((n 0)) (lambda (a b) (setq n (1+ n)) (if (> n 3) 1 -1)))', ['delta task', 'bravo task', 'alpha task', 'charlie task', 'echo task'], '#[(a b) ((setq n (1+ n)) (if (> n 3) 1 -1)) ((n . 6))]'],
  order: ['(let ((order \'("echo" "alpha" "delta"))) (lambda (a b) (let ((ia (or (cl-position-if (lambda (w) (string-match-p w a)) order) 9)) (ib (or (cl-position-if (lambda (w) (string-match-p w b)) order) 9))) (cond ((< ia ib) -1) ((> ia ib) 1)))))', ['echo task', 'alpha task', 'delta task', 'charlie task', 'bravo task'], null],
};
for (const [id, [text, want, printed]] of Object.entries(CLOSURES)) {
  test(`oracle 0.1.177: closure over a let variable, ${id}`, () => {
    const f = cmp178(text);
    assert.deepEqual(todoOrder(f), want);
    if (printed) assert.equal(show(f.value()), printed);
  });
}
test('a plain lambda prints with t as its environment, and the closure is the same one on the next call', () => {
  assert.equal(show(cmp178('(lambda (a b) k)').value()), '#[(a b) (k) (t)]');
  const f = cmp178('(let ((n 0)) (lambda (a b) (setq n (1+ n)) (if (> n 1) 1 -1)))');
  assert.equal(f('a', 'b'), -1);
  assert.equal(cmp178('(let ((n 0)) (lambda (a b) (setq n (1+ n)) (if (> n 1) 1 -1)))')('a', 'b'), 1);
});
