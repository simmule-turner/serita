// What the settings and the source block probes of conformance 0.1.259 changed (the keys themselves are in test/browser/matrix.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { adaptation, bulletSource, demotedBullet, editSettingsFrom, isOn, levelAfter, listRule, maySplit, numberOf, orderedKinds, spacesAfter } from '../core/editsettings.js';
import { insertDrawer } from '../core/drawer.js';
import { hashComment, pythonIndent } from '../core/pyindent.js';
import { occur } from '../core/occur.js';
import { replacedField, shrunkRanges, sumColumn } from '../core/table.js';
import { headingKill } from '../core/wordedit.js';
import { parseDate } from '../core/timestamp.js';
import { analyze } from '../core/outline.js';
import { loadInit } from '../core/init.js';
import { emacsRegexp } from '../core/regexp.js';

/** Runs `fn` with these settings in place, as the app stores them. */
const withSettings = (s, fn) => { editSettingsFrom((k) => s[k]); try { return fn(); } finally { editSettingsFrom(() => undefined); } };
const stored = async (lisp) => (await loadInit({ file: 'x.el', read: async () => lisp, trusted: async () => true })).settings;

test('a setting that is not set reads as its default', () => {
  assert.equal(isOn('org-return-follows-link'), false);
  assert.equal(isOn('org-table-automatic-realign', true), true);
  assert.equal(numberOf('org-cycle-separator-lines', 2), 2);
  assert.equal(maySplit('headline'), true);
  assert.equal(listRule('indent'), true);
  assert.equal(adaptation(), 'nil');
  assert.equal(demotedBullet('-'), null);
  assert.equal(levelAfter(2, 1), 3);
});

test('org-odd-levels-only skips the even levels, up and down', () => withSettings({ 'org-odd-levels-only': 't' }, () => {
  assert.deepEqual([levelAfter(1, 1), levelAfter(3, 1), levelAfter(3, -1)], [3, 5, 1]);
}));

test('list settings: bullets by demotion, letters, terminators and spaces', async () => {
  const s = await stored('(setq org-list-demote-modify-bullet \'(("-" . "+") ("+" . "-")) org-plain-list-ordered-item-terminator ?. org-list-allow-alphabetical t org-list-two-spaces-after-bullet-regexp "[0-9]+[.)]" org-M-RET-may-split-line \'((default . t) (item . nil)) org-list-automatic-rules \'((checkbox . t) (indent . nil)))');
  withSettings(s, () => {
    assert.deepEqual([demotedBullet('-'), demotedBullet('+'), demotedBullet('*')], ['+', '-', null]);
    const bullet = new RegExp(`^(?:${bulletSource()})$`);
    assert.deepEqual(['1.', '1)', 'a.', '-'].map((b) => bullet.test(b)), [true, false, true, true]);
    assert.ok(orderedKinds().length > 1);
    assert.equal(spacesAfter('1.', emacsRegexp), 2);
    assert.deepEqual([maySplit('item'), maySplit('headline')], [false, true]);
    assert.deepEqual([listRule('checkbox'), listRule('indent')], [true, false]);
  });
});

test('C-c C-x d puts a drawer around lines, or an empty one at the cursor', () => {
  assert.equal(insertDrawer('a\nb\nc\n', 'X', 2, 3).text, 'a\n:X:\nb\n:END:\nc\n');
  assert.match(insertDrawer('a\n', 'X', 2).text, /:X:\n\n?:END:/);
});

test('Python lines up under what opened the block, and another TAB goes one level out', () => {
  const code = ['def f(x):', 'if x:', 'return 1', 'return 2'].join('\n');
  assert.equal(pythonIndent(code, 1), 4);
  const more = 'def f(x):\n    if x:\nreturn 1';
  assert.equal(pythonIndent(more, 2), 8);
  assert.equal(hashComment('x = 1\n', 0).text, `x = 1${' '.repeat(27)}# \n`);
});

test('M-s o lists the matching lines with their numbers', () => {
  const r = occur('- buy milk\n- eggs\n- milk, milk\n', 'milk', 'a.org');
  assert.equal(r.text, '3 matches in 2 lines for "milk" in buffer: a.org\n      1:- buy milk\n      3:- milk, milk\n');
  assert.deepEqual([r.lines, r.cols], [[0, 2], [6, 2]]);
  assert.equal(occur('a\n', 'zz', 'x').text, null);
});

test('typing after TAB replaces the field, C-c + keeps a decimal point, and a narrowed column hides its text', () => {
  assert.equal(replacedField('| ab | xc |\n', 8)?.text.replace(/ +/g, ' '), '| ab | x |\n');
  assert.equal(sumColumn('| 3.0 |\n| 24 |\n', 0, 2), '27.0');
  assert.deepEqual([...shrunkRanges('| abc | d |\n| efg | h |\n', 0, new Set([0]))], [[0, [[1, 6, '…']]], [1, [[1, 6, '…']]]]);
});

test('org-special-ctrl-k cuts the heading first and leaves its tags', () => {
  const r = headingKill('* Head :a:\nx\n', 4, -77);
  assert.equal(r.killed, 'ad');
  assert.equal(r.text, `* He${' '.repeat(70)}:a:\nx\n`);
});

test('a date without its year is the next one to come, unless org-read-date-prefer-future is nil', () => {
  const base = new Date(Date.UTC(2026, 11, 24));
  const day = (d) => JSON.stringify(d);
  assert.notEqual(day(parseDate('3 jan', base)), day(parseDate('3 jan', base, base, { future: 'nil' })));
});

test('quote, center and special blocks hold lists and headings do not end them', () => {
  const a = analyze('* A\n#+begin_quote\n- item\n  more\n#+end_quote\n');
  assert.equal(a.heads.length, 1);
  assert.equal(a.nodes[2].type, analyze('- item\n').nodes[0].type);
});

test('a character that ends a word can be written in Lisp', async () => {
  assert.equal((await stored('(setq org-plain-list-ordered-item-terminator ?\\))'))['org-plain-list-ordered-item-terminator'], '?\\)');
});
