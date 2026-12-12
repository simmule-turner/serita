import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatEdit, parseEdit, stepsOf, unitsOf } from '../core/edmacro.js';
import { TEXT_KEYS, createKeymap } from '../app/ui/keys.js';

const nameOf = (k) => TEXT_KEYS[k] ?? '';
const back = (text, before = []) => { const km = createKeymap(TEXT_KEYS); return stepsOf(parseEdit(text).tokens, { press: (c) => km.press(c).kind, reset: () => km.reset() }, before); };

test('a macro is written one key per line, repeated keys as N*key, after the header Emacs 30.1 gives', () => {
  const steps = [{ k: 'chords', chords: ['C-a'] }, { k: 'ins', text: '* ' }, { k: 'chords', chords: ['C-f'] }, { k: 'chords', chords: ['C-f'] }];
  const text = formatEdit(steps, nameOf);
  assert.equal(text, ';; Keyboard Macro Editor.  Press C-c C-c to finish; press C-x k RET to cancel.\n;; Original keys: C-a * SPC C-f C-f\n\nCommand: last-kbd-macro\nKey: none\n\nMacro:\n\nC-a\t\t\t;; beginning-of-line\n*\nSPC\n2*C-f\t\t\t;; forward-char\n');
});

test('the text reads back as the same steps', () => {
  const steps = [{ k: 'chords', chords: ['C-a'] }, { k: 'ins', text: 'ab' }, { k: 'cmd', name: 'upcase-word' }, { k: 'fn', name: 'newline' }, { k: 'nav', chord: '<left>' }, { k: 'del', n: -1 }, { k: 'chords', chords: ['C-x', 'C-k', 'TAB'] }];
  assert.deepEqual(back(formatEdit(steps, nameOf)), steps);
});

test('an edited macro takes the keys written; answers stay with the key that was given them', () => {
  const before = [{ k: 'chords', chords: ['M-%'], answers: ['a', 'b'] }];
  const text = formatEdit(before, nameOf).replace('\nM-%', '\nC-e\nM-%');
  assert.deepEqual(back(text, before), [{ k: 'chords', chords: ['C-e'] }, { k: 'chords', chords: ['M-%'], answers: ['a', 'b'] }]);
});

test('comments, blank lines and the header are ignored; Command and Key are read', () => {
  const read = parseEdit(';; x\nCommand: shout\nKey: none\n\nMacro:\n\nC-a ;; one\n3*x\n');
  assert.equal(read.command, 'shout');
  assert.equal(read.key, 'none');
  assert.deepEqual(read.tokens, ['C-a', 'x', 'x', 'x']);
});

test('a word that is not a key is refused', () => {
  assert.throws(() => parseEdit('Macro:\n\nC-a banana\n'), /Invalid key: banana/);
});

test('an empty macro has the header and no keys', () => {
  assert.equal(unitsOf([]).length, 0);
  assert.equal(parseEdit(formatEdit([], nameOf)).tokens.length, 0);
});
