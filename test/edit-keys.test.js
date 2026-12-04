import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deleteChar, killWord, killLines, transposeChars, transposeWords, caseWords, openLine } from '../core/wordedit.js';

// Cases asked of Emacs 30.1 (Org 9.7.11): the text and point after one key at one place.
const cases = JSON.parse(readFileSync(new URL('./fixtures/emacs-edit-keys.json', import.meta.url), 'utf8'));
const RUN = {
  'C-d': (t, p, n) => deleteChar(t, p, n ?? 1),
  'M-d': (t, p, n) => killWord(t, p, n ?? 1),
  'M-DEL': (t, p, n) => killWord(t, p, -(n ?? 1)),
  'C-k': (t, p, n) => killLines(t, p, n),
  'C-t': (t, p, n) => transposeChars(t, p, n),
  'M-t': (t, p, n) => transposeWords(t, p, n ?? 1),
  'C-o': (t, p, n) => openLine(t, p, n ?? 1),
  'M-u': (t, p, n) => caseWords(t, p, n ?? 1, 'up'),
  'M-l': (t, p, n) => caseWords(t, p, n ?? 1, 'down'),
  'M-c': (t, p, n) => caseWords(t, p, n ?? 1, 'cap'),
};
for (const c of cases.filter((x) => RUN[x.key])) {
  test(`${c.id}: ${c.key}${c.arg === null ? '' : ' with ' + c.arg}`, () => {
    const r = RUN[c.key](c.input, c.offset, c.arg);
    if (c.error) { assert.equal(r.error, c.error); if (r.pos !== undefined) assert.equal(r.pos, c.pos); return; }
    assert.equal(r.error, undefined);
    assert.equal(r.text, c.text);
    assert.equal(r.pos, c.pos);
    if (c.kill !== null && c.kill !== '') assert.equal(r.killed, c.kill);
  });
}
