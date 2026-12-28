// The questions about time away from a clock and clocks left open, answered as in the recorded cases of Emacs 30.1 (conformance 0.1.271).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { idleTooLong, openClocks, resolvePlan, spelled, whenSaid } from '../core/clock-resolve.js';
import { cancelClock, clockIn, clockOut, parseIntoDrawer } from '../core/clock.js';
import { analyze } from '../core/outline.js';
import { formatStamp } from '../core/timestamp.js';
import { createClockAway } from '../app/ui/clockaway.js';

const NOW = new Date(Date.UTC(2026, 11, 28, 0, 33, 31));
const at = (minutes) => new Date(NOW.getTime() - minutes * 60000);
const stamp = (d) => formatStamp(d, { time: true, active: false });
const cases = JSON.parse(readFileSync(new URL('./fixtures/emacs-clock-away.json', import.meta.url)));
const BACK = Symbol('back');

before(() => {
  const every = globalThis.setInterval; globalThis.setInterval = (...a) => every(...a).unref(); // the app's timers do not keep the test open
  globalThis.document = { hidden: false, createElement: () => ({}), addEventListener() {} };
});

/** The app around the questions, with texts in memory. `answers` are given one by one; with none left a question is left as by C-g. */
function world(c) {
  const m = new Map();
  globalThis.localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  const drawer = parseIntoDrawer(c.drawer ?? '');
  const texts = Object.fromEntries(Object.entries(c.files).map(([n, t]) => [n, t.replace(/@(\d+)/g, (_, n2) => stamp(at(Number(n2))))]));
  if (c.clock) texts['f.org'] = clockIn(texts['f.org'], analyze(texts['f.org']).heads.find((x) => x.title === (c.kind === 'in' ? c.head : 'One')).line, at(c.clock), drawer).text;
  const start = new Date(at(c.clock ?? 0)); start.setUTCSeconds(0, 0);
  if (c.clock) m.set('serita.clock', start.toISOString());
  if (c.idle !== undefined) m.set('serita.lastInput', String(Date.now() - c.idle * 60000));
  const w = { texts, said: [], errors: [], asked: 0, answers: [...c.answers], quit: false, went: null };
  const live = (n) => ({ id: n, name: n, title: n, text: texts[n] });
  let turn;
  const running = () => { let first = null; for (const n of Object.keys(texts)) for (const o of openClocks(texts[n]).reverse()) { const r = { buffer: live(n), ...o }; if (w.away.mine(r)) return r; first ??= r; } return first; };
  w.running = running;
  w.away = createClockAway({
    BACK, running, now: () => NOW, stamp, setting: (k) => ({ 'org-clock-idle-time': c.limit, 'org-clock-auto-clock-resolution': c.when })[k],
    message: (t, bad) => { if (t === 'Quit') w.quit = true; else if (bad) w.errors.push(t); else w.said.push(t); }, failure: (e) => { throw e; }, beforeAsking() {},
    choose: async (title, items) => { w.asked++; turn = w.answers.shift(); if (!turn || turn[0] === 'C-g') return undefined; assert.ok(items.some((i) => i.key === turn[0])); return turn[0]; },
    askMinutes: async ({ total }) => { const v = turn[1] ?? total; if (v > total) { w.refused = true; return undefined; } return v; },
    askTime: async () => null,
    ask: async () => { w.askedFrom = true; return w.from; },
    files: async () => Object.keys(texts).map(live),
    open: async (x) => { const o = openClocks(texts[x.file.id]).find((y) => y.start.getTime() === x.start.getTime() && y.title === x.title); return o ? { buffer: live(x.file.id), ...o } : null; },
    oneStep: () => () => {},
    stop: async (x, when) => { const n = x.buffer.id; const o = openClocks(texts[n]).find((y) => y.start.getTime() === x.start.getTime() && y.title === x.title); const r = clockOut(texts[n], o.clockLine, x.start, when); texts[n] = r.text; if (w.away.mine(x)) w.away.stopped(); return `Clock stopped at ${r.stopped}`; },
    cancel: (x) => { texts[x.buffer.id] = cancelClock(texts[x.buffer.id], x.clockLine).text; },
    start: async (x, when) => { const r = clockIn(texts[x.buffer.id], x.headLine, when, drawer); texts[x.buffer.id] = r.text; w.away.started(when); return `Clock starts at ${r.started}`; },
    go: (x) => { w.went = x.title; },
  });
  /** What the app does for C-c C-x C-i. */
  w.clockIn = async (title) => {
    const mine = () => { const r = running(); return r && w.away.mine(r) ? r : null; };
    const r0 = mine(); if (r0 && r0.title === title) return;
    if (!(await w.away.beforeClockIn(r0 !== null))) return;
    const now = await w.away.startTime(NOW); if (now === null) return;
    const r = mine(); const said = [];
    if (r) { const n = r.buffer.id; const o = clockOut(texts[n], r.clockLine, r.start, NOW); texts[n] = o.text; said.push(`Clock stopped at ${o.stopped}`); }
    const s = clockIn(texts['f.org'], analyze(texts['f.org']).heads.find((x) => x.title === title).line, now, drawer); texts['f.org'] = s.text; w.away.started(now);
    w.said.push([...said, `Clock starts at ${s.started}`].join('. '));
  };
  return w;
}
const relative = (text) => text.replace(/\[(\d{4})-(\d\d)-(\d\d) \w+ (\d\d):(\d\d)\]/g, (_, y, mo, d, h, mi) => { const n = (Date.UTC(y, mo - 1, d, h, mi) - Date.UTC(2026, 11, 28, 0, 33)) / 60000; return `[${n < 0 ? '-' : '+'}${Math.abs(n)}]`; });

test('every answer writes the clock lines Emacs writes, asks as often, and leaves the same clock running', async () => {
  assert.ok(cases.length > 100);
  let run = 0;
  for (const c of cases) {
    if (c.kind === 'in' && c.answers.some(([k]) => k === 'j' || k === 'J')) continue; // goes to the clock and clocks nothing in, on purpose
    const w = world(c);
    if (c.then) w.from = c.then[0] === 'y';
    if (c.kind === 'idle') { w.away.watch(); await new Promise((r) => { setTimeout(r, 0); }); } else if (c.kind === 'resolve') await w.away.resolveAll({ onlyLeft: c.only }); else await w.clockIn(c.head);
    if (c.then) await w.clockIn('Two');
    for (const [n, t] of Object.entries(c.result)) if (n in w.texts) assert.equal(relative(w.texts[n]), t, `${c.id} ${c.question}: ${n}`);
    const r = w.running();
    assert.equal(r && w.away.mine(r) ? r.title : null, c.running, `${c.id} ${c.question}: running`);
    if (c.error) assert.ok(w.refused, `${c.id}: refused`);
    if (c.then?.length) assert.ok(w.askedFrom, `${c.id}: asks to start from then`);
    run++;
  }
  assert.ok(run > 100, String(run));
});

test('at a clock-in, Go to that clock goes there and clocks nothing in; J stops it first', async () => {
  for (const [key, stoppedToo] of [['j', false], ['J', true]]) {
    const c = cases.find((x) => x.kind === 'in' && x.answers[0]?.[0] === 'k'); const w = world({ ...c, answers: [[key, null]] });
    await w.clockIn('Two');
    assert.equal(w.went, 'One'); assert.equal(openClocks(w.texts['f.org']).length, stoppedToo ? 0 : 1); assert.ok(!/\* Two\n:LOGBOOK:/.test(w.texts['f.org']));
  }
});

test('the idle question comes after more minutes than the limit, and never without one', () => {
  assert.equal(idleTooLong('15', 15), false); assert.equal(idleTooLong('15', 15.1), true); assert.equal(idleTooLong('0', 1), true);
  for (const v of [undefined, '', 'nil']) assert.equal(idleTooLong(v, 9999), false);
});

test('a time to keep to must lie between the start and now; minutes are whole and not negative', () => {
  const o = { start: at(60), since: at(20), now: NOW };
  assert.deepEqual(resolvePlan('T', { ...o, value: at(30) }).close, at(30)); assert.equal(resolvePlan('t', { ...o, value: at(30) }).restart, NOW); assert.equal(resolvePlan('t', { ...o, value: at(0) }).resume, true);
  assert.throws(() => resolvePlan('t', { ...o, value: at(-5) }), /future/); assert.throws(() => resolvePlan('t', { ...o, value: at(90) }), /before the clock started/);
  for (const value of [-5, 21, 2.5, NaN]) assert.throws(() => resolvePlan('k', { ...o, value }), /from 0 to 20/);
});

test('how long and since when, in words', () => {
  assert.equal(spelled(1), '1 minute'); assert.equal(spelled(20), '20 minutes'); assert.equal(spelled(60), '1 hour'); assert.equal(spelled(1042), '17 hours 22 minutes'); assert.equal(spelled(2 * 1440 + 185), '2 days 3 hours');
  assert.equal(whenSaid(new Date(Date.UTC(2026, 11, 28, 0, 2)), NOW), '0:02'); assert.equal(whenSaid(at(60), NOW), 'yesterday 23:33'); assert.match(whenSaid(at(60 * 24 * 10), NOW), /^Fri, Dec 18 0:33$/);
});
