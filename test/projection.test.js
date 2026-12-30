import { test } from 'node:test';
import assert from 'node:assert/strict';
import { editEnd, editRange, lineAt, project, toFull, toShown, touchedFold } from '../core/projection.js';

const TEXT = '* A\nbody\n* B\nb1\nb2\n* C\n';
const p = project(TEXT, new Set([3, 4]), new Set([2]));

test('folded lines are left out and "..." follows the heading', () => {
  assert.equal(p.value, '* A\nbody\n* B...\n* C\n');
});

test('offsets in the shown text map to the real text and back', () => {
  assert.equal(toFull(p, 0), 0);
  assert.equal(toFull(p, 14), 12);
  assert.equal(toFull(p, 15), 12);
  assert.equal(toFull(p, 16), 19);
  assert.equal(toShown(p, 19), 16);
  assert.equal(toShown(p, 16), 12);
  assert.equal(lineAt(p, 16), 5);
});

test('typing at the end of a folded heading goes into the heading, before its hidden text', () => {
  assert.equal(toFull(p, 12), 12);
  const at = toFull(p, 12);
  assert.equal(TEXT.slice(0, at) + '!' + TEXT.slice(at), '* A\nbody\n* B!\nb1\nb2\n* C\n');
});

test('a range crossing a fold takes the hidden text with it', () => {
  assert.equal(toFull(p, 16) - toFull(p, 12), 7);
});

test('an edit touching "..." or the break after it names the heading to open', () => {
  assert.equal(touchedFold(p, 12, 15, ''), 2);
  assert.equal(touchedFold(p, 12, 12, '\n'), 2);
  assert.equal(touchedFold(p, 12, 12, 'x'), 2); // text added right before it opens the heading too (conformance 0.1.263)
  assert.equal(touchedFold(p, 11, 11, 'x'), null);
  assert.equal(touchedFold(p, 11, 12, ''), null);
});

test('hiding leading stars keeps every offset', () => {
  const q = project('*** A\n', new Set(), new Set(), { hideStars: true });
  assert.equal(q.value, '  * A\n');
  assert.equal(q.value.length, 6);
});

test('indent puts two columns per level before each line, and positions still map', () => {
  const p = project('* A\nbody\n** B\n  more\n', new Set(), new Set(), { indent: true });
  assert.equal(p.value, '* A\n  body\n  * B\n      more\n');
  for (const f of [0, 2, 4, 6, 9, 14]) assert.equal(toFull(p, toShown(p, f)), f);
  assert.equal(toFull(p, 5), 4);
});

test('the place after the last line break is the end of the shown text', () => {
  const p = project('alpha\nzeta\n', new Set(), new Set());
  assert.equal(toShown(p, 11), 11);
  assert.equal(toShown(p, 10), 10);
});

test('the end of a text whose last line is folded is past what is hidden, and an edit over a whole folded line takes the hidden lines too', () => {
  const text = '* A\nbody\n* B\nmore\n';
  const p = project(text, new Set([1, 3]), new Set([0, 2]));
  assert.equal(p.value, '* A...\n* B...\n');
  assert.equal(toFull(p, p.value.length), text.length);
  assert.equal(toShown(p, text.length), p.value.length);
  assert.equal(editEnd(p, 0, 6), 8); // "* A..." and the line under it
  assert.equal(editEnd(p, 7, 13), 17); // the last one, up to its line break
  assert.equal(editEnd(p, 3, 6), 3); // the dots alone: the fold opens instead
});

test('hidden parts of a link: the places before, in and after it, and what an edit there replaces', () => {
  const t = 'a [[x:y][de]] b\n';
  const q = project(t, new Set(), new Set(), { hides: [[[2, 9, true], [11, 13, false]]] });
  assert.equal(q.value, 'a de b\n');
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((p) => toFull(q, p)), [0, 1, 2, 10, 13, 14]);
  assert.deepEqual([2, 5, 9, 10, 11, 12, 13, 14].map((f) => toShown(q, f)), [2, 2, 2, 3, 4, 4, 4, 5]);
  const cut = (a, b, by = '') => { const [f, z] = editRange(q, a, b); return t.slice(0, f) + by + t.slice(z); };
  assert.equal(cut(2, 2, '!'), 'a ![[x:y][de]] b\n'); // before the link
  assert.equal(cut(3, 3, '!'), 'a [[x:y][d!e]] b\n');
  assert.equal(cut(4, 4, '!'), 'a [[x:y][de]]! b\n'); // after it
  assert.equal(cut(2, 3), 'a [[x:y][e]] b\n');
  assert.equal(cut(3, 4), 'a [[x:y][d]] b\n');
  assert.equal(cut(2, 4), 'a  b\n'); // all of its text: the link
  assert.equal(cut(1, 2), 'a[[x:y][de]] b\n');
  assert.equal(cut(4, 5), 'a [[x:y][de]]b\n');
  assert.equal(cut(0, 6, 'z'), 'z\n');
  assert.equal(toFull(q, 6), 15); assert.equal(toFull(q, 7), 16);
});
test('two links side by side, with no text between them', () => {
  const t = '[[a]][[b]]';
  const q = project(t, new Set(), new Set(), { hides: [[[0, 2, true], [3, 5, false], [5, 7, true], [8, 10, false]]] });
  assert.equal(q.value, 'ab');
  assert.deepEqual([0, 1, 2].map((p) => toFull(q, p)), [0, 5, 10]);
});
