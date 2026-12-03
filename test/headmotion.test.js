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
test('same-level motion stays under one parent and says so when it cannot move', () => {
  assert.equal(sameLevelHeading(heads, 2, 1), 3);
  assert.equal(sameLevelHeading(heads, 3, -1), 2);
  assert.equal(sameLevelHeading(heads, 0, 1), 5);
  assert.throws(() => sameLevelHeading(heads, 3, 1), /No following same-level heading/);
  assert.throws(() => sameLevelHeading(heads, 2, -1), /No previous same-level heading/);
  assert.throws(() => sameLevelHeading(heads, 5, 1), /No following same-level heading/);
});
test('up goes to the parent of the heading the cursor is in', () => {
  assert.equal(upHeading(heads, 4), 3);
  assert.equal(upHeading(heads, 2), 0);
  assert.throws(() => upHeading(heads, 1), /Already at top level of the outline/);
});
test('toggle comment puts COMMENT after the keyword and priority and takes it out again', () => {
  assert.equal(toggleComment('* Title', 0).text, '* COMMENT Title');
  assert.equal(toggleComment('* COMMENT Title', 0).text, '* Title');
  assert.equal(toggleComment('* TODO [#A] Title :x:', 0, 'TODO').text, '* TODO [#A] COMMENT Title :x:');
  assert.equal(toggleComment('* TODO Title', 0, 'TODO').text, '* TODO COMMENT Title');
  assert.equal(toggleComment('* TODO COMMENT Title', 0, 'TODO').text, '* TODO Title');
  assert.equal(toggleComment('* ', 0).text, '*  COMMENT');
});
test('a structure template wraps the lines or inserts an empty block', () => {
  assert.equal(structureTemplate('a\nb\nc', 'quote', { line: 1, from: 0, to: 1 }).text, '#+begin_quote\na\nb\n#+end_quote\nc');
  const r = structureTemplate('x', 'src', { line: 0, from: 0, to: 0 });
  assert.deepEqual([r.text, r.line, r.col], ['#+begin_src\nx\n#+end_src', 0, 11]);
  assert.equal(structureTemplate('', 'export html', { line: 0 }).text, '#+begin_export html\n\n#+end_export');
  assert.equal(structureTemplate('  - item', 'center', { line: 0, from: 0, to: 0 }).text, '  #+begin_center\n  - item\n  #+end_center');
});
