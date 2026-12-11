import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { killHunk, killFile } from '../core/diffmode.js';

// Emacs 30.1 (conformance 0.1.150 and 0.1.159): diff-hunk-kill (k) and diff-file-kill (K) at each line of six diffs, at columns 0 and 3.
const cases = JSON.parse(readFileSync(new URL('./fixtures/emacs-diffkill.json', import.meta.url), 'utf8'));
const at = (text, line, col) => { let p = 0; for (let i = 1; i < line; i++) p = text.indexOf('\n', p) + 1; const end = text.indexOf('\n', p); return Math.min(p + col, end < 0 ? text.length : end); };
for (const c of cases) {
  test(`diff ${c.key} ${c.id}`, () => {
    const r = (c.key === 'k' ? killHunk : killFile)(c.text, at(c.text, c.line, c.col));
    if (c.err) { assert.equal(r.error, c.err); return; }
    assert.equal(r.error, undefined);
    assert.equal(r.text, c.after);
    assert.equal(r.killed, c.kill);
    const before = r.text.slice(0, r.point);
    assert.equal(before.split('\n').length, c.ptLine);
    assert.equal(before.length - (before.lastIndexOf('\n') + 1), c.ptCol);
  });
}
