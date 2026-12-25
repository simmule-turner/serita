// The TODO state changes of core/todo-state.js against what Emacs 30.1 (Org 9.7.11) did in conformance round 0.1.215, in four documents
// (plain, keyword sets with log marks, repeating tasks, dependencies), with 14 log, repeat and tag settings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { todoStatisticsFrom } from '../core/outline-edit.js';
import { changeTodoState, notesNeeded } from '../core/todo-state.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/todo-oracle-215.json', import.meta.url), 'utf8'));
const NOW = new Date(Date.UTC(2026, 10, 26, 9, 30));
const TRIGGERS = [{ state: 'DONE', changes: [['done', true], ['wait', false]] }, { state: 'done', changes: [['fin', true]] }, { state: 'TODO', changes: [['done', false], ['open', true]] }, { state: 'todo', changes: [['w', true]] }];
const SETS = {
  s0: {}, logtime: { logDone: 'time' }, lognote: { logDone: 'note' }, drawer: { logDone: 'time', drawer: 'LOGBOOK' }, norep: { logDone: 'time', logRepeat: 'off' },
  repnote: { logRepeat: 'note', drawer: 'LOGBOOK' }, drawerstr: { logDone: 'time', logRepeat: 'time', drawer: 'LOG' }, repto: { logDone: 'time', repeatToState: 'NEXT' },
  append: { logDone: 'time', drawer: 'LOGBOOK', logReversed: false }, keepclosed: { logDone: 'time' }, datelog: { logDone: 'time', doneWithTime: false },
  dep: {}, depbox: {}, tagtrig: { tagTriggers: TRIGGERS }, noprop: { logDone: 'time', shiftChange: false },
};
const CMDS = {
  cyc: {}, right: { ring: true }, left: { dir: -1, ring: true }, sright: { ring: true, shift: true }, sleft: { dir: -1, ring: true, shift: true }, prevset: { a: { list: 16 }, set: 'previous' },
  note: { a: { list: 4 } }, nth2: { a: { num: 2 } }, nextset: { a: { list: 16 } }, none: { target: null }, done: { target: 'DONE' }, todo: { target: 'TODO' }, next: { target: 'NEXT' },
  canc: { target: 'CANCELED' }, fixed: { target: 'FIXED' },
};

function run(doc, set, cmd, line) {
  const st = SETS[set];
  const answers = ['a note', 'second note'];
  let text = fx.docs[doc];
  let at = line;
  const one = (name) => {
    const m = CMDS[name];
    const ctx = { a: m.a, ring: m.ring, shift: m.shift, set: m.set, target: m.target, tagsColumn: -77, logDone: st.logDone ?? 'off', logRepeat: st.logRepeat ?? 'time', drawer: () => st.drawer ?? null, now: NOW, headings: {}, checklist: false, repeatToState: st.repeatToState, doneWithTime: st.doneWithTime, shiftChange: st.shiftChange, tagTriggers: st.tagTriggers, logReversed: st.logReversed };
    const dir = m.dir ?? 1;
    const need = notesNeeded(text, at, dir, ctx);
    const notes = {};
    if (need.first) notes.note = answers.shift() ?? '';
    if (need.kw) notes.kwNote = answers.shift() ?? '';
    const r = changeTodoState(text, at, dir, ctx, notes);
    text = r.text;
    at = r.line ?? at;
  };
  if (cmd === 'cyc3') { one('cyc'); one('cyc'); one('cyc'); } else one(cmd);
  return text;
}

// In that batch run the links were not displayed as links, so tags after one stand further left than in a window (conformance 0.1.259 tags): the blanks there are not compared.
const loose = (s) => s.replace(/^(\*.*\[\[.*?\S)[ \t]+(:\S+:)$/gm, '$1 $2');

test('TODO state changes agree with Emacs', () => {
  todoStatisticsFrom(() => ({ hierarchical: true, provide: 't', column: -77 }));
  const bad = [];
  for (const [doc, set, cmd, line, want] of fx.cases) {
    let got;
    try { got = run(doc, set, cmd, line); } catch (e) { got = `error: ${e.message}`; }
    if (loose(got) !== loose(want)) bad.push(`${doc} ${set} ${cmd} ${line}`);
  }
  assert.deepEqual(bad.slice(0, 10), []);
  assert.ok(fx.cases.length > 2000);
});
