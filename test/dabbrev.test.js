// M-/ across tabs: the words of the other open tabs come after those of the text itself (the order among tabs is checked against Emacs in conformance 0.1.136).
import test from 'node:test';
import assert from 'node:assert/strict';
import { complete, expand } from '../core/dabbrev.js';

test('M-/ takes the words of the text before those of other tabs', () => {
  const a = expand('alpha alp', 9, null, ['alpine']);
  assert.equal(a.text, 'alpha alpha');
  const b = expand(a.text, a.pos, a.state, ['alpine']);
  assert.equal(b.text, 'alpha alpine');
  assert.match(expand(b.text, b.pos, b.state, ['alpine']).error, /^No further dynamic expansion/);
});

test('M-/ finds a word that only another tab has', () => {
  assert.equal(expand('zz alp', 6, null, ['alpine here']).text, 'zz alpine');
  assert.match(expand('zz alp', 6, null, []).error, /^No dynamic expansion/);
});

test('C-M-/ reads only the text it is in', () => {
  assert.match(complete('al', 2).error, /found in this-buffer$/);
});
