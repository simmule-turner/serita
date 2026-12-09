import test from 'node:test';
import assert from 'node:assert/strict';
import { diffBufferText, unifiedDiff } from '../core/udiff.js';

test('the *Diff* text matches the Emacs 30.1 probe (diff-buffer-with-file)', () => {
  const t = diffBufferText('/tmp/c111/d.txt', 'd.txt', 'one\ntwo\nthree\n', 'NEW\none\ntwo\nthree\n', 'DATE', 'buffer-content-soBWJi');
  assert.equal(t, 'diff -u --label /tmp/c111/d.txt --label \\#\\<buffer\\ d.txt\\> /tmp/c111/d.txt /tmp/buffer-content-soBWJi\n--- /tmp/c111/d.txt\n+++ #<buffer d.txt>\n@@ -1,3 +1,4 @@\n+NEW\n one\n two\n three\n\nDiff finished.  DATE\n');
});
test('equal texts say no differences', () => {
  assert.match(diffBufferText('/a', 'a', 'x\n', 'x\n', 'D'), /\nDiff finished \(no differences\)\.  D\n$/);
});
test('a missing final newline is marked', () => {
  assert.equal(unifiedDiff('a\nb\n', 'a\nb'), '@@ -1,2 +1,2 @@\n a\n-b\n+b\n\\ No newline at end of file\n');
});
