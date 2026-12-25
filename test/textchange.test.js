import test from 'node:test';
import assert from 'node:assert/strict';
import { changedSpan, moveMarker } from '../core/textchange.js';

test('changedSpan gives the one stretch that differs', () => {
  assert.deepEqual(changedSpan('abcdef', 'abXYef'), { from: 2, oldEnd: 4, newEnd: 4 });
  assert.deepEqual(changedSpan('ab', 'ab'), { from: 2, oldEnd: 2, newEnd: 2 });
  assert.deepEqual(changedSpan('aaa', 'aa'), { from: 2, oldEnd: 3, newEnd: 2 });
  assert.deepEqual(changedSpan('', 'x'), { from: 0, oldEnd: 0, newEnd: 1 });
});

test('a marker moves with the text around it', () => {
  const T = 'one two three';
  assert.equal(moveMarker(T, `zero ${T}`, 4), 9, 'text before it');
  assert.equal(moveMarker(T, `${T} four`, 4), 4, 'text after it');
  assert.equal(moveMarker(T, 'one Xtwo three', 4), 4, 'text put in at the marker goes after it');
  assert.equal(moveMarker(T, 'two three', 4), 0, 'the text before it deleted');
  assert.equal(moveMarker(T, 'one ee', 8), 4, 'the text it is in deleted');
  assert.equal(moveMarker(T, T, 4), 4);
});
