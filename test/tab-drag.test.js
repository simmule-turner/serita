// TAB on a plain line, M-up / M-down / M-S-up / M-S-down and M-h on text, against what Emacs 30.1 with Org 9.7.11 did (test/fixtures/emacs-tab-drag.json).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tab } from '../core/indentline.js';
import { dragElement, dragLine, dragLines, elementAt } from '../core/elements.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/emacs-tab-drag.json', import.meta.url), 'utf8'));

test('tab: indenting a plain line matches Emacs', () => {
  for (const c of fx.tab) {
    const r = tab(c.text, c.pos) ?? { text: c.text, pos: c.pos };
    assert.equal(r.text, c.want, c.id);
    assert.equal(r.pos, c.wantPos, `${c.id} point`);
  }
});

test('drag: swapping elements and lines matches Emacs', () => {
  for (const c of fx.drag) {
    const dir = c.kind === 'up' || c.kind === 'sup' ? -1 : 1;
    const r = (c.kind[0] === 's' ? dragLine : dragElement)(c.text, c.pos, dir);
    if (c.error) { assert.ok(r.error, `${c.id} should fail`); continue; }
    assert.equal(r.error, undefined, c.id);
    assert.equal(r.text, c.want, c.id);
    assert.equal(r.pos, c.wantPos, `${c.id} point`);
  }
});

test('mark element: the element at point matches Emacs', () => {
  for (const c of fx.mark) assert.deepEqual(elementAt(c.text, c.pos), { begin: c.begin, end: c.end }, c.id);
});

test('drag: a count moves the line that many times and a negative one the other way', () => {
  assert.equal(dragLine('a\nb\nc\nd\n', 0, 1, 2).text, 'b\nc\na\nd\n');
  assert.equal(dragLine('a\nb\nc\nd\n', 6, 1, -2).text, 'a\nd\nb\nc\n');
});

test('tab: a line in a property drawer is aligned and a source block is left to its language', () => {
  assert.equal(tab(':PROPERTIES:\n:A: b\n:END:\n', 14).text, ':PROPERTIES:\n:A:        b\n:END:\n');
  assert.equal(tab('#+begin_src python\nx\n#+end_src\n', 20), null);
});

test('drag: M-up and M-down with a region move the lines it touches, as Emacs does', () => {
  const t = 'one two three\nfour five\n\nnext para line1\nnext para line2\n\nlast\n';
  assert.deepEqual(dragLines(t, 20, 4, 1), { text: '\none two three\nfour five\nnext para line1\nnext para line2\n\nlast\n', point: 24, mark: 1 });
  assert.deepEqual(dragLines(t, 20, 4, -1), { text: t, point: 23, mark: 0 });
});
