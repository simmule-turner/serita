import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gitDiff, blobId, quoteName, revisionTime } from '../core/gitdiff.js';

const load = (f) => JSON.parse(readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8'));

// Emacs 30.1 vc-diff (C-x v =) on a git repository: the text of the *vc-diff* buffer for each probe case.
for (const c of load('emacs-230.json')) {
  test(`vc-diff text matches Emacs: ${c.id}`, () => assert.equal(gitDiff(c.path, c.old, c.new), c.text));
}

// What `git diff` printed for each of these (git 2.43), including the placement of changes among equal lines.
for (const c of load('git-diff.json')) {
  test(`git diff text: ${c.name}`, () => assert.equal(gitDiff(c.path, c.old, c.new), c.text));
}

test('equal texts give no diff', () => assert.equal(gitDiff('a.org', 'x\n', 'x\n'), ''));
test('the blob id is what git hashes: the empty text and a short one', () => {
  assert.equal(blobId(''), 'e69de29bb2d1d6434b8b29ae775ad8c2e48c5391');
  assert.equal(blobId('hello\n'), 'ce013625030ba8dba906f756967f9e9ca394464a');
});
test('quoteName quotes only what git quotes', () => {
  assert.equal(quoteName('a/b c.org'), 'a/b c.org');
  assert.equal(quoteName('café'), '"caf\\303\\251"');
  assert.equal(quoteName('a"b'), '"a\\"b"');
});

test('a commit time reads as a date and time with its age', () => {
  const now = new Date(2026, 11, 18, 18, 0);
  assert.deepEqual(revisionTime(new Date(2026, 11, 18, 17, 12).toISOString(), now), { when: 'Dec 18, 17:12', age: 'today' });
  assert.equal(revisionTime(new Date(2026, 11, 17, 8, 5).toISOString(), now).age, 'yesterday');
  assert.equal(revisionTime(new Date(2026, 11, 11, 21, 3).toISOString(), now).age, '7 days ago');
  assert.equal(revisionTime(new Date(2026, 9, 1, 9, 0).toISOString(), now).age, '2 months ago');
  assert.deepEqual(revisionTime(new Date(2025, 4, 3, 9, 7).toISOString(), now), { when: 'May 3 2025, 09:07', age: '19 months ago' });
});
