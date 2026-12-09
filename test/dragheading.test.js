import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../core/outline.js';
import { changeLevel, moveSubtree } from '../core/outline-edit.js';
import { dropHeading, fitLevels, dropMeaning } from '../core/dragheading.js';

const T = '* A\na text\n** A1\n* B\nb text\n** B1\n*** B11\n* C\n';
const head = (text, title) => analyze(text).heads.find((x) => x.title === title);

test('a drop of a subtree in front of a sibling is org-move-subtree-up', () => {
  assert.equal(dropHeading(T, head(T, 'B').line, head(T, 'A').line, 1).text, moveSubtree(T, head(T, 'B').line, -1).text);
});

test('a drop after the next sibling is org-move-subtree-down', () => {
  assert.equal(dropHeading(T, head(T, 'B').line, head(T, 'C').end, 1).text, moveSubtree(T, head(T, 'B').line, 1).text);
});

test('a drop at another level moves the whole subtree by that many levels', () => {
  const r = dropHeading(T, head(T, 'B').line, head(T, 'C').line, 2);
  assert.equal(r.text, '* A\na text\n** A1\n* C\n'.replace('* C\n', '') + '** B\nb text\n*** B1\n**** B11\n* C\n');
});

test('in place at another level is org-promote-subtree / org-demote-subtree', () => {
  const b = head(T, 'B');
  assert.equal(dropHeading(T, b.line, b.line, 2).text, changeLevel(T, b.line, 1, true).text);
  const b1 = head(T, 'B1');
  assert.equal(dropHeading(T, b1.line, b1.line, 1).text, changeLevel(T, b1.line, -1, true).text);
});

test('only the heading moves and its children stay', () => {
  const r = dropHeading(T, head(T, 'B').line, head(T, 'A').line, 1, { subtree: false });
  assert.equal(r.text, '* B\nb text\n* A\na text\n** A1\n** B1\n*** B11\n* C\n');
  assert.equal(r.line, 0);
});

test('a heading cannot be dropped into its own subtree, but a lone heading can go between its children', () => {
  const b = head(T, 'B');
  assert.throws(() => dropHeading(T, b.line, head(T, 'B11').line, 3), /into itself/);
  const r = dropHeading(T, b.line, head(T, 'B11').line, 3, { subtree: false });
  assert.equal(r.text, '* A\na text\n** A1\n** B1\n*** B\nb text\n*** B11\n* C\n');
});

test('the last line of a file without a line ending stays the last line', () => {
  const t = '* A\n* B\n* C';
  assert.equal(dropHeading(t, 4 - 4 + 2, 0, 1).text, '* C\n* A\n* B');
  assert.equal(dropHeading(t, 0, 3, 1).text, '* B\n* C\n* A');
});

test('tags follow the level', () => {
  const t = '* A\n* B                                                         :x:\n';
  const r = dropHeading(t, 1, 2, 2, { column: 40 });
  assert.match(r.text, /^\* A\n\*\* B +:x:\n$/);
});

test('remap follows lines of the moved text and the text around it', () => {
  const b = head(T, 'B');
  const r = dropHeading(T, b.line, head(T, 'A').line, 1);
  assert.equal(r.remap(b.line), 0);
  assert.equal(r.remap(head(T, 'B1').line), 2);
  assert.equal(r.remap(head(T, 'A').line), 4);
  assert.equal(r.remap(head(T, 'C').line), head(T, 'C').line);
});

test('the levels that fit', () => {
  const a = head(T, 'A'); const b = head(T, 'B'); const a1 = head(T, 'A1');
  assert.deepEqual(fitLevels(null, a), { min: 1, max: 1 });
  assert.deepEqual(fitLevels(a, a1), { min: 2, max: 2 });
  assert.deepEqual(fitLevels(a1, b), { min: 1, max: 3 });
  assert.deepEqual(fitLevels(head(T, 'C'), null), { min: 1, max: 2 });
});

test('what a drop is called', () => {
  const b11 = head(T, 'B11');
  assert.deepEqual(dropMeaning(b11, 4), { kind: 'into', title: 'B11' });
  assert.deepEqual(dropMeaning(b11, 3), { kind: 'same', title: 'B11' });
  assert.deepEqual(dropMeaning(b11, 2), { kind: 'same', title: 'B1' });
  assert.deepEqual(dropMeaning(b11, 1), { kind: 'top', title: '' });
});
