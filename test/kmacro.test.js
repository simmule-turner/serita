import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatCounter, lineStartsIn } from '../core/kmacro.js';

// Expected values are what Emacs 30.1 answered in conformance 0.1.163 (x63-m-ctr*, x63-m-reg*).
test('the counter is printed with its format', () => {
  assert.equal(formatCounter('%d', 3), '3');
  assert.equal(formatCounter('%03d', 2), '002');
  assert.equal(formatCounter('x%02d-', 9), 'x09-');
  assert.equal(formatCounter('x%02d-', 11), 'x11-');
  assert.equal(formatCounter('%d%%', 1), '1%');
  assert.equal(formatCounter('abc', 1), 'abc');
  assert.equal(formatCounter('', 0), '0');
});
const T = 'abcdef\nghijkl\nmnopqr\nstuvwx\n';
test('a macro is applied to the lines that begin inside the region', () => {
  assert.deepEqual(lineStartsIn(T, 7, 21), [7, 14]); // l23: lines 2 and 3
  assert.deepEqual(lineStartsIn(T, 9, 16), [14]); // mid: only line 3 begins inside
  assert.deepEqual(lineStartsIn(T, 2, 2), []); // an empty region
  assert.deepEqual(lineStartsIn(T, 0, 14), [0, 7]); // col0: the line that begins at the end is left out
  assert.deepEqual(lineStartsIn(T, 0, 27), [0, 7, 14, 21]);
});
