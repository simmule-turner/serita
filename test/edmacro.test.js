import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatEdit, parseEdit, parseKeys, keyLine, stepsOf, unitsOf } from '../core/edmacro.js';
import { TEXT_KEYS, createKeymap } from '../app/ui/keys.js';

const nameOf = (k) => TEXT_KEYS[k] ?? '';
const back = (text, before = []) => { const km = createKeymap(TEXT_KEYS); return stepsOf(parseEdit(text).tokens, { press: (c) => km.press(c).kind, reset: () => km.reset() }, before); };

test('a macro is written one key per line, repeated keys as N*key, after the header Emacs 30.1 gives', () => {
  const steps = [{ k: 'chords', chords: ['C-a'] }, { k: 'ins', text: '* ' }, { k: 'chords', chords: ['C-f'] }, { k: 'chords', chords: ['C-f'] }];
  const text = formatEdit(steps, nameOf);
  assert.equal(text, ';; Keyboard Macro Editor.  Press C-c C-c to finish; press C-x k RET to cancel.\n;; Original keys: C-a * SPC 2*C-f\n\nCommand: last-kbd-macro\nKey: none\n\nMacro:\n\nC-a\t\t\t;; beginning-of-line\n*\nSPC\n2*C-f\t\t\t;; forward-char\n');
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

test('oracle 0.1.177: a macro of one key repeated has 2*key on the Original keys line, and the line C-c C-q adds', () => {
  const steps = [{ k: 'chords', chords: ['C-f'] }, { k: 'chords', chords: ['C-f'] }];
  const text = formatEdit(steps, nameOf);
  assert.equal(text, ';; Keyboard Macro Editor.  Press C-c C-c to finish; press C-x k RET to cancel.\n;; Original keys: 2*C-f\n\nCommand: last-kbd-macro\nKey: none\n\nMacro:\n\n2*C-f\t\t\t;; forward-char\n');
  assert.equal(text + keyLine('C-b', 'backward-char'), `${text}C-b\t\t\t;; backward-char\n`);
  assert.equal(text + keyLine('M-f', 'forward-word') + keyLine('C-x C-s', 'save-buffer'), `${text}M-f\t\t\t;; forward-word\nC-x C-s\t\t\t;; save-buffer\n`);
});

test('parseKeys reads a key or key sequence and refuses a word that is not a key', () => {
  assert.deepEqual(parseKeys('C-c a'), ['C-c', 'a']);
  assert.deepEqual(parseKeys(' M-f '), ['M-f']);
  assert.throws(() => parseKeys('C-c ab'), /Invalid key: ab/);
  assert.throws(() => parseKeys('  '), /No key given/);
});

test('a key bound after the keymap was made is found (kmacro-bind-to-key)', () => {
  const live = { ...TEXT_KEYS };
  const km = createKeymap(live);
  assert.equal(km.press('C-c').kind, 'prefix');
  km.reset();
  live['C-c z'] = 'x-macro';
  km.press('C-c');
  assert.deepEqual(km.press('z'), { kind: 'run', command: 'x-macro' });
});

test('the Original keys line writes each run of one key as N*key (run 0.1.183)', () => {
  const orig = (steps) => /;; Original keys: (.*)\n/.exec(formatEdit(steps, nameOf))[1];
  assert.equal(orig([{ k: 'chords', chords: ['C-f'] }, { k: 'chords', chords: ['C-f'] }, { k: 'ins', text: 'aa' }, { k: 'chords', chords: ['C-f'] }]), '2*C-f 2*a C-f');
  assert.equal(orig([{ k: 'ins', text: 'a' }, { k: 'fn', name: 'newline' }, { k: 'fn', name: 'newline' }]), 'a 2*RET');
  assert.equal(orig([{ k: 'ins', text: 'abab' }]), 'a b a b');
});
