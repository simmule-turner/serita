// TODO statistics cookies on headings, as Emacs 30.1 counts them (conformance 0.1.203 and 0.1.204).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cycleTodo, toggleCheckbox, updateCookieAt, updateStatistics, todoStatisticsFrom } from '../core/outline-edit.js';

const use = (hierarchical = true, provide = 't') => todoStatisticsFrom(() => ({ hierarchical, provide }));
const at = (t, s) => t.split('\n').findIndex((l) => l.includes(s));
/** The text after the heading holding `s` gets the state `to` (null clears it). */
const set = (t, s, to) => cycleTodo(t, at(t, s), 1, -77, to).text;
const T0 = '* H [/]\n** TODO a [/]\n*** TODO a1\n*** TODO a2\n** TODO b\n';

test('a state change counts the parent again, and with the setting off every heading above it', () => {
  use();
  assert.equal(set(T0, 'a1', 'DONE'), '* H [/]\n** TODO a [1/2]\n*** DONE a1\n*** TODO a2\n** TODO b\n');
  assert.equal(set(T0, '** TODO b', 'DONE'), '* H [1/2]\n** TODO a [/]\n*** TODO a1\n*** TODO a2\n** DONE b\n');
  use(false);
  assert.equal(set(T0, 'a1', 'DONE'), '* H [1/4]\n** TODO a [1/2]\n*** DONE a1\n*** TODO a2\n** TODO b\n');
  assert.equal(set(T0, '** TODO b', 'DONE'), '* H [1/4]\n** TODO a [/]\n*** TODO a1\n*** TODO a2\n** DONE b\n');
  const sib = '* H [/]\n** a\n*** TODO a1\n** TODO b\n';
  assert.equal(set(sib, 'a1', 'DONE'), '* H [1/2]\n** a\n*** DONE a1\n** TODO b\n');
  use();
  assert.equal(set(sib, 'a1', 'DONE'), '* H [/]\n** a\n*** DONE a1\n** TODO b\n');
});

test('done in two steps, and the parent done after them', () => {
  use();
  let t = set(set(T0, 'a1', 'DONE'), 'a2', 'DONE');
  assert.equal(t, '* H [/]\n** TODO a [2/2]\n*** DONE a1\n*** DONE a2\n** TODO b\n');
  assert.equal(set(t, '** TODO a', 'DONE'), '* H [1/2]\n** DONE a [2/2]\n*** DONE a1\n*** DONE a2\n** TODO b\n');
  use(false);
  t = set(set(T0, 'a1', 'DONE'), 'a2', 'DONE');
  assert.equal(t, '* H [2/4]\n** TODO a [2/2]\n*** DONE a1\n*** DONE a2\n** TODO b\n');
  assert.equal(set(t, '** TODO a', 'DONE'), '* H [3/4]\n** DONE a [2/2]\n*** DONE a1\n*** DONE a2\n** TODO b\n');
});

test('setting back, clearing and giving a state; percent cookies; a heading with a cookie of its own', () => {
  use();
  assert.equal(set('* H [/]\n** DONE a\n** TODO b\n', '** DONE a', 'TODO'), '* H [0/2]\n** TODO a\n** TODO b\n');
  assert.equal(set('* H [/]\n** TODO a\n** TODO b\n', '** TODO a', null), '* H [0/1]\n** a\n** TODO b\n');
  assert.equal(set('* H [/]\n** a\n** TODO b\n', '** a', 'TODO'), '* H [0/2]\n** TODO a\n** TODO b\n');
  assert.equal(set('* H [%]\n** TODO a\n** TODO b\n** TODO c\n', '** TODO a', 'DONE'), '* H [33%]\n** DONE a\n** TODO b\n** TODO c\n');
  assert.equal(set('* TODO H [/]\n** TODO a\n', '* TODO H', 'DONE'), '* DONE H [/]\n** TODO a\n');
});

test('org-provide-todo-statistics', () => {
  const ph = '* H [/]\n** TODO a\n** plain\n** DONE c\n';
  use(true, 'nil');
  assert.equal(set(T0, 'a1', 'DONE'), '* H [/]\n** TODO a [/]\n*** DONE a1\n*** TODO a2\n** TODO b\n');
  use(true, 't');
  assert.equal(set(ph, '** TODO a', 'DONE'), '* H [2/2]\n** DONE a\n** plain\n** DONE c\n');
  use(true, 'all-headlines');
  assert.equal(set(ph, '** TODO a', 'DONE'), '* H [2/3]\n** DONE a\n** plain\n** DONE c\n');
  const seq = '#+TODO: TODO NEXT | DONE\n* H [/]\n** TODO a\n** NEXT n\n** DONE c\n';
  use(true, ['TODO']);
  assert.equal(set(seq, '** TODO a', 'DONE'), '#+TODO: TODO NEXT | DONE\n* H [2/2]\n** DONE a\n** NEXT n\n** DONE c\n');
  assert.equal(updateStatistics(seq), '#+TODO: TODO NEXT | DONE\n* H [1/2]\n** TODO a\n** NEXT n\n** DONE c\n');
  use(true, ['DONE']);
  assert.equal(set(seq, '** TODO a', 'DONE'), '#+TODO: TODO NEXT | DONE\n* H [2/2]\n** DONE a\n** NEXT n\n** DONE c\n');
  use();
  const wait = '#+TODO: TODO WAIT | DONE CANCELED\n* H [/]\n** TODO a\n** CANCELED b\n';
  assert.equal(set(wait, '** TODO a', 'DONE'), '#+TODO: TODO WAIT | DONE CANCELED\n* H [2/2]\n** DONE a\n** CANCELED b\n');
});

const BOTH = '* H [/]\n- [X] x\n- [X] y\n- [ ] z\n** TODO a\n** DONE b\n** TODO c\n** TODO d\n';
const withData = (t, v) => t.replace('[/]\n', `[/]\n:PROPERTIES:\n:COOKIE_DATA: ${v}\n:END:\n`);
const cookie = (t) => /^\* H (\[[^\]]*\])/m.exec(t)[1];

test('COOKIE_DATA decides between the TODO and the checkbox count', () => {
  use();
  // a state change: the TODO count, unless COOKIE_DATA says checkbox
  assert.equal(cookie(set(BOTH, '** TODO a', 'DONE')), '[2/4]');
  assert.equal(cookie(set(withData(BOTH, 'checkbox'), '** TODO a', 'DONE')), '[/]');
  assert.equal(cookie(set(withData(BOTH, 'todo'), '** TODO a', 'DONE')), '[2/4]');
  // a toggled checkbox: the checkbox count, unless COOKIE_DATA says todo
  const z = (t) => toggleCheckbox(t, at(t, '- [ ] z')).text;
  assert.equal(cookie(z(BOTH)), '[3/3]');
  assert.equal(cookie(z(withData(BOTH, 'checkbox'))), '[3/3]');
  assert.equal(cookie(z(withData(BOTH, 'todo'))), '[/]');
  // every cookie: TODO children first, checkboxes when there are none
  assert.equal(cookie(updateStatistics(BOTH)), '[1/4]');
  assert.equal(cookie(updateStatistics(withData(BOTH, 'checkbox'))), '[2/3]');
  assert.equal(cookie(updateStatistics(withData(BOTH, 'todo'))), '[1/4]');
  assert.equal(cookie(updateStatistics('* H [/]\n- [X] x\n- [X] y\n- [ ] z\n')), '[2/3]');
  assert.equal(cookie(updateStatistics(BOTH.replace('[/]', '[%]'))), '[25%]');
  // C-c C-c on the cookie: the checkboxes when there are some, else the TODO children
  const cc = (t) => updateCookieAt(t, 0, 4).text;
  assert.equal(cookie(cc(BOTH)), '[2/3]');
  assert.equal(cookie(cc(withData(BOTH, 'todo'))), '[1/4]');
  assert.equal(cookie(cc(withData(BOTH, 'checkbox'))), '[2/3]');
  assert.equal(cc('* H [/]\n** TODO a\n** DONE b\n'), '* H [1/2]\n** TODO a\n** DONE b\n');
});

test('COOKIE_DATA recursive counts every heading below, and is inherited', () => {
  use();
  const rec = '* H [/]\n:PROPERTIES:\n:COOKIE_DATA: recursive\n:END:\n** TODO a\n*** TODO a1\n** TODO b\n';
  assert.equal(set(rec, 'a1', 'DONE'), '* H [1/3]\n:PROPERTIES:\n:COOKIE_DATA: recursive\n:END:\n** TODO a\n*** DONE a1\n** TODO b\n');
  const inh = '* P\n:PROPERTIES:\n:COOKIE_DATA: todo recursive\n:END:\n** H [/]\n*** TODO a\n**** DONE a1\n';
  assert.equal(updateStatistics(inh), inh.replace('[/]', '[1/2]'));
  const kids = '* H [/]\n- [X] x\n- [ ] y\n** TODO a\n*** DONE a1\n** DONE b\n';
  assert.equal(cookie(updateStatistics(withData(kids, 'recursive'))), '[2/3]');
  assert.equal(cookie(updateStatistics(withData(kids, 'todo'))), '[1/2]');
  use(false);
  assert.equal(cookie(updateStatistics(withData(kids, 'todo'))), '[2/3]');
});

test('every cookie counted again (org-update-statistics-cookies with an argument)', () => {
  use();
  assert.equal(updateStatistics('* H [/]\n'), '* H [0/0]\n');
  assert.equal(updateStatistics('* H [%]\n'), '* H [0%]\n');
  assert.equal(updateStatistics('* H [/]\n** a\n** b\n'), '* H [0/0]\n** a\n** b\n');
  assert.equal(updateStatistics('* H [/]\n** TODO a\n** plain\n** DONE c\n'), '* H [1/2]\n** TODO a\n** plain\n** DONE c\n');
  assert.equal(updateStatistics('* H [3/9]\n** TODO a\n** DONE b\n'), '* H [1/2]\n** TODO a\n** DONE b\n');
  assert.equal(updateStatistics('* H [/] [%]\n** TODO a\n** DONE b\n'), '* H [1/2] [50%]\n** TODO a\n** DONE b\n');
  assert.equal(updateStatistics('* H [/]\n** DONE a :ARCHIVE:\n** TODO b\n'), '* H [1/2]\n** DONE a :ARCHIVE:\n** TODO b\n');
  assert.equal(updateStatistics('* H [/]\n** COMMENT TODO a\n** TODO b\n** DONE c\n'), '* H [1/2]\n** COMMENT TODO a\n** TODO b\n** DONE c\n');
  assert.equal(updateStatistics('#+TODO: TODO WAIT | DONE CANCELED\n* H [/]\n** TODO a\n** CANCELED b\n** WAIT c\n** DONE d\n'), '#+TODO: TODO WAIT | DONE CANCELED\n* H [2/4]\n** TODO a\n** CANCELED b\n** WAIT c\n** DONE d\n');
  use(true, 'all-headlines');
  assert.equal(updateStatistics('* H [/]\n** TODO a\n** plain\n** DONE c\n'), '* H [1/3]\n** TODO a\n** plain\n** DONE c\n');
  assert.equal(updateStatistics('* H [%]\n** DONE a\n** b\n'), '* H [50%]\n** DONE a\n** b\n');
  use();
  const tagged = updateStatistics('* TODO H [/] title :tag:\n** TODO a\n** DONE b\n');
  assert.match(tagged, /^\* TODO H \[1\/2\] title +:tag:\n/);
  assert.equal(tagged.split('\n')[0].length, 77);
});

test('percent cookies round down', () => {
  use();
  const pct = (done, total) => cookie(updateStatistics(`* H [%]\n${Array.from({ length: total }, (_, i) => `** ${i < done ? 'DONE' : 'TODO'} k${i}\n`).join('')}`));
  assert.deepEqual([pct(2, 3), pct(1, 6), pct(5, 6), pct(1, 7), pct(6, 7), pct(1, 8)], ['[66%]', '[16%]', '[83%]', '[14%]', '[85%]', '[12%]']);
});

test('a TODO heading inserted under a cookie heading is counted (conformance 0.1.204)', async () => {
  const { insertHeadingAfter, updateAncestors } = await import('../core/outline-edit.js');
  use();
  const t = '* H [/]\n** DONE a\n';
  const r = insertHeadingAfter(t, 1, 'TODO x');
  assert.equal(updateAncestors(r.text, r.line), '* H [1/2]\n** DONE a\n** TODO x');
  const deep = insertHeadingAfter('* H [/]\n** DONE a\n*** DONE a1\n', 2, 'TODO x');
  assert.equal(updateAncestors(deep.text, deep.line), '* H [/]\n** DONE a\n*** DONE a1\n*** TODO x');
});

test('tags go back to the tags column after a cookie changed (conformance 0.1.205)', () => {
  use();
  const tg = '* H [/] :work:\n** TODO a\n** TODO b\n';
  const row = (t) => t.split('\n')[0];
  assert.equal(row(set(tg, '** TODO a', 'DONE')), `* H [1/2]${' '.repeat(77 - 9 - 6)}:work:`);
  assert.equal(row(set('* H [/] title :work:\n** TODO a\n', '** TODO a', 'DONE')), `* H [1/1] title${' '.repeat(77 - 15 - 6)}:work:`);
  todoStatisticsFrom(() => ({ hierarchical: true, provide: 't', column: 0 }));
  assert.equal(row(set(tg, '** TODO a', 'DONE')), '* H [1/2] :work:');
  todoStatisticsFrom(() => ({ hierarchical: true, provide: 't', column: 60 }));
  assert.equal(row(set(tg, '** TODO a', 'DONE')), `* H [1/2]${' '.repeat(60 - 9)}:work:`);
  use();
  const boxes = toggleCheckbox('* H [/] :work:\n- [ ] x\n- [ ] y\n', 1).text;
  assert.equal(row(boxes), `* H [1/2]${' '.repeat(77 - 9 - 6)}:work:`);
  assert.equal(row(updateCookieAt('* H [/] :work:\n** TODO a\n** DONE b\n', 0, 4).text), `* H [1/2]${' '.repeat(77 - 9 - 6)}:work:`);
});

test('COOKIE_DATA todo also keeps the checkbox cookies of the lists below a heading, and reset ignores it (conformance 0.1.205)', async () => {
  use();
  const { updateCheckboxCounts, resetCheckboxes } = await import('../core/outline-edit.js');
  const items = '* H\n:PROPERTIES:\n:COOKIE_DATA: todo\n:END:\n- item [/]\n  - [X] x\n  - [ ] y\n';
  assert.equal(updateCheckboxCounts(items), items);
  assert.equal(toggleCheckbox(items.replace('[X] x', '[ ] x'), 5).text, items.replace('[X] x', '[X] x').replace('- item [/]\n  - [X] x', '- item [/]\n  - [X] x'));
  const heading = '* H [/]\n:PROPERTIES:\n:COOKIE_DATA: todo\n:END:\n- [X] x\n- [ ] y\n** TODO a\n** DONE b\n';
  assert.equal(updateCheckboxCounts(heading), heading);
  assert.equal(resetCheckboxes(heading, 0), heading.replace('[/]', '[0/2]').replace('[X] x', '[ ] x'));
});

test('C-c C-c on a heading cookie from the body counts the checkboxes (conformance 0.1.205)', () => {
  use();
  const t = '* H [/]\nbody\n** TODO a\n** DONE b\n';
  assert.equal(updateCookieAt(t, 0, 4, { checkbox: true }).text, '* H [0/0]\nbody\n** TODO a\n** DONE b\n');
  assert.equal(updateCookieAt(t, 0, 4).text, '* H [1/2]\nbody\n** TODO a\n** DONE b\n');
});

test('inserting a TODO heading realigns the tags of the cookie heading above (conformance 0.1.205)', async () => {
  use();
  const { insertHeadingAfter, updateAncestors } = await import('../core/outline-edit.js');
  const r = insertHeadingAfter('* H [1/1] :work:\n** DONE a\n', 1, 'TODO b');
  assert.equal(updateAncestors(r.text, r.line).split('\n')[0], `* H [1/2]${' '.repeat(77 - 9 - 6)}:work:`);
});

test('list item cookies under COOKIE_DATA: an inherited todo stops a recount but not a toggle; a reset leaves them (conformance 0.1.206)', async () => {
  use();
  const { updateCheckboxCounts, resetCheckboxes } = await import('../core/outline-edit.js');
  const child = '* P\n:PROPERTIES:\n:COOKIE_DATA: todo\n:END:\n** C\n- item [/]\n  - [X] x\n  - [ ] y\n';
  assert.equal(updateCheckboxCounts(child), child);
  assert.equal(toggleCheckbox(child, 7).text, child.replace('[/]', '[2/2]').replace('[ ] y', '[X] y'));
  const own = '* H\n:PROPERTIES:\n:COOKIE_DATA: todo\n:END:\n- item [/]\n  - [X] x\n  - [ ] y\n';
  assert.equal(toggleCheckbox(own, 6).text, own.replace('[ ] y', '[X] y'));
  assert.equal(resetCheckboxes(own, 0), own.replace('[X] x', '[ ] x'));
  const rec = own.replace('todo', 'todo recursive');
  assert.equal(updateCheckboxCounts(rec), rec);
});

test('COOKIE_DATA todo on a parent heading: own and inherited rules (conformance 0.1.207)', async () => {
  use();
  const { updateCheckboxCounts, resetCheckboxes } = await import('../core/outline-edit.js');
  const PH = '* P [/]\n:PROPERTIES:\n:COOKIE_DATA: todo\n:END:\n** C [/]\n- [X] x\n- [ ] y\n** TODO t\n';
  assert.equal(updateCheckboxCounts(PH), PH);
  assert.equal(toggleCheckbox(PH, 6).text, PH.replace('** C [/]', '** C [2/2]').replace('[ ] y', '[X] y'));
  assert.equal(updateCookieAt(PH, 4, 7).text, PH.replace('** C [/]', '** C [1/2]').replace('* P [/]', '* P [0/0]'));
  assert.equal(resetCheckboxes(PH, 4), PH.replace('** C [/]', '** C [0/2]').replace('[X] x', '[ ] x'));
  assert.equal(resetCheckboxes(PH, 0), PH.replace('* P [/]', '* P [0/0]').replace('** C [/]', '** C [0/2]').replace('[X] x', '[ ] x'));
  const PI = '* P\n:PROPERTIES:\n:COOKIE_DATA: todo\n:END:\n** C\n- item [/]\n  - [X] x\n  - [ ] y\n';
  assert.equal(updateCheckboxCounts(PI), PI);
  assert.equal(updateCookieAt(PI, 5, 8).text, PI.replace('[/]', '[1/2]'));
  assert.equal(resetCheckboxes(PI, 0), PI.replace('[/]', '[0/2]').replace('[X] x', '[ ] x'));
});

test('tags after a cookie change at other tags columns (conformance 0.1.207)', () => {
  use();
  const at = (column, s) => { todoStatisticsFrom(() => ({ hierarchical: true, provide: 't', column })); return set(s, '** TODO a', 'DONE').split('\n')[0]; };
  const s = '* H [/] :work:\n** TODO a\n';
  assert.equal(at(-40, s), `* H [1/1]${' '.repeat(40 - 9 - 6)}:work:`);
  assert.equal(at(20, s), `* H [1/1]${' '.repeat(20 - 9)}:work:`);
  assert.equal(at(100, s), `* H [1/1]${' '.repeat(100 - 9)}:work:`);
  assert.equal(at(-77, '* H [/] :a:b:\n** TODO a\n'), `* H [1/1]${' '.repeat(77 - 9 - 5)}:a:b:`);
  assert.equal(at(-77, '* ' + 'long title '.repeat(7) + '[/] :work:\n** TODO a\n'), '* ' + 'long title '.repeat(7) + '[1/1] :work:');
  use();
});

test('a cookie update looks up one level only from the heading line, and an item cookie updates its heading (conformance 0.1.208)', () => {
  use();
  const G3 = '* G [/]\n** P [/]\n- [X] p1\n- [ ] p2\n*** C [/]\n- [X] c1\n- [ ] c2\n*** TODO t\n';
  assert.equal(updateCookieAt(G3, 4, 8).text, G3.replace('** P [/]', '** P [1/2]').replace('*** C [/]', '*** C [1/2]'));
  assert.equal(updateCookieAt(G3, 4, 8, { checkbox: true }).text, G3.replace('*** C [/]', '*** C [1/2]'));
  assert.equal(updateCookieAt(G3, 1, 6).text, G3.replace('* G [/]', '* G [0/0]').replace('** P [/]', '** P [1/2]'));
  const TD = '* G [/]\n** P [/]\n*** C [/]\n**** TODO a\n**** DONE b\n';
  assert.equal(updateCookieAt(TD, 2, 8).text, TD.replace('*** C [/]', '*** C [1/2]'));
  assert.equal(updateCookieAt(TD, 1, 6).text, TD.replace('** P [/]', '** P [0/0]'));
  const IT = '* H [/]\n- item [/]\n  - [X] a\n  - [ ] b\n- [X] z\n';
  assert.equal(updateCookieAt(IT, 1, 9).text, IT.replace('* H [/]', '* H [1/1]').replace('item [/]', 'item [1/2]'));
  const IC = '* P [/]\n** C [/]\n- item [/]\n  - [X] a\n  - [ ] b\n';
  assert.equal(updateCookieAt(IC, 2, 9).text, IC.replace('C [/]', 'C [0/0]').replace('item [/]', 'item [1/2]'));
});

test('a cookie update in a box-counted entry counts every cookie of the entry (conformance 0.1.209)', () => {
  use();
  const D = (cd) => `* H [/]\n:PROPERTIES:\n:COOKIE_DATA: ${cd}\n:END:\n- item [/]\n  - [X] a\n  - [ ] b\n- [X] z\n** TODO t\n** DONE u\n`;
  assert.equal(updateCookieAt(D('checkbox'), 4, 9).text, D('checkbox').replace('* H [/]', '* H [1/1]').replace('item [/]', 'item [1/2]'));
  assert.equal(updateCookieAt(D('recursive'), 4, 9).text, D('recursive').replace('* H [/]', '* H [2/3]').replace('item [/]', 'item [1/2]'));
  assert.equal(updateCookieAt(D('todo'), 4, 9).text, D('todo'));
  assert.equal(updateCookieAt(D('todo recursive'), 4, 9).text, D('todo recursive'));
  assert.equal(updateCookieAt(D('checkbox'), 0, 4).text, D('checkbox').replace('* H [/]', '* H [1/1]').replace('item [/]', 'item [1/2]'));
  assert.equal(updateCookieAt(D('todo'), 0, 4).text, D('todo').replace('* H [/]', '* H [1/2]'));
  const S = '* H [/]\n- item1 [/]\n  - [X] a\n- item2 [/]\n  - [ ] b\n- [X] z\n';
  assert.equal(updateCookieAt(S, 1, 10).text, S.replace('* H [/]', '* H [1/1]').replace('item1 [/]', 'item1 [1/1]').replace('item2 [/]', 'item2 [0/1]'));
  const N = '* H [/]\n- item [/]\n  - sub [/]\n    - [X] s\n  - [X] a\n- [ ] z\n';
  assert.equal(updateCookieAt(N, 2, 9).text, N.replace('* H [/]', '* H [0/1]').replace('item [/]', 'item [1/1]').replace('sub [/]', 'sub [1/1]'));
  const T = '* TODO H [/] :work:\n- item [/]\n  - [X] a\n  - [ ] b\n- [ ] z\n';
  assert.equal(updateCookieAt(T, 1, 9).text.split('\n')[0], `* TODO H [0/1]${' '.repeat(77 - 14 - 6)}:work:`);
});
