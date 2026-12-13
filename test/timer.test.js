import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../core/timer.js';
import * as F from '../core/footnote.js';

test('the timer value is H:MM:SS', () => {
  assert.equal(T.valueString(0), '0:00:00');
  assert.equal(T.valueString(75), '0:01:15');
  assert.equal(T.valueString(3661), '1:01:01');
  assert.equal(T.valueString(-5), '-0:00:05');
  assert.equal(T.format(12), '0:00:12 ');
});

test('the timer counts from its start and keeps an offset', () => {
  const t = T.start(10_000, 60);
  assert.equal(T.seconds(t, 10_000), 60);
  assert.equal(T.seconds(t, 15_900), 65);
  assert.equal(T.seconds(null, 0), null);
});

test('pausing stops the count and continuing leaves the pause out', () => {
  let t = T.start(0);
  t = T.pauseOrContinue(t, 5_000);
  assert.equal(T.seconds(t, 99_000), 5);
  t = T.pauseOrContinue(t, 20_000);
  assert.equal(T.seconds(t, 25_000), 10);
});

test('an offset is read as H:MM:SS, M:SS or seconds', () => {
  assert.equal(T.parseOffset('0:05:00'), 300);
  assert.equal(T.parseOffset('5:00'), 300);
  assert.equal(T.parseOffset('90'), 90);
  assert.equal(T.parseOffset('-0:00:10'), -10);
  assert.equal(T.parseOffset('soon'), null);
});

test('the footnote button types the next free number, counting those typed before', () => {
  const text = '* A\n[fn:1] one\n';
  assert.deepEqual(F.reference(text, [], {}), { ref: '[fn:2]', label: '2' });
  assert.deepEqual(F.reference(text, ['2'], {}), { ref: '[fn:3]', label: '3' });
});

test('the footnote button follows org-footnote-auto-label and org-footnote-define-inline', () => {
  assert.deepEqual(F.reference('', [], { autoLabel: 'anonymous' }), { ref: '[fn::]', label: null });
  assert.deepEqual(F.reference('', [], { defineInline: true }), { ref: '[fn:1:]', label: null });
  assert.deepEqual(F.reference('', [], { autoLabel: 'confirm' }), { need: 'label' });
  assert.deepEqual(F.reference('', [], { autoLabel: 'confirm', label: 'x' }), { ref: '[fn:x]', label: 'x' });
  assert.deepEqual(F.reference('', [], { autoLabel: 'nil', label: '' }), { ref: '[fn::]', label: null });
  assert.match(F.reference('', [], { autoLabel: 'random' }).label, /^[0-9a-f]{15}$/);
});

test('definitions are added once, in the section, and what they shifted is reported', () => {
  const text = '* Footnotes\n\n[fn:1] one\n\n* A [fn:2]\n';
  const r = F.define(text, 4, ['1', '2'], {});
  assert.equal(r.text, '* Footnotes\n\n[fn:2] \n\n[fn:1] one\n\n* A [fn:2]\n');
  assert.deepEqual(r.inserts, [{ at: 2, from: 1, count: 2 }]);
  const fresh = F.define('* A [fn:1]\n', 0, ['1'], {});
  assert.equal(fresh.text, '* A [fn:1]\n\n* Footnotes\n\n[fn:1] \n');
  assert.deepEqual(fresh.inserts, []);
  assert.equal(F.define('* A [fn:1]\n', 0, ['1'], { section: null }).text, '* A [fn:1]\n\n[fn:1] \n');
});

// Run 0.1.187 (Emacs 30.1): a footnote typed in a heading title.
const HEAD = '* TODO [#A] Plan the review :work:\nbody\n';
test('a footnote in a heading title goes at the cursor and its definition under Footnotes (run 0.1.187)', () => {
  const r = F.action(HEAD, 0, 16, { opts: {} });
  assert.equal(r.text, '* TODO [#A] Plan[fn:1] the review :work:\nbody\n\n* Footnotes\n\n[fn:1] \n');
  assert.deepEqual([r.line, r.col], [5, 6]);
  const end = F.action(HEAD, 0, 27, { opts: {} });
  assert.equal(end.text, '* TODO [#A] Plan the review[fn:1] :work:\nbody\n\n* Footnotes\n\n[fn:1] \n');
});
test('without a footnote section the definition goes at the end of the entry (run 0.1.187)', () => {
  const r = F.action('* Plan the review\nbody\n\nmore\n', 0, 6, { opts: { section: null } });
  assert.equal(r.text, '* Plan the review\nbody\n\nmore\n\n[fn:1] \n'.replace('Plan the', 'Plan[fn:1] the').replace('\n\n[fn:1] \n', '\n\n[fn:1] \n'));
});
test('a footnote cannot start on the stars of a heading (run 0.1.187)', () => {
  assert.equal(F.allowedAt(['* ', 'body'], 0, 1), false);
  assert.equal(F.allowedAt(['** Plan', 'body'], 0, 2), false);
  assert.equal(F.allowedAt(['* Plan', 'body'], 0, 6), true);
});

test('the start time is shown as HH:MM:SS', () => assert.match(T.clockString(Date.now()), /^\d\d:\d\d:\d\d$/));
