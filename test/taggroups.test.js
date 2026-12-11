import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../core/outline.js';
import { sparseTree } from '../core/sparse.js';
import { tagGroupState } from '../core/taggroups.js';

// Expected lines (heading line numbers) are what Emacs 30.1 answered in conformance 0.1.161 (x61-tg-nest, x61-tg-grx).
const NEST = '#+TAGS: [ all : work personal ]\n#+TAGS: [ work : office meeting ]\n* A :office:\n* B :personal:\n* C :all:\n* D :meeting:\n';
const lines = (text, m) => sparseTree(text, analyze(text), { kind: 'match', arg: m }).lines;
test('a group name matches the tags in it, through nested groups', () => {
  tagGroupState.on = true;
  assert.deepEqual(lines(NEST, 'work'), [2, 5]);
  assert.deepEqual(lines(NEST, 'all'), [2, 3, 4, 5]);
  assert.deepEqual(lines(NEST, 'office'), [2]);
  assert.deepEqual(lines(NEST, 'work-office'), [5]);
  assert.deepEqual(lines(NEST, '+work+meeting'), [5]);
  assert.deepEqual(lines(NEST, 'work|home'), [2, 5]);
});
test('with groups off a name matches only itself', () => {
  tagGroupState.on = false;
  try {
    assert.deepEqual(lines(NEST, 'work'), []);
    assert.deepEqual(lines(NEST, 'all'), [4]);
  } finally { tagGroupState.on = true; }
});
