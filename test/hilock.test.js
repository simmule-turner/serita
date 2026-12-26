import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hiPattern, hiRanges, nextFace, phraseRegexp, symbolAt } from '../core/hilock.js';
import { occurIn } from '../core/occur.js';
import { search } from '../app/ui/find.js';

const lit = (text, ...patterns) => hiRanges(text, patterns).map((r) => [text.slice(r.from, r.to), r.face]);

test('hi-lock: what a pattern matches gets its face, and the later pattern is on top', () => {
  const foo = hiPattern('foo', { face: 'hi-yellow' });
  assert.deepEqual(lit('foo Foo bar', foo), [['foo', 'hi-yellow'], ['Foo', 'hi-yellow']]);
  assert.deepEqual(lit('foo Foo bar', hiPattern('Foo', { face: 'hi-pink' })), [['Foo', 'hi-pink']]);
  assert.deepEqual(lit('a foobar b', hiPattern('foobar', { face: 'hi-pink' }), foo), [['foo', 'hi-yellow'], ['bar', 'hi-pink']]);
  assert.deepEqual(lit('one\na foo b foo\nend', hiPattern('foo', { face: 'hi-blue', lines: true })), [['a foo b foo', 'hi-blue']]);
  assert.equal(nextFace([]), 'hi-yellow');
  assert.equal(nextFace([foo]), 'hi-pink');
  assert.throws(() => hiPattern('\\(a', { face: 'hi-pink' }));
  assert.deepEqual(lit('abc', hiPattern('x*', { face: 'hi-pink' })), []);
});

test('hi-lock: a phrase matches over any white space, and the symbol at the cursor is found', () => {
  const p = hiPattern(phraseRegexp('foo bar'), { face: 'hi-green', fold: false });
  assert.deepEqual(lit('Foo\n  bar FOO bar', p), [['Foo\n  bar', 'hi-green']]);
  assert.equal(symbolAt('say foo_bar now', 6), 'foo_bar');
  assert.equal(symbolAt('foo', 3), 'foo');
  assert.equal(symbolAt('a  b', 2), null);
});

test('search: spaces match loosely, and folding finds accents', () => {
  const at = (text, q, o = {}) => { const m = search(text, q, { from: 0, lax: true, ...o }); return m && text.slice(m.start, m.end); };
  assert.equal(at('one  \t two', 'one two'), 'one  \t two');
  assert.equal(at('one  two', 'one two', { lax: false }), null);
  assert.equal(at('one\ntwo', 'one two'), null);
  assert.equal(at('a.b  c', '. c'), null);
  assert.equal(at('Caf\u00e9', 'cafe', { folding: true }), 'Caf\u00e9');
  assert.equal(at('Cafe\u0301', 'cafe', { folding: true }), 'Cafe\u0301');
  assert.equal(at('cafe', 'caf\u00e9', { folding: true }), null);
  assert.equal(at('\u201cq\u201d', '"q"', { folding: true }), '\u201cq\u201d');
  assert.equal(at('one  two', 'one two', { from: 8, backward: true }), 'one  two');
});

test('occur over one buffer says what M-s o says; over files each line knows its file', () => {
  const one = occurIn([{ title: 'a.org', text: 'x milk\ny\n' }], 'milk');
  assert.equal(one.text, '1 match for "milk" in buffer: a.org\n      1:x milk\n');
  assert.deepEqual(one.rows, [null, { file: 0, line: 0, col: 2 }]);
  const two = occurIn([{ title: 'a.org', text: 'x milk\n' }, { title: 'b.org', text: 'none\n' }, { title: 'c.org', text: '\nmilk\n' }], 'milk');
  assert.equal(two.matches, 2);
  assert.deepEqual(two.rows.filter(Boolean), [{ file: 0, line: 0, col: 2 }, { file: 2, line: 1, col: 0 }]);
  const lines = two.text.split('\n');
  two.rows.forEach((r, i) => assert.equal(r !== null, /^ +\d+:/.test(lines[i])));
  assert.equal(occurIn([{ title: 'a', text: 'b' }], 'zz').text, null);
});
