// C-c C-c on a statistics cookie against the Emacs 30.1 (Org 9.7.11) answers of conformance round 0.1.228: a cookie of a heading, an item or a line of
// text counts again wherever the heading sits and whatever is under it. A case is the buffer, the commands Emacs ran and the text it ended with.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const E = await import(new URL('../core/outline-edit.js', import.meta.url).href);
const fixture = JSON.parse(readFileSync(new URL('./fixtures/emacs-228.json', import.meta.url), 'utf8'));
const lcOf = (c) => ({ ln: Number(/forward-line (\d+)/.exec(c.body)?.[1] ?? 0), col: Number(/forward-char (\d+)/.exec(c.body)?.[1] ?? 0) });

test('C-c C-c on a cookie counts it again under every setting like Emacs 30.1', () => {
  const cases = Object.entries(fixture);
  assert.ok(cases.length > 170);
  const hb = (c) => /org-checkbox-hierarchical-statistics (nil|t)/.exec(c.body)?.[1];
  const ht = (c) => /org-hierarchical-todo-statistics (nil|t)/.exec(c.body)?.[1];
  try {
    for (const [id, c] of cases) {
      E.checkboxHierarchyFrom(() => hb(c) !== 'nil');
      E.todoStatisticsFrom(() => ({ hierarchical: ht(c) !== 'nil', provide: 't', column: -77 }));
      const { ln, col } = lcOf(c);
      const got = (E.updateCookieAt(c.text, ln, col, { click: true }) ?? E.setTags(c.text, ln, ['zz'], -77)).text;
      assert.equal(got, c.exp, id);
    }
  } finally {
    E.checkboxHierarchyFrom(() => true);
    E.todoStatisticsFrom(() => ({ hierarchical: true, provide: 't', column: -77 }));
  }
});
