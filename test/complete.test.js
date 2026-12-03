import { test } from 'node:test';
import assert from 'node:assert/strict';
import { completionAt, completeWith } from '../core/complete.js';

const at = (text, o) => completionAt(text, text.length, o);
// Expectations are from Emacs 30.1 / Org 9.7.11 (conformance v0.1.121, pcomplete-completions-at-point).
test('tags after a colon on a heading', () => {
  const r = at('* Title :wo', { tags: ['work', 'home', 'wow'] });
  assert.equal(r.kind, 'tag');
  assert.deepEqual(r.candidates, ['work:', 'wow:']);
  assert.equal(completeWith(r), 'wo');
  assert.equal(completeWith(at('* T :ho', { tags: ['work', 'home'] })), 'home:');
});
test('keywords keep the case typed and end with ": "', () => {
  assert.equal(completeWith(at('#+ti')), 'title: ');
  assert.equal(completeWith(at('#+TI')), 'TITLE: ');
  assert.deepEqual(at('#+CA').candidates, ['CAPTION: ', 'CATEGORY: ']);
  assert.deepEqual(at('#+Ti').candidates, []);
  assert.ok(at('#+').candidates.includes('STARTUP: '));
  assert.equal(at('#+').candidates.length, 132);
});
test('block names', () => {
  assert.equal(at('#+begin_').candidates.length, 7);
  assert.equal(completeWith(at('#+begin_s')), 'begin_src ');
  assert.ok(at('#+end_').candidates.includes('end_export'));
});
test('#+OPTIONS keys and #+STARTUP values', () => {
  assert.deepEqual(at('#+OPTIONS: t').candidates, ['tags:', 'tasks:', 'tex:', 'timestamp:', 'toc:', 'todo:']);
  assert.equal(at('#+OPTIONS: ').candidates.length, 29);
  assert.equal(completeWith(at('#+STARTUP: ind')), 'indent');
  assert.equal(at('#+STARTUP: ').candidates.length, 69);
});
test('TODO keywords at a heading', () => assert.equal(completeWith(at('* NE', { todo: ['TODO', 'NEXT', 'DONE'] })), 'NEXT'));
test('property names inside a property drawer only, matched exactly', () => {
  assert.equal(completeWith(at('* H\n:PROPERTIES:\n:EFF')), 'EFFORT: ');
  assert.deepEqual(at('* H\n:PROPERTIES:\n:Eff').candidates, []);
  assert.equal(at('* H\n:PROPERTIES:\n:').candidates.length, 54);
  assert.equal(at('* H\n:EFF'), null);
  assert.equal(at('* H\n:PROPERTIES:\n:END:\n:EFF'), null);
  assert.equal(completeWith(at('* A\n:PROPERTIES:\n:MYPROP: 1\n:END:\n* H\n:PROPERTIES:\n:MYP')), 'MYPROP: ');
});
test('entities after a backslash', () => {
  assert.deepEqual(at('x \\alph').candidates, ['alpha']);
  assert.equal(at('x \\').candidates.length, 412);
  assert.equal(at('x \\a').candidates.length, 24);
});
test('plain text has nothing to complete', () => assert.equal(at('hello wor'), null));
