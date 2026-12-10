import test from 'node:test';
import assert from 'node:assert/strict';
import { diffFaces, nextHunk, prevHunk } from '../core/diffmode.js';
import { diffBufferText } from '../core/udiff.js';

const lines = Array.from({ length: 30 }, (_, i) => `line ${i + 1}\n`).join('');
const text = diffBufferText('/tmp/c111/d.txt', 'd.txt', lines, `TOP\n${lines}BOTTOM\n`, 'DATE');

test('the faces of every line of a *Diff* buffer, as Emacs 30.1 gave them', () => {
  const f = diffFaces(text).map((x) => x.line);
  assert.deepEqual(f, ['header', 'header', 'header', 'hunk', 'added', 'context', 'context', 'context', 'hunk', 'context', 'context', 'context', 'added', 'context', 'context', 'context']);
  assert.deepEqual(diffFaces(text)[4].spans, [{ from: 0, to: 1, cls: 'df-ind-added' }]);
  assert.equal(diffFaces(text)[1].spans[0].from, 4); // the file name after "--- " has the file-header face
});
test('a removed line that starts with dashes inside a hunk is not a file header', () => {
  const t = '@@ -1,2 +1 @@\n--- gone\n keep\n';
  assert.deepEqual(diffFaces(t).map((x) => x.line), ['hunk', 'removed', 'context', 'context']);
});
test('n and p move between the "@@" lines', () => {
  const first = text.indexOf('@@');
  const second = text.indexOf('\n@@', first) + 1;
  assert.equal(nextHunk(text, 0), first);
  assert.equal(nextHunk(text, first), second);
  assert.equal(prevHunk(text, second + 3), first);
  assert.equal(prevHunk(text, first), null);
});
test('n on the "@@" line of the last hunk goes to the end of that hunk, as Emacs 30.1 did (0.1.149)', () => {
  const second = text.indexOf('\n@@', text.indexOf('@@')) + 1;
  const end = text.indexOf('BOTTOM\n') + 'BOTTOM\n'.length;
  assert.equal(nextHunk(text, second), end);
  assert.equal(nextHunk(text, end), null);
  assert.equal(nextHunk(text, second + text.slice(second).indexOf('\n') + 1), null); // inside the hunk: "No next hunk", point stays
  assert.equal(nextHunk(text, text.length), null);
});
test('p from inside or after the last hunk goes to its "@@" line; from the first hunk it is null', () => {
  const first = text.indexOf('@@');
  const second = text.indexOf('\n@@', first) + 1;
  assert.equal(prevHunk(text, second + 20), second);
  assert.equal(prevHunk(text, text.length), second);
  assert.equal(prevHunk(text, 0), null);
  assert.equal(prevHunk(text, first), null);
});
