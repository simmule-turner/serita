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

test('C-c C-x - makes an item of a timer list, after, before or split, and says when the item is not of one (conformance 0.1.200, 0.1.202)', () => {
  const at = (text, line, col) => T.timerItem(text, line, col === 'end' ? text.split('\n')[line].length : col, '0:00:09');
  assert.equal(at('* A\n- 0:00:05 :: first\n- 0:00:10 :: second\n', 1, 'end').text, '* A\n- 0:00:05 :: first\n- 0:00:09 :: \n- 0:00:10 :: second\n');
  assert.equal(at('* A\n- 0:00:05 :: first\n- 0:00:10 :: second\n', 2, 0).text, '* A\n- 0:00:05 :: first\n- 0:00:09 :: \n- 0:00:10 :: second\n');
  assert.equal(at('* A\n- 0:00:05 :: first thing\n', 1, 15).text, '* A\n- 0:00:05 :: fi\n- 0:00:09 :: rst thing\n');
  assert.equal(at('* A\n- 0:00:05 :: first thing\n', 1, 5).text, '* A\n- 0:00:09 :: \n- 0:00:05 :: first thing\n');
  assert.equal(at('* A\n- 0:00:05 :: first\n  - 0:00:07 :: inner\n', 2, 'end').text, '* A\n- 0:00:05 :: first\n  - 0:00:07 :: inner\n  - 0:00:09 :: \n');
  assert.equal(at('* A\n1) 0:00:05 :: first\n', 1, 'end').text, '* A\n1) 0:00:05 :: first\n2) 0:00:09 :: \n');
  assert.equal(at('* A\n- 0:00:05 :: first\n  more text\n', 2, 'end').text, '* A\n- 0:00:05 :: first\n  more text\n- 0:00:09 :: \n');
  assert.equal(at('* A\n- 0:00:05 :: first\n\nafter\n', 2, 0).text, '* A\n- 0:00:05 :: first\n- 0:00:09 :: \n\nafter\n');
  assert.equal(at('* A\n- 0:00:05 :: first\n\n\n', 3, 0).text, '* A\n- 0:00:05 :: first\n\n- 0:00:09 :: \n');
  assert.equal(at('* A\n- plain\n- 0:00:05 :: first\n', 2, 'end').text, '* A\n- plain\n- 0:00:05 :: first\n- 0:00:09 :: \n');
  for (const text of ['* A\n- plain\n', '* A\n- term :: desc\n', '* A\n- [ ] 0:00:05 :: first\n', '* A\n- -0:00:05 :: first\n', '* A\n- 0:00:05 :: first\n- plain\n']) {
    assert.equal(at(text, text.split('\n').length - 2, 'end').error, 'This is not a timer list');
  }
});

test('C-c C-x - on a line of text writes the item at the start of the line, on an empty line there', () => {
  const at = (text, line, col) => T.timerItem(text, line, col, '0:00:09');
  assert.equal(at('* A\nbody text here\n', 1, 5).text, '* A\n- 0:00:09 :: body text here\n');
  assert.equal(at('* A\nbody text here\n', 0, 3).text, '- 0:00:09 :: * A\nbody text here\n');
  assert.equal(at('* A\none\n\ntwo\n', 2, 0).text, '* A\none\n- 0:00:09 :: \ntwo\n');
  assert.equal(at('* A\nbody text here\n', 1, 5).col, 13);
});

test('C-u C-u C-c C-x . moves every H:MM:SS in the region, and a - before one is not part of it (conformance 0.1.202)', () => {
  const t = '* A\n- 0:01:00 :: one\n- 0:00:30 :: two\nnot a timer 0:05:00\n- 1:00:00 :: three\n- -0:00:10 :: four\n';
  const all = (d) => T.changeTimes(t, 0, t.length, d);
  assert.equal(all(30).text, '* A\n- 0:01:30 :: one\n- 0:01:00 :: two\nnot a timer 0:05:30\n- 1:00:30 :: three\n- -0:00:40 :: four\n');
  assert.equal(all(-45).text, '* A\n- 0:00:15 :: one\n- -0:00:15 :: two\nnot a timer 0:04:15\n- 0:59:15 :: three\n- --0:00:35 :: four\n');
  assert.equal(all(-120).text, '* A\n- -0:01:00 :: one\n- -0:01:30 :: two\nnot a timer 0:03:00\n- 0:58:00 :: three\n- --0:01:50 :: four\n');
  assert.equal(all(3600).text.split('\n')[1], '- 1:01:00 :: one');
  assert.equal(all(0).error, 'No change');
  assert.equal(T.changeTimes(t, 22, 38, 10).text, t.replace('0:00:30', '0:00:40'));
  assert.deepEqual(T.changeTimes(t, 5, 5, 10).edits, []);
  assert.deepEqual(['+0:00:30', '1:30', '30', '-0:00:45', 'abc'].map(T.parseOffset), [30, 90, 30, -45, null]);
});

test('the countdown answer is minutes, or h:mm:ss read by leading numbers (conformance 0.1.200, 0.1.202)', () => {
  const cases = [['5', 300], ['90', 5400], ['0', 0], ['1:30', 90], ['00:30', 30], ['1:02:03', 3723], ['90 sec', 90], ['2 min', 2], ['1h', 1], ['-5', -5], ['1.5', 1.5], ['  7 ', 420]];
  for (const [typed, secs] of cases) assert.equal(T.parseCountdown(typed), secs, typed);
  for (const typed of ['', '   ', 'soon']) assert.equal(T.parseCountdown(typed), null, typed);
});

test('a countdown shows what is left, pauses, and runs out', () => {
  let c = T.countdown(1_000, 300, 'Write report');
  assert.equal(T.countdownSeconds(c, 1_000), 300);
  assert.equal(T.countdownSeconds(c, 1_001), 299); // the first moment already shows 0:04:59, as Emacs does
  assert.equal(T.format(T.countdownSeconds(c, 1_001)), '0:04:59 ');
  assert.equal(T.countdownDone(c, 300_999), false);
  assert.equal(T.countdownDone(c, 301_000), true);
  c = T.pauseOrContinueCountdown(c, 61_000);
  assert.equal(T.countdownSeconds(c, 999_999), 240);
  assert.equal(T.countdownDone(c, 999_999), false);
  c = T.pauseOrContinueCountdown(c, 100_000);
  assert.equal(T.countdownSeconds(c, 100_000), 240);
  assert.equal(T.countdownSeconds(c, 400_000), 0);
  assert.equal(T.countdownSeconds(T.countdown(0, -5), 0), 0);
});

test('the first timer of a region, for the empty answer of the difference prompt (conformance 0.1.204)', () => {
  const t = '* A\n- 0:01:00 :: one\n- 0:00:30 :: two\n';
  assert.equal(T.firstTimer(t, 0, t.length), 60);
  assert.equal(T.firstTimer(t, 21, t.length), 30);
  assert.equal(T.firstTimer('no timers', 0, 9), null);
  assert.equal(T.firstTimer('- -0:00:10 :: one\n- 0:00:30 :: two\n', 0, 36), -10);
  assert.equal(T.changeTimes(t, 0, t.length, -60).text, '* A\n- 0:00:00 :: one\n- -0:00:30 :: two\n');
});
