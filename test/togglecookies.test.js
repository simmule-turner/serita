// Toggling a checkbox against Emacs 30.1 (conformance v0.1.191, tb-*): which cookies are recounted, the C-u toggle, and C-c C-c on a CLOCK line.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../core/lists.js';
import * as oe from '../core/outline-edit.js';
import { updateClockLine } from '../core/clock.js';

const F = JSON.parse(readFileSync(new URL('./fixtures/emacs-toggle-cookies.json', import.meta.url), 'utf8'));

for (const [id, c] of Object.entries(F)) {
  if (/radio|target/.test(id)) continue; // C-c C-c on a target or radio target: Serita keeps radio links from the text, nothing to run
  test(`Emacs toggle: ${id}`, () => {
    const at = c.input.indexOf(c.find) + c.find.length;
    const before = c.input.slice(0, at).split('\n');
    const line = before.length - 1; const col = before.at(-1).length;
    let got;
    try {
      if (/'\(4\)/.test(c.form)) got = L.boxCommand(c.input, line, col, { list: 4 })?.text;
      else if (/clock/.test(id)) got = updateClockLine(c.input, line)?.text;
      else got = oe.toggleCheckbox(c.input, line, { hierarchical: id !== 'tb-ancestors-flat', lenient: /org-toggle-checkbox/.test(c.form) })?.text;
    } catch (e) { got = undefined; assert.ok(c.error, `${id} threw ${e.message}`); return; }
    if (c.error) { assert.ok(got === undefined || got === c.input, `${id} should do nothing`); return; }
    assert.equal(got ?? c.input, c.text);
  });
}
