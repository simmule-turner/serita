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

test('what was typed at a question is in the text, and is read back as keys of its own', () => {
  const steps = [{ k: 'chords', chords: ['C-s'] }, { k: 'keys', keys: ['f', 'o', 'o', 'C-s', 'RET'] }, { k: 'ins', text: '!' }, { k: 'chords', chords: ['M-%'] }, { k: 'keys', keys: ['a', 'RET', 'b', 'RET', 'y'] }];
  const text = formatEdit(steps, nameOf);
  assert.match(text, /Original keys: C-s f 2\*o C-s RET ! M-% a RET b RET y\n/);
  const read = back(text);
  assert.deepEqual(unitsOf(read).map((u) => u.key), unitsOf(steps).map((u) => u.key));
  assert.deepEqual(read.slice(0, 2), [{ k: 'chords', chords: ['C-s'] }, { k: 'ins', text: 'foo' }]);
});

test('a passphrase is not in the text, and stays with its key', () => {
  const before = [{ k: 'chords', chords: ['C-c', 'C-/'], answers: [{ secret: true, value: 'x' }] }];
  const text = formatEdit(before, nameOf);
  assert.doesNotMatch(text, /x\n/);
  assert.deepEqual(back(text, before), before);
});

test('comments, blank lines and the header are ignored; Command and Key are read', () => {
  const read = parseEdit(';; x\nCommand: shout\nKey: none\n\nMacro:\n\nC-a ;; one\n3*x\n');
  assert.equal(read.command, 'shout');
  assert.equal(read.key, 'none');
  assert.deepEqual(read.tokens, ['C-a', 'x', 'x', 'x']);
});

test('a word that is not a key is refused', () => {
  assert.throws(() => parseEdit('Macro:\n\nC-xC-x\n'), /C- must prefix a single character, not xC-x/);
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

test('the ways to write keys (run 0.1.266)', () => {
  const keys = (t) => parseEdit(`Macro:\n\n${t}\n`).tokens.join(' ');
  for (const [written, want] of [['foo SPC bar', 'f o o SPC b a r'], ['foo bar', 'f o o b a r'], ['2*foo', 'f o o f o o'], ['<<goto-line>> 3 RET', 'M-x g o t o - l i n e RET 3 RET'], ['ESC f !', 'M-f !'], ['ESC C-s', 'C-M-s'], ['^A', 'C-a'],
    ['<return> x', 'RET x'], ['<tab>', 'TAB'], ['LFD NUL', 'C-j C-SPC'], ['REM x\n!', '!'], ['a ;; b', 'a'], ['a;b', 'a ; b'], ['"foo"', '" f o o "'], ['\\e f', '\\ e f'], ['C-u 3 x', 'C-u 3 x'], ['C-M-s fo+ RET', 'C-M-s f o + RET']]) assert.equal(keys(written), want, written);
});

test('outside Org typed letters are a word, and a number after C-u is on the line of its command (run 0.1.266)', () => {
  const name = (k) => ({ RET: 'newline', '<<goto-line>>': 'goto-line' }[k] ?? nameOf(k) ?? '') || (k.length === 1 ? 'self-insert-command' : '');
  const lines = (steps, words) => formatEdit(steps, name, 'last-kbd-macro', { words }).split('Macro:\n\n')[1];
  assert.equal(lines([{ k: 'chords', chords: ['C-s'] }, { k: 'keys', keys: ['f', 'o', 'o', 'RET'] }, { k: 'ins', text: '!' }], true), 'C-s\t\t\t;; isearch-forward\nfoo\t\t\t;; self-insert-command * 3\nRET\t\t\t;; newline\n!\t\t\t;; self-insert-command\n');
  assert.equal(lines([{ k: 'chords', chords: ['M-x'] }, { k: 'keys', keys: [...'goto-line', 'RET', '3', 'RET'] }], true), '<<goto-line>>\t\t;; goto-line\n3\t\t\t;; self-insert-command\nRET\t\t\t;; newline\n');
  assert.equal(lines([{ k: 'chords', chords: ['C-u'] }, { k: 'ins', text: '12' }, { k: 'chords', chords: ['C-f'] }], false), 'C-u 12 C-f\t\t;; forward-char\n');
  assert.equal(lines([{ k: 'ins', text: 'RET' }], true), 'R\t\t\t;; self-insert-command\nE\t\t\t;; self-insert-command\nT\t\t\t;; self-insert-command\n');
});
