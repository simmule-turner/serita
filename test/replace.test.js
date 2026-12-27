// Query replace. The cases are Emacs 30.1 results: the text and point left after the same answers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { asksEach, expand, followCase, startReplace } from '../core/replace.js';

const cases = JSON.parse(readFileSync(new URL('./fixtures/emacs-replace.json', import.meta.url), 'utf8'));

for (const c of cases) {
  test(`Emacs query replace ${c.id}`, () => {
    const s = startReplace(c.input, { from: c.from_, to: c.to, regexp: c.regexp, at: c.at });
    for (const k of c.answers) s.answer(k);
    assert.equal(s.text, c.text);
    assert.equal(s.point, c.point);
  });
}

test('the replacement follows the case of the match', () => {
  assert.equal(followCase('bar', 'foo'), 'bar');
  assert.equal(followCase('bar', 'Foo'), 'Bar');
  assert.equal(followCase('bar', 'FOO'), 'BAR');
  assert.equal(followCase('bar', 'fOo'), 'bar');
  assert.equal(followCase('bar baz', 'Foo Bar'), 'Bar Baz');
  assert.equal(followCase('bar', 'F'), 'Bar');
});

test('regexp replacements: \\& \\N \\# and \\\\', () => {
  const m = /(f)(o+)/.exec('foo');
  assert.equal(expand('<\\&>', m, 0), '<foo>');
  assert.equal(expand('\\2\\1', m, 0), 'oof');
  assert.equal(expand('#\\#', m, 3), '#3');
  assert.equal(expand('a\\\\b', m, 0), 'a\\b');
  assert.throws(() => expand('\\3', m, 0));
  assert.throws(() => expand('\\q', m, 0));
});

test('answers: n skips, ^ goes back, q stops with the point on the match', () => {
  const s = startReplace('a a a', { from: 'a', to: 'b' });
  s.answer('y'); s.answer('n'); s.answer('^');
  assert.equal(s.text, 'b a a');
  s.answer('y');
  assert.equal(s.text, 'b b a');
  s.answer('q');
  assert.equal(s.done, true);
  assert.equal(s.count, 2);
});

test('an empty match advances so a replace cannot loop', () => {
  const s = startReplace('ab', { from: 'x*', to: '-', regexp: true });
  s.answer('!');
  assert.equal(s.text, '-a-b-');
});

test('answers of Emacs 30.1 in conformance 0.1.262: , stays, ^ keeps what was replaced, u and U undo, E takes a new replacement', () => {
  const go = (o, ...ks) => { const s = startReplace('foo Foo foo', { from: 'foo', to: 'cat', ...o }); for (const k of ks) s.answer(k); return s; };
  assert.deepEqual([go({}, ',').text, go({}, ',').match], ['cat Foo foo', { start: 0, end: 3 }]);
  assert.equal(go({}, ',', 'y').match.start, 4);
  assert.equal(go({}, '^').say, 'No previous match');
  const back = go({}, 'y', '^'); assert.deepEqual([back.text, back.match, back.shown], ['cat Foo foo', { start: 0, end: 3 }, 'cat']);
  back.answer('y'); assert.deepEqual([back.text, back.count, back.shown], ['cat Foo foo', 1, 'Cat']);
  const un = go({}, 'y', 'n', 'u'); assert.deepEqual([un.text, un.count, un.match.start, un.say], ['foo Foo foo', 0, 0, 'Undid 1 replacement']);
  const all = go({}, 'y', 'y', 'U'); assert.deepEqual([all.text, all.match.start, all.say], ['foo Foo foo', 0, 'Undid 2 replacements']);
  assert.equal(go({}, 'U').say, 'Nothing to undo');
  const e = go({}, 'n'); e.edit('dog', true); assert.equal(e.text, 'foo dog foo'); e.answer('y'); assert.equal(e.text, 'foo dog dog');
  const b = startReplace('foo foo foo', { from: 'foo', to: 'longer', back: true, at: 11 });
  b.answer('y'); b.answer('y'); b.answer('^'); assert.deepEqual([b.match, b.text], [{ start: 4, end: 10 }, 'foo longer longer']);
});

test('a match deleted by C-w and an edit by hand: the same place is asked about again, and y goes on', () => {
  const s = startReplace('foo foo foo', { from: 'foo', to: 'cat', at: 0 });
  s.cut(); assert.equal(s.text, ' foo foo');
  s.resume('new foo foo'); assert.deepEqual([s.done, s.count], [false, 0]); s.answer('!');
  assert.equal(s.text, 'new cat cat');
});

test('\\? in a regexp replacement asks at each match', () => {
  assert.deepEqual(['\\?', 'a\\?b', '\\\\?', 'a?'].map(asksEach), [true, true, false, false]);
});
