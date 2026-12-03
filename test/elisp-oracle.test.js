import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeLisp } from '../core/elisp.js';
import { readForms } from '../core/lisp-read.js';
import { show, errorMessage } from '../core/lisp-lib.js';

// Each case is an expression Emacs 30.1 evaluated (conformance v0.1.121 and v0.1.122) and the text it printed with %S; an error case expects the message Emacs gave.
const cases = JSON.parse(fs.readFileSync(new URL('./fixtures/oracle/elisp.json', import.meta.url), 'utf8'));
const run = (src) => { try { return show(makeLisp([]).evaluateIn(readForms(src, { floats: true })), true); } catch (e) { return `ERR ${errorMessage(e)}`; } };

for (const c of cases) test(`Emacs gives the same for ${c.id}`, () => assert.equal(run(c.expr), c.expect));

test('integers stay apart from floats', () => {
  assert.equal(run('(list (/ 7 2) (/ 7 2.0) (* 2 3) (* 2 3.0) (+ 1 1.5))'), '(3 3.5 6 6.0 2.5)');
  assert.equal(run('(expt 2 100)'), '1267650600228229401496703205376');
});
test('unknown forms are errors that name them', () => assert.equal(run('(no-such-function 1)'), 'ERR Symbol’s function definition is void: no-such-function'));
