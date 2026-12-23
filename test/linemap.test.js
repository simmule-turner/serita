import test from 'node:test';
import assert from 'node:assert/strict';
import { remapLine } from '../core/linemap.js';

const t = (...l) => l.join('\n');

test('a line above an edit stays, a line below it moves with the lines added or removed', () => {
  const before = t('* A', '* B', '* C', '* D');
  assert.equal(remapLine(before, t('* A', '* B', 'new', '* C', '* D'), 1), 1);
  assert.equal(remapLine(before, t('* A', '* B', 'new', '* C', '* D'), 3), 4);
  assert.equal(remapLine(before, t('* A', '* C', '* D'), 3), 2);
});

test('a line changed in place stays; a line that was removed has no place', () => {
  const before = t('* A', '* B', '* C');
  assert.equal(remapLine(before, t('* A', '* Bee', '* C'), 1), 1);
  assert.equal(remapLine(before, t('* A', '* C'), 1), null);
  assert.equal(remapLine(before, t('* A'), 2), null);
});

test('the same text moves nothing', () => {
  assert.equal(remapLine('a\nb', 'a\nb', 1), 1);
});

test('a heading typed above the marked line pushes it down by one', () => {
  assert.equal(remapLine(t('x', '* Marked'), t('* New', 'x', '* Marked'), 1), 2);
});
