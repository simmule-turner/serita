// The interpreter's Lisp forms and functions against what Emacs 30.1 printed for the same expressions (test/fixtures/oracle/lisp-forms.json).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeLisp } from '../core/elisp.js';
import { readForms } from '../core/lisp-read.js';
import { show } from '../core/lisp-lib.js';

const cases = JSON.parse(readFileSync(new URL('./fixtures/oracle/lisp-forms.json', import.meta.url), 'utf8'));
const run = (q) => {
  try { return show(makeLisp([]).evaluateIn(readForms(q, { floats: true }), new Map()), true); } catch (e) {
    if (e.cond === undefined) throw e;
    return `(err ${show([{ sym: e.cond }, ...(e.data ?? [])], true)})`;
  }
};
for (const c of cases) test(`lisp: ${c.id}`, () => assert.equal(run(c.q), c.want));
