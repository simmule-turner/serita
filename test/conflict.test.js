import { test } from 'node:test';
import assert from 'node:assert/strict';
import { merge3, resolve } from '../app/storage/conflict.js';

const L = (...lines) => lines.join('\n') + '\n';

test('merge: changes in different places combine', () => {
  const base = L('a', 'b', 'c', 'd', 'e');
  const r = merge3(base, L('A', 'b', 'c', 'd', 'e'), L('a', 'b', 'c', 'd', 'E'));
  assert.equal(r.clean, true);
  assert.equal(r.text, L('A', 'b', 'c', 'd', 'E'));
});

test('merge: the same change on both sides is taken once', () => {
  const base = L('a', 'b');
  const r = merge3(base, L('a', 'X'), L('a', 'X'));
  assert.equal(r.text, L('a', 'X'));
});

test('merge: different changes to one line conflict and can be settled', () => {
  const r = merge3(L('a', 'b', 'c'), L('a', 'mine', 'c'), L('a', 'theirs', 'c'));
  assert.equal(r.clean, false);
  const conflicts = r.segments.filter((s) => s.type === 'conflict');
  assert.equal(conflicts.length, 1);
  assert.deepEqual(conflicts[0].base, ['b\n']);
  assert.equal(resolve(r.segments, () => 'mine'), L('a', 'mine', 'c'));
  assert.equal(resolve(r.segments, () => 'theirs'), L('a', 'theirs', 'c'));
  assert.equal(resolve(r.segments, () => 'both'), L('a', 'mine', 'theirs', 'c'));
});

test('merge: a delete on one side and an edit on the other conflict; a delete alone merges', () => {
  const base = L('a', 'b', 'c');
  assert.equal(merge3(base, L('a', 'c'), L('a', 'b', 'c')).text, L('a', 'c'));
  assert.equal(merge3(base, L('a', 'c'), L('a', 'B', 'c')).clean, false);
});

test('merge: insertions at different places merge; at the same place they conflict', () => {
  const base = L('a', 'b', 'c');
  assert.equal(merge3(base, L('x', 'a', 'b', 'c'), L('a', 'b', 'c', 'y')).text, L('x', 'a', 'b', 'c', 'y'));
  assert.equal(merge3(base, L('a', 'M', 'b', 'c'), L('a', 'T', 'b', 'c')).clean, false);
});

test('merge: empty base, empty sides and line endings', () => {
  assert.equal(merge3('', 'a\n', '').text, 'a\n');
  assert.equal(merge3('', '', '').text, '');
  assert.equal(merge3('', 'a\n', 'b\n').clean, false);
  const r = merge3('a\r\nb\r\nc\r\n', 'A\r\nb\r\nc\r\n', 'a\r\nb\r\nC\r\n');
  assert.equal(r.text, 'A\r\nb\r\nC\r\n');
  assert.equal(merge3('a\r\nb\r\n', 'A\r\nb\r\n', 'a\r\nB\r\n').clean, false);
});

test('merge: a missing final newline is a change like any other', () => {
  assert.equal(merge3('a\nb', 'a\nb', 'a\nb\n').text, 'a\nb\n');
});

test('merge: identities hold on seeded random texts', () => {
  let seed = 4242;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  const doc = () => Array.from({ length: rnd(12) }, () => `l${rnd(5)}`).join('\n') + (rnd(4) ? '\n' : '');
  for (let i = 0; i < 300; i++) {
    const b = doc(); const m = doc(); const t = doc();
    assert.equal(merge3(b, b, t).text, t, 'only theirs changed');
    assert.equal(merge3(b, m, b).text, m, 'only mine changed');
    assert.equal(merge3(b, m, m).text, m, 'same change');
    const r = merge3(b, m, t);
    assert.equal(resolve(r.segments, () => 'mine').length >= 0, true);
    if (r.clean) assert.equal(r.text, resolve(r.segments, () => 'mine'));
  }
});

test('merge: far-apart edits in a long file merge', () => {
  const base = Array.from({ length: 2000 }, (_, i) => `line ${i}`);
  const mine = [...base]; mine[10] = 'mine';
  const theirs = [...base]; theirs[1900] = 'theirs';
  const r = merge3(base.join('\n') + '\n', mine.join('\n') + '\n', theirs.join('\n') + '\n');
  assert.equal(r.clean, true);
  assert.ok(r.text.includes('mine\n') && r.text.includes('theirs\n'));
});

import { differences, compose, defaultPick } from '../app/storage/conflict.js';

test('differences: each place the texts differ is listed with who changed it', () => {
  const base = L('a', 'b', 'c', 'd', 'e');
  const d = differences(base, L('A', 'b', 'c', 'd', 'e'), L('a', 'b', 'c', 'd', 'E'));
  const ch = d.filter((x) => x.type === 'change');
  assert.deepEqual(ch.map((x) => x.kind), ['mine', 'theirs']);
  assert.equal(ch[0].line, 1);
  assert.equal(ch[1].line, 5);
  assert.equal(d.find((x) => x.type === 'text').lines.length, 3);
});

test('differences: a place both sides changed differently is a conflict; the same change on both sides is not listed', () => {
  const base = L('a', 'b', 'c');
  const d = differences(base, L('a', 'X', 'C'), L('a', 'Y', 'C'));
  assert.deepEqual(d.filter((x) => x.type === 'change').map((x) => x.kind), ['conflict']);
  assert.equal(differences(base, L('a', 'Z', 'c'), L('a', 'Z', 'c')).filter((x) => x.type === 'change').length, 0);
});

test('compose: every change can be included or left out', () => {
  const base = L('a', 'b', 'c', 'd', 'e');
  const mine = L('A', 'b', 'c', 'd', 'e');
  const theirs = L('a', 'b', 'c', 'd', 'E');
  const d = differences(base, mine, theirs);
  assert.equal(compose(d, (i, c) => defaultPick(c)), L('A', 'b', 'c', 'd', 'E'));
  assert.equal(compose(d, () => ({ mine: false, theirs: false })), base);
  assert.equal(compose(d, () => ({ mine: true, theirs: false })), mine);
  assert.equal(compose(d, (i, c) => ({ mine: c.kind === 'theirs', theirs: true })), L('a', 'b', 'c', 'd', 'E'));
});

test('compose: a conflict takes mine, theirs, both or neither', () => {
  const base = L('a', 'b', 'c');
  const d = differences(base, L('a', 'X', 'c'), L('a', 'Y', 'c'));
  const pick = (p) => compose(d, () => p);
  assert.equal(pick({ mine: true, theirs: false }), L('a', 'X', 'c'));
  assert.equal(pick({ mine: false, theirs: true }), L('a', 'Y', 'c'));
  assert.equal(pick({ mine: true, theirs: true }), L('a', 'X', 'Y', 'c'));
  assert.equal(pick({ mine: false, theirs: false }), base);
});

test('compose: all mine is my text and all theirs is theirs, whatever was changed', () => {
  const base = L('1', '2', '3', '4', '5', '6');
  const mine = L('1', 'm2', '3', 'mm', '5', '6');
  const theirs = L('1', 't2', '3', '4', 't5', '6');
  const d = differences(base, mine, theirs);
  assert.equal(compose(d, () => ({ mine: true, theirs: false })), mine);
  assert.equal(compose(d, () => ({ mine: false, theirs: true })), theirs);
});
