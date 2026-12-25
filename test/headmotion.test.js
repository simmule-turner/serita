import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../core/outline.js';
import { visibleHeading, sameLevelHeading, upHeading, toggleComment, structureTemplate } from '../core/headmotion.js';

const T = '* A\ntext\n** A1\n** A2\n*** A2x\n* B\n** B1\n';
const heads = analyze(T).heads;

test('next and previous visible heading skip hidden ones and run off the ends without an error', () => {
  assert.deepEqual(visibleHeading(heads, new Set(), 1, 1), { line: 2 });
  assert.deepEqual(visibleHeading(heads, new Set([2]), 1, 1), { line: 3 });
  assert.deepEqual(visibleHeading(heads, new Set(), 6, 1), { edge: 'end' });
  assert.deepEqual(visibleHeading(heads, new Set(), 1, -1), { line: 0 });
  assert.deepEqual(visibleHeading(heads, new Set(), 0, -1), { edge: 'start' });
});
// Expected values are what Emacs 30.1 gave (conformance v0.1.120, x15-hm-*, x15-cm-*, x15-st-*).
test('same-level motion stays on the heading when there is no sibling, and says nothing', () => {
  assert.deepEqual(sameLevelHeading(heads, 2, 1), { line: 3 });
  assert.deepEqual(sameLevelHeading(heads, 3, -1), { line: 2 });
  assert.deepEqual(sameLevelHeading(heads, 0, 1), { line: 5 });
  assert.deepEqual(sameLevelHeading(heads, 3, 1), { line: 3 });
  assert.deepEqual(sameLevelHeading(heads, 2, -1), { line: 2 });
  assert.deepEqual(sameLevelHeading(heads, 5, 1), { line: 5 });
  assert.deepEqual(sameLevelHeading(heads, 1, -1), { line: 0 });
  const pre = analyze('pre\n* A\n').heads;
  assert.deepEqual(sameLevelHeading(pre, 0, 1), { line: 1 });
  assert.deepEqual(sameLevelHeading(pre, 0, -1), { edge: 'start' });
});
test('up goes to the parent of the heading the cursor is in', () => {
  assert.deepEqual(upHeading(heads, 4), { line: 3 });
  assert.deepEqual(upHeading(heads, 2), { line: 0 });
  assert.deepEqual(upHeading(heads, 1), { line: 0, error: 'Already at top level of the outline' });
  assert.deepEqual(upHeading(analyze('pre\n* A\n').heads, 0), { line: 0, error: 'Before first heading' });
});
test('toggle comment puts COMMENT after the keyword and priority and takes it out again', () => {
  assert.equal(toggleComment('* Title', 0).text, '* COMMENT Title');
  assert.equal(toggleComment('* COMMENT Title', 0).text, '* Title');
  assert.equal(toggleComment('* TODO [#A] Title :x:', 0, 'TODO').text, '* TODO [#A] COMMENT Title :x:');
  assert.equal(toggleComment('* [#A] Title', 0).text, '* [#A] COMMENT Title');
  assert.equal(toggleComment('* TODO COMMENT Title', 0, 'TODO').text, '* TODO Title');
  assert.equal(toggleComment('* ', 0).text, '* COMMENT');
  assert.equal(toggleComment('* COMMENT', 0).text, '* ');
  assert.equal(toggleComment('* TODO', 0, 'TODO').text, '* TODO COMMENT');
  assert.equal(toggleComment('* :x:', 0).text, '* COMMENT :x:');
  assert.equal(toggleComment('*   Title', 0).text, '*   COMMENT Title');
  assert.equal(toggleComment('* COMMENTS Title', 0).text, '* COMMENT COMMENTS Title');
  assert.throws(() => toggleComment('*', 0), /Before first headline/);
});
const tpl = (text, type, where) => { const r = structureTemplate(text, type, where); return [r.text, r.point]; };
test('a structure template inserts an empty block at the cursor, splitting the line', () => {
  assert.deepEqual(tpl('', 'quote', { at: 0 }), ['#+begin_quote\n#+end_quote\n', 14]);
  assert.deepEqual(tpl('', 'src', { at: 0 }), ['#+begin_src \n#+end_src\n', 12]);
  assert.deepEqual(tpl('', 'export html', { at: 0 }), ['#+begin_export html\n#+end_export\n', 20]);
  assert.deepEqual(tpl('', 'export', { at: 0 }), ['#+begin_export \n#+end_export\n', 15]);
  assert.deepEqual(tpl('one\ntwo\nthree\n', 'quote', { at: 5 }), ['one\nt\n#+begin_quote\n#+end_quote\nwo\nthree\n', 20]);
  assert.deepEqual(tpl('a\n\nb\n', 'src', { at: 2 }), ['a\n#+begin_src \n#+end_src\nb\n', 14]);
  assert.deepEqual(tpl('- item\n  more\n', 'quote', { at: 10 }), ['- item\n  m\n  #+begin_quote\n  #+end_quote\nore\n', 29]);
});
test('a structure template wraps the lines of the region', () => {
  const T = 'one\ntwo\nthree\nfour\n';
  assert.deepEqual(tpl(T, 'quote', { at: 9, from: 4, to: 9 }), ['one\n#+begin_quote\ntwo\nthree\n#+end_quote\nfour\n', 18]);
  assert.deepEqual(tpl(T, 'src', { at: 9, from: 4, to: 9 }), ['one\n#+begin_src \ntwo\nthree\n#+end_src\nfour\n', 16]);
  assert.deepEqual(tpl(T, 'quote', { at: 8, from: 0, to: 8 }), ['#+begin_quote\none\ntwo\n#+end_quote\nthree\nfour\n', 14]);
  assert.deepEqual(tpl(T, 'quote', { at: 10, from: 1, to: 10 }), ['o\n#+begin_quote\nne\ntwo\nthree\n#+end_quote\nfour\n', 16]);
  assert.deepEqual(tpl('- item\n  more\n  last\n', 'quote', { at: 19, from: 7, to: 19 }), ['- item\n  #+begin_quote\n  more\n  last\n  #+end_quote\n', 25]);
});
