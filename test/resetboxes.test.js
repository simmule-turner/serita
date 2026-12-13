// org-reset-checkbox-state-subtree against the Emacs 30.1 / Org 9.7.11 results of run 0.1.190 (test/fixtures/emacs-reset-boxes.json).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resetCheckboxes } from '../core/outline-edit.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/emacs-reset-boxes.json', import.meta.url), 'utf8'));

test('resetting the boxes of an entry gives what Emacs gives', () => {
  for (const c of fixture.cases) {
    const at = c.input.indexOf(c.after) + c.after.length;
    const line = c.input.slice(0, at).split('\n').length - 1;
    assert.equal(resetCheckboxes(c.input, line), c.text, c.id);
  }
});

test('before the first heading there is no tree', () => {
  assert.throws(() => resetCheckboxes('text\n- [X] a\n* H\n- [X] b\n', 0), /Not inside a tree/);
});
