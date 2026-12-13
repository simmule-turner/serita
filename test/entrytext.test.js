import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bodyOf, setBody, headerOf, setHeader } from '../core/body.js';

const T = '#+TITLE: Home\ntext\n* TODO A\nSCHEDULED: <2026-12-14 Mon +1w>\n:PROPERTIES:\n:X: 1\n:END:\nbody\n** Sub\nsub body\n* B\n';

test('the whole entry is everything under the heading up to its first sub-heading', () => {
  assert.equal(bodyOf(T, 2, true), 'SCHEDULED: <2026-12-14 Mon +1w>\n:PROPERTIES:\n:X: 1\n:END:\nbody');
  assert.equal(bodyOf(T, 2), 'body');
});

test('saving the whole entry replaces the planning line, the drawer and the body', () => {
  const r = setBody(T, 2, 'DEADLINE: <2026-12-20 Sun -2d>\n:PROPERTIES:\n:Y: 2\n:END:\nnew', true);
  assert.equal(r.text, '#+TITLE: Home\ntext\n* TODO A\nDEADLINE: <2026-12-20 Sun -2d>\n:PROPERTIES:\n:Y: 2\n:END:\nnew\n** Sub\nsub body\n* B\n');
  assert.equal(setBody(T, 2, bodyOf(T, 2, true), true).text, T);
  assert.equal(setBody(T, 2, '', true).text, '#+TITLE: Home\ntext\n* TODO A\n** Sub\nsub body\n* B\n');
});

test('the file header is the lines before the first heading', () => {
  assert.equal(headerOf(T), '#+TITLE: Home\ntext');
  assert.equal(setHeader(T, '#+TITLE: Other').text, '#+TITLE: Other\n* TODO A\nSCHEDULED: <2026-12-14 Mon +1w>\n:PROPERTIES:\n:X: 1\n:END:\nbody\n** Sub\nsub body\n* B\n');
  assert.equal(setHeader(T, '').text.startsWith('* TODO A'), true);
  assert.equal(setHeader(T, headerOf(T)).text, T);
  assert.equal(headerOf('* A\n'), '');
  assert.equal(setHeader('only text', 'changed').text, 'changed');
  assert.equal(setHeader('* A\n', 'hi').text, 'hi\n* A\n');
});
