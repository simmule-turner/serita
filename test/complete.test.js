import { test } from 'node:test';
import assert from 'node:assert/strict';
import { completionAt, completeWith } from '../core/complete.js';

const at = (text, o) => completionAt(text, text.length, o);
test('tags after a colon on a heading', () => {
  const r = at('* Title :wo', { tags: ['work', 'home', 'wow'] });
  assert.equal(r.kind, 'tag');
  assert.deepEqual(r.candidates, ['wow', 'work'].sort());
  assert.equal(completeWith(r), 'wo');
  assert.equal(completeWith(at('* T :ho', { tags: ['work', 'home'] })), 'home:');
});
test('keywords after #+', () => {
  const r = at('#+ti');
  assert.equal(r.kind, 'keyword');
  assert.deepEqual(r.candidates, ['TITLE']);
  assert.equal(completeWith(r), 'TITLE:');
  assert.ok(at('#+').candidates.includes('STARTUP'));
});
test('property names inside a property drawer only', () => {
  assert.equal(completeWith(at('* H\n:PROPERTIES:\n:Eff')), 'Effort:');
  assert.equal(at('* H\n:Eff'), null);
  assert.equal(at('* H\n:PROPERTIES:\n:END:\n:Eff'), null);
});
test('entities after a backslash', () => {
  const r = at('x \\alph');
  assert.equal(r.kind, 'entity');
  assert.ok(r.candidates.includes('alpha'));
});
test('plain text has nothing to complete', () => assert.equal(at('hello wor'), null));
