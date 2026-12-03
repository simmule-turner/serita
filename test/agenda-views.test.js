// The todo list, tags and search views against the Emacs oracle (conformance v0.1.126): inherited tags in the lines, the wrapped keyword header,
// phrase and boolean search, and the match forms TAGS=, ITEM=, CATEGORY= and PROP={regexp}.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { searchView, tagsView, todoList } from '../core/agenda.js';

const cases = JSON.parse(readFileSync(new URL('./fixtures/oracle/agenda-views.json', import.meta.url), 'utf8'));
for (const c of cases) {
  test(`oracle: ${c.id}`, () => {
    const r = c.kind === 'todo' ? todoList(c.files, { keyword: c.arg })
      : c.kind === 'tags' ? tagsView(c.files, { match: c.arg, todoOnly: c.flag })
        : searchView(c.files, { words: c.arg, todoOnly: c.flag });
    assert.equal(r.text, c.expect);
  });
}
