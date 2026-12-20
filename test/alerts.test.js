import test from 'node:test';
import assert from 'node:assert/strict';
import { apptTimes, createAlerts, apptEntries, apptText, effortText, effortLeft, dateText } from '../core/alerts.js';
import { loadInit } from '../core/init.js';

const probe = (opts = {}) => {
  const log = [];
  const a = createAlerts({ ...opts, onMessage: (t, bad) => log.push(`${bad ? 'err' : 'msg'}:${t}`), onBeep: () => log.push('beep'), onNotify: (n) => log.push(`note:${n.title}|${n.body}`), onVibrate: () => log.push('vibrate') });
  return { a, log };
};
const D = new Date(Date.UTC(2026, 11, 19));
const two = [{ at: 117, text: '01:57 One', key: 'a' }, { at: 119, text: '01:59 Two', key: 'b' }];

test('a timer that ends shows the heading, then ": time out", and notifies', () => {
  const { a, log } = probe();
  a.timerDone('TODO Work on this');
  assert.deepEqual(log, ['msg:TODO Work on this: time out', 'note:Timer done|TODO Work on this: time out', 'vibrate']);
  log.length = 0; a.timerDone('');
  assert.equal(log[0], 'msg:Timer done');
});

test('org-timer-done-hook runs its functions with the newest first, and t appends', () => {
  const { a, log } = probe({ functions: '(defun f1 () (message "1")) (defun f2 () (message "2")) (defun f3 () (message "3"))', alerts: "(add-hook 'org-timer-done-hook 'f1) (add-hook 'org-timer-done-hook 'f2) (add-hook 'org-timer-done-hook 'f3 t)" });
  a.timerDone('x');
  assert.deepEqual(log.slice(0, 3), ['msg:2', 'msg:1', 'msg:3']);
});

test('an error in a hook is shown as Emacs shows it, and the timer still ends', () => {
  const { a, log } = probe({ functions: '(defun bad () (error "boom")) (defun ok () (message "ok"))', alerts: "(add-hook 'org-timer-done-hook 'bad) (add-hook 'org-timer-done-hook 'ok)" });
  a.timerDone('x');
  assert.ok(log.includes('err:Error running timer: (error "boom")'));
  assert.ok(log.includes('msg:x: time out'));
});

test('remove-hook takes a function out, and add-hook twice adds it once', () => {
  const { a, log } = probe({ functions: '(defun f1 () (message "1"))', alerts: "(add-hook 'org-timer-done-hook 'f1) (add-hook 'org-timer-done-hook 'f1)" });
  a.timerDone('x');
  assert.equal(log.filter((l) => l === 'msg:1').length, 1);
  const r = probe({ functions: '(defun f1 () (message "1"))', alerts: "(add-hook 'org-timer-done-hook 'f1) (remove-hook 'org-timer-done-hook 'f1)" });
  r.a.timerDone('x');
  assert.ok(!r.log.includes('msg:1'));
});

test('org-show-notification-handler replaces the default, and ignore omits it', () => {
  const { a, log } = probe({ functions: '(defun h (s) (message "H %s" s) (beep))', alerts: "(setq org-show-notification-handler 'h)" });
  assert.equal(a.timerDone('Work'), true);
  assert.deepEqual(log, ['msg:H Work: time out', 'beep']);
  const q = probe({ alerts: "(setq org-show-notification-handler 'ignore)" });
  q.a.timerDone('Work');
  assert.deepEqual(q.log, []);
  assert.equal(q.a.silent('timer'), true);
  assert.equal(probe().a.silent('timer'), false);
});

test('org-clock-sound t beeps twice, and nothing else does', () => {
  const { a, log } = probe({ settings: { 'org-clock-sound': 't' } });
  a.timerDone('x');
  assert.equal(log.filter((l) => l === 'beep').length, 2);
  const n = probe();
  n.a.timerDone('x');
  assert.equal(n.log.filter((l) => l === 'beep').length, 0);
});

test('on a device that sets its own alarm the default adds no second notification', () => {
  const { a, log } = probe({ scheduled: true });
  a.timerDone('Work');
  assert.deepEqual(log, ['msg:Work: time out']);
});

test('notifications-notify sends the title and the body', () => {
  const { a, log } = probe({ functions: '(defun h (s) (notifications-notify :title "Hi" :body s :urgency (quote critical)))', alerts: "(setq org-show-notification-handler 'h)" });
  a.timerDone('Work');
  assert.deepEqual(log, ['note:Hi|Work: time out']);
});

test('the clock effort text is the one Emacs gives', () => {
  assert.equal(effortText('Work', '0:30'), 'Task ‘Work’ should be finished by now. (0:30)');
  assert.equal(effortText('See [[https://x.org][the site]] [[b]]', '2d'), 'Task ‘See the site b’ should be finished by now. (2d)');
  const { a, log } = probe({ settings: { 'org-clock-sound': 't' } });
  a.effortReached('Work', '30');
  assert.deepEqual(log, ['beep', 'beep', 'msg:Task ‘Work’ should be finished by now. (30)', 'note:Effort reached|Task ‘Work’ should be finished by now. (30)', 'vibrate']);
});

test('time clocked before counts toward the Effort', () => {
  assert.equal(effortLeft('1:00', 40), 20);
  assert.equal(effortLeft('0:30', 40), 0);
  assert.equal(effortLeft('0:00', 0), null);
  assert.equal(effortLeft('', 0), null);
});

test('appointments: the text has the time, keyword, priority and tags aligned', () => {
  assert.equal(apptText({ time: '1:57', text: 'Item', tags: [], itags: [] }), '01:57 Item');
  const t = apptText({ time: '01:57', text: 'TODO [#A] Item text', tags: ['work', 'home'], itags: [] });
  assert.equal(t, '01:57 TODO [#A] Item text                   :work:home:');
  assert.equal(t.length, 55);
});

test('appointments: timed entries of today count, others do not', () => {
  const e = (o) => ({ kind: 'scheduled', time: '09:00', text: 'T', file: 0, line: 0, tags: [], ...o });
  const got = apptEntries([e({}), e({ kind: 'deadline', time: '08:30' }), e({ done: true }), e({ time: null }), e({ kind: 'sexp' }), e({ kind: 'stamp', time: '07:15' })]);
  assert.deepEqual(got.map((x) => x.at), [435, 510, 540]);
  assert.equal(apptEntries([e({})], () => 30)[0].warn, 30);
});

test('appt-check shows what is within the warning time (12 minutes by default), with one beep', () => {
  for (const [ahead, shown] of [[0, true], [12, true], [13, false], [30, false], [-2, false]]) {
    const { a, log } = probe({ alerts: "(setq appt-disp-window-function 'ignore)" });
    assert.equal(a.apptCheck([{ at: 100 + ahead, text: 'x', key: 'k' }], 100, D), shown, `${ahead}`);
    assert.equal(log.filter((l) => l === 'beep').length, shown ? 1 : 0);
  }
});

test('appt-disp-window-function gets the minutes, the date and the text, or lists of each', () => {
  const { a, log } = probe({ functions: '(defun d (m dt s) (message "%S|%S|%S" m dt s))', alerts: "(setq appt-disp-window-function 'd)" });
  a.apptCheck([two[0]], 112, D);
  assert.deepEqual(log.filter((l) => l.startsWith('msg')), ['msg:"5"|"Sat Dec 19 "|"01:57 One"']);
  log.length = 0;
  a.apptCheck(two, 112, D);
  assert.deepEqual(log.filter((l) => l.startsWith('msg')), ['msg:("5" "7")|"Sat Dec 19 "|("01:57 One" "01:59 Two")']);
  assert.equal(dateText(D), 'Sat Dec 19 ');
});

test('appointments: the default shows the text and notifies; appt-display-format nil shows nothing but still beeps; appt-audible nil is silent', () => {
  const d = probe();
  d.a.apptCheck([two[0]], 112, D);
  assert.deepEqual(d.log, ['beep', 'msg:01:57 One', 'note:Appointment|01:57 One', 'vibrate']);
  const n = probe({ alerts: '(setq appt-display-format nil)' });
  n.a.apptCheck([two[0]], 112, D);
  assert.deepEqual(n.log, ['beep']);
  assert.equal(n.a.silent('appt'), true);
  const q = probe({ alerts: '(setq appt-audible nil)' });
  q.a.apptCheck([two[0]], 112, D);
  assert.ok(!q.log.includes('beep'));
});

test('appointments: shown again only after appt-display-interval', () => {
  const shown = new Map();
  const { a } = probe();
  assert.equal(a.apptCheck([two[0]], 112, D, shown), true);
  assert.equal(a.apptCheck([two[0]], 113, D, shown), false);
  assert.equal(a.apptCheck([two[0]], 115, D, shown), true);
  const one = probe({ alerts: '(setq appt-display-interval 1)' });
  const s2 = new Map();
  one.a.apptCheck([two[0]], 112, D, s2);
  assert.equal(one.a.apptCheck([two[0]], 113, D, s2), true);
});

test('appointments are off until appt-activate or the setting; the warning time follows appt-message-warning-time', () => {
  assert.equal(probe().a.apptActive(), false);
  assert.equal(probe({ alerts: '(appt-activate 1)' }).a.apptActive(), true);
  assert.equal(probe({ alerts: '(appt-activate -1)', settings: { 'appt-active': 't' } }).a.apptActive(), false);
  assert.equal(probe({ settings: { 'appt-active': 't' } }).a.apptActive(), true);
  assert.equal(probe().a.warnMinutes(), 12);
  assert.equal(probe({ settings: { 'appt-message-warning-time': '20' } }).a.warnMinutes(), 20);
  assert.equal(probe({ alerts: '(setq appt-message-warning-time 5)', settings: { 'appt-message-warning-time': '20' } }).a.warnMinutes(), 5);
});

test('the init file passes its hooks, handlers and variables on, and its settings through', async () => {
  const src = `(defvar my-tag "quiet")
(defun my-note () (message "done %s" my-tag))
(add-hook 'org-timer-done-hook #'my-note)
(add-hook 'org-timer-done-hook (lambda () (message "second")))
(setq appt-message-warning-time 20 org-clock-sound t)
(appt-activate 1)
(add-hook 'unrelated-hook 'x)`;
  const r = await loadInit({ file: 'init.el', read: async () => src, trusted: async () => true });
  assert.deepEqual(r.settings, { 'appt-message-warning-time': '20', 'org-clock-sound': 't', 'appt-active': 't' });
  assert.deepEqual(r.report, []);
  assert.ok(!r.alerts.includes('unrelated-hook'));
  const { a, log } = probe({ functions: r.functions, alerts: r.alerts, settings: r.settings });
  a.timerDone('Work');
  assert.deepEqual(log.filter((l) => l.startsWith('msg')), ['msg:second', 'msg:done quiet', 'msg:Work: time out']);
  assert.equal(a.warnMinutes(), 20);
  assert.equal(log.filter((l) => l === 'beep').length, 2);
});

test('appt-display-interval comes from the init file or the Settings row, as a whole number of minutes', async () => {
  const { loadInit } = await import('../core/init.js');
  const r = await loadInit({ file: 'init.el', read: async () => '(setq appt-display-interval 5)', trusted: async () => true });
  assert.deepEqual(r.report, []);
  assert.equal(r.settings['appt-display-interval'], '5');
  assert.match((await loadInit({ file: 'init.el', read: async () => '(setq appt-display-interval 0)', trusted: async () => true })).report[0].message, /Expected/);
  const D = new Date(2026, 0, 1);
  const item = [{ at: 108, text: 'x', key: 'k' }];
  for (const [interval, again] of [[3, 103], [7, 107]]) {
    const a = createAlerts({ settings: { 'appt-display-interval': String(interval) } });
    const shown = new Map();
    assert.equal(a.apptCheck(item, 100, D, shown), true);
    assert.equal(a.apptCheck(item, again - 1, D, shown), false, `${interval}: not before the interval`);
    assert.equal(a.apptCheck(item, again, D, shown), true, `${interval}: again after the interval`);
  }
});

test('an appointment is scheduled at its warning time, then every interval until its time', () => {
  assert.deepEqual(apptTimes(1044, 12, 3), [1032, 1035, 1038, 1041, 1044]);
  assert.deepEqual(apptTimes(1044, 12, 5), [1032, 1037, 1042]);
  assert.deepEqual(apptTimes(1044, 0, 3), [1044]);
  assert.equal(createAlerts({ settings: { 'appt-display-interval': '5' } }).displayInterval(), 5);
  assert.equal(createAlerts({}).displayInterval(), 3);
});
