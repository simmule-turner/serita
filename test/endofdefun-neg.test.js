import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { orgEndOfDefun } from '../core/defun.js';

// Emacs 30.1 (conformance 0.1.160): C-u -1, C-u -2 and C-u -3 C-M-e at every line of the structures of rounds 0.1.149 and 0.1.150, at columns 0 and 2.
// Each case: text, line, column, count, where point is left (0-based), and the error Emacs gave, if any.
const cases = JSON.parse(readFileSync(new URL('./fixtures/emacs-endofdefun-neg.json', import.meta.url), 'utf8'));
test('C-u negative C-M-e matches Emacs in all cases', () => {
  const wrong = [];
  for (const [text, ln, col, n, pos, err] of cases) {
    let p = 0;
    for (let i = 1; i < ln; i++) p = text.indexOf('\n', p) + 1;
    const r = orgEndOfDefun(text, p + col, n);
    if (r.pos !== pos || (r.error ?? null) !== err) wrong.push(`${JSON.stringify(text)} ${ln}:${col} n=${n}`);
  }
  assert.deepEqual(wrong, []);
});
