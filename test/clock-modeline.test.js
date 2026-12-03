import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clockMinutes, clockHeading, clockString } from '../core/clock.js';
import { parseFormat, fromMinutes, DEFAULT_FORMAT_TEXT } from '../core/duration.js';

// Expected strings are what Emacs 30.1 held in org-mode-line-string (conformance v0.1.119, x14-ml-* and x14-mlt-*).
const fmt = (m) => fromMinutes(m, parseFormat(DEFAULT_FORMAT_TEXT));
const NOW = new Date(Date.UTC(2026, 10, 26, 9, 45));
const PRIOR = '* TODO Task\n:LOGBOOK:\nCLOCK: [2026-11-26 Thu 09:30]\nCLOCK: [2026-11-26 Thu 08:00]--[2026-11-26 Thu 09:10] =>  1:10\n:END:\n* Other\n';

test('the clock string is [total/effort] (heading) with a trailing space', () => {
  assert.equal(clockString(15, null, 'Task', 0, fmt), '[0:15] (Task) ');
  assert.equal(clockString(15, 120, 'Task', 0, fmt), '[0:15/2:00] (Task) ');
  assert.equal(clockString(9696, 10, 'Task', 0, fmt), '[6d 17:36/0:10] (Task) ');
});
test('org-clock-string-limit cuts the whole string', () => {
  assert.equal(clockString(9696, null, 'Task', 6, fmt), '[6d 17');
});
test('the heading loses links and cookies', () => {
  assert.equal(clockHeading('Fix [[http://x.org][the link]] now [1/2]'), 'Fix the link now');
  assert.equal(clockHeading('See [[http://x.org]]'), 'See http://x.org');
});
test('totals: all and nil count every clock, current only the running one, today the clocks of today', () => {
  assert.equal(clockMinutes(PRIOR, 0, NOW, 'all'), 85);
  assert.equal(clockMinutes(PRIOR, 0, NOW, 'auto'), 85);
  assert.equal(clockMinutes(PRIOR, 0, NOW, 'current'), 15);
  assert.equal(clockMinutes(PRIOR, 0, NOW, 'today'), 85);
  assert.equal(clockMinutes(PRIOR, 0, new Date(Date.UTC(2026, 10, 27, 9, 45)), 'today'), 585); // the running clock is cut at midnight
});
test('repeat counts the clocks since :LAST_REPEAT:, and auto chooses it on a repeating task', () => {
  const t = '* TODO Task\nSCHEDULED: <2026-11-27 Fri +1d>\n:PROPERTIES:\n:LAST_REPEAT: [2026-11-26 Thu 09:00]\n:END:\n:LOGBOOK:\nCLOCK: [2026-11-26 Thu 09:30]\nCLOCK: [2026-11-26 Thu 08:00]--[2026-11-26 Thu 09:10] =>  1:10\n:END:\n';
  assert.equal(clockMinutes(t, 0, NOW, 'repeat'), 25);
  assert.equal(clockMinutes(t, 0, NOW, 'auto'), 25);
  assert.equal(clockMinutes(t, 0, NOW, 'all'), 85);
});
