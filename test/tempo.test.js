// org-tempo templates against the Emacs 30.1 / Org 9.7.11 results of run 0.1.189 (test/fixtures/emacs-tempo.json).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { expandTemplate } from '../core/tempo.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/emacs-tempo.json', import.meta.url), 'utf8'));

test('every template key expands, or does not, as in Emacs', () => {
  for (const c of fixture.cases) {
    const pos = c.input.indexOf(c.after) + c.after.length;
    const out = expandTemplate(c.input, pos, { file: '.' });
    if (c.text === c.input) { assert.equal(out, null, `${c.id}: nothing is expanded`); continue; }
    assert.ok(out && out.text !== undefined, `${c.id}: expands`);
    assert.equal(out.text, c.text, `${c.id}: text`);
    assert.equal(out.point, c.point, `${c.id}: point`);
  }
});

test('<I asks for a file first', () => {
  assert.deepEqual(expandTemplate('<I', 2), { ask: 'Include file: ' });
});

test('no expansion inside a source block', () => {
  assert.equal(expandTemplate('#+begin_src sh\n<s\n#+end_src\n', 17), null);
  assert.ok(expandTemplate('#+begin_src sh\n#+end_src\n<s\n', 27));
});

test('a block in a nested list item keeps the typed indent', () => {
  const t = '- a\n  - b\n    <q';
  assert.equal(expandTemplate(t, t.length).text, '- a\n  - b\n    #+begin_quote\n\n    #+end_quote');
});
