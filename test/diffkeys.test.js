import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nextHunk, prevHunk, nextFile, prevFile } from '../core/diffmode.js';

// Emacs 30.1 (conformance 0.1.153): each key at every line of three diffs, at columns 0, 3 and the end of the line.
const cases = JSON.parse(readFileSync(new URL('./fixtures/emacs-diffkeys.json', import.meta.url), 'utf8'));
const MOVE = { n: nextHunk, 'M-n': nextHunk, TAB: nextHunk, p: prevHunk, 'M-p': prevHunk, N: nextFile, 'M-N': nextFile, P: prevFile, 'M-P': prevFile };
const MESSAGE = { n: 'No next hunk', 'M-n': 'No next hunk', TAB: 'No next hunk', p: 'No previous hunk', 'M-p': 'No previous hunk', N: 'No next file', 'M-N': 'No next file', P: 'No previous file', 'M-P': 'No previous file' };
const offsetOf = (text, line, col) => {
  const rows = text.split('\n');
  let at = 0;
  for (let i = 0; i < line - 1; i++) at += rows[i].length + 1;
  return at + Math.min(col, (rows[line - 1] ?? '').length);
};
for (const c of cases) {
  test(`diff keys ${c.id}`, () => {
    for (const [line, col, err, newLine, newCol] of c.rows) {
      const p = offsetOf(c.text, line, col);
      const to = MOVE[c.key](c.text, p);
      if (err !== null) { assert.equal(to, null, `line ${line} col ${col}`); assert.equal(MESSAGE[c.key], err); continue; }
      assert.equal(to, offsetOf(c.text, newLine, newCol), `line ${line} col ${col}`);
    }
  });
}
