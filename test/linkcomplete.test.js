import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linkCandidates, TYPES } from '../core/linkcomplete.js';

const heads = [{ title: 'Alpha', line: 0 }, { title: 'Beta plan', line: 3 }];
const text = '* Alpha\n* Beta plan\n:PROPERTIES:\n:CUSTOM_ID: beta-id\n:END:\n';
const labels = (xs) => xs.map((x) => x.label);

test('an empty prompt lists stored links, then the link types', () => {
  const r = linkCandidates('', { stored: [{ link: 'id:9', title: 'Nine' }] });
  assert.deepEqual(r[0], { label: 'id:9', value: 'id:9', hint: 'Nine' });
  assert.ok(labels(r).includes('https:') && labels(r).includes('file:'));
  assert.ok(!labels(r).some((l) => l.startsWith('file+')));
});

test('typed letters narrow the types and add abbreviations', () => {
  assert.deepEqual(labels(linkCandidates('htt', {})), ['http:', 'https:']);
  assert.deepEqual(labels(linkCandidates('g', { abbrevs: ['gh'] })), ['gh:', 'gnus:']);
  assert.deepEqual(linkCandidates('https:', {}), []);
});

test('* completes headings of the buffer, ignoring case', () => {
  assert.deepEqual(linkCandidates('*be', { heads }), [{ label: '*Beta plan', value: '*Beta plan', hint: 'line 4' }]);
  assert.equal(linkCandidates('*', { heads }).length, 2);
});

test('# completes custom IDs', () => {
  assert.deepEqual(linkCandidates('#b', { heads: [{ title: 'Beta plan', line: 1 }], text }), [{ label: '#beta-id', value: '#beta-id', hint: 'Beta plan' }]);
});

test('file: completes file names, but not the search part', () => {
  const files = ['notes.org', 'work/todo.org'];
  assert.deepEqual(linkCandidates('file:wo', { files }), [{ label: 'work/todo.org', value: 'file:work/todo.org' }]);
  assert.equal(linkCandidates('file:', { files }).length, 2);
  assert.deepEqual(linkCandidates('file:notes.org', { files }), []);
  assert.deepEqual(linkCandidates('file:notes.org::*x', { files }), []);
});

test('TYPES holds the types Serita follows', () => {
  assert.ok(TYPES.includes('id') && TYPES.includes('attachment'));
});
