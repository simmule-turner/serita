// org-enforce-todo-dependencies and org-enforce-todo-checkbox-dependencies against Emacs 30.1 / Org 9.7.11 (conformance 0.1.195 to 0.1.201, the Agenda's t).
import test from 'node:test';
import assert from 'node:assert/strict';
import { blockedBy } from '../core/dependencies.js';

const KW = '#+TODO: TODO STARTED | DONE\n';
const T = { todo: true };
const C = { checkbox: true };
const by = (body, line, rules) => blockedBy(KW + body, line, rules);

test('with both settings off nothing blocks', () => {
  assert.equal(by('* TODO Parent\n** TODO Child\n- [ ] one\n', 1, {}), null);
});
test('an open keyword below blocks, at any depth; done and keyword-less children do not', () => {
  assert.equal(by('* TODO Parent\n** TODO Child\n', 1, T), '"TODO Child"');
  assert.equal(by('* TODO Parent\n** STARTED Child\n', 1, T), '"STARTED Child"');
  assert.equal(by('* TODO Parent\n** DONE Child\n*** TODO Grand\n', 1, T), '"TODO Grand"');
  assert.equal(by('* TODO Parent\n** DONE A\n** TODO B\n', 1, T), '"TODO B"');
  assert.equal(by('* TODO Parent\n** Child\n', 1, T), null);
  assert.equal(by('* TODO Parent\n** DONE Child\n', 1, T), null);
});
test(':NOBLOCKING: on the heading lets it through', () => {
  assert.equal(by('* TODO Parent\n:PROPERTIES:\n:NOBLOCKING: t\n:END:\n** TODO Child\n', 1, T), null);
});
test(':ORDERED: on the parent blocks a child behind an earlier open sibling', () => {
  const o = '* TODO Boss\n:PROPERTIES:\n:ORDERED: t\n:END:\n** TODO Zed\n** TODO Yak\n';
  assert.equal(by(o, 5, T), null);
  assert.equal(by(o, 6, T), '"** TODO Zed"');
  assert.equal(by(o.replace('** TODO Zed', '** DONE Zed'), 6, T), null);
  assert.equal(by(o.replace('** TODO Zed', '** Zed'), 6, T), null);
  assert.equal(by('* TODO Boss\n** TODO Zed\n** TODO Yak\n', 3, T), null);
  assert.equal(by('* TODO Boss\n:PROPERTIES:\n:ORDERED: t\n:END:\n** TODO Zed\n*** TODO Kid\n** TODO Yak\n', 5, T), '"TODO Kid"');
});
test('an unchecked box in the entry\'s own text blocks with the checkbox setting, with or without the other', () => {
  assert.equal(by('* TODO Parent\n- [ ] one\n- [X] two\n', 1, C), 'contained checkboxes');
  assert.equal(by('* TODO Parent\n- [X] one\n  - [ ] sub\n', 1, C), 'contained checkboxes');
  assert.equal(by('* TODO Parent\n- [-] one\n  - [X] a\n  - [ ] b\n', 1, C), 'contained checkboxes');
  assert.equal(by('* TODO Parent\n- [ ] one\n** DONE Child\n', 1, C), 'contained checkboxes');
  assert.equal(by('* TODO Parent\n- [X] one\n- [X] two\n', 1, C), null);
  assert.equal(by('* TODO Parent\n** DONE Child\n- [ ] one\n', 1, C), null);
  assert.equal(by('* TODO Parent\n- [ ] one\n', 1, T), null);
});
test('an open child is named before the checkboxes', () => {
  assert.equal(by('* TODO Parent\n- [ ] one\n** TODO Child\n', 1, { todo: true, checkbox: true }), '"TODO Child"');
});

test('ORDERED names the first open earlier sibling, or an open heading below an earlier done one, with its stars (0.1.199)', () => {
  const o = (kids) => `* TODO Boss\n:PROPERTIES:\n:ORDERED: t\n:END:\n${kids}`;
  assert.equal(by(o('** TODO Zed\n** TODO Yak\n** TODO Xan\n** TODO Wen\n'), 8, T), '"** TODO Zed"');
  assert.equal(by(o('** DONE Zed\n** TODO Yak\n** TODO Xan\n** TODO Wen\n'), 8, T), '"** TODO Yak"');
  assert.equal(by(o('** TODO Zed\n** DONE Yak\n** TODO Xan\n** TODO Wen\n'), 8, T), '"** TODO Zed"');
  assert.equal(by(o('** STARTED Zed\n** TODO Yak\n** TODO Xan\n'), 7, T), '"** STARTED Zed"');
  assert.equal(by(o('** DONE Zed\n*** TODO Kid\n** TODO Yak\n'), 7, T), '"*** TODO Kid"');
  assert.equal(by(o('** TODO Zed\n** TODO Yak\n*** TODO Kid\n'), 6, T), '"TODO Kid"');
});

test('ORDERED across several earlier siblings with open subtasks, and under a waiting ancestor (0.1.201)', () => {
  const o = (kids) => `* TODO Boss\n:PROPERTIES:\n:ORDERED: t\n:END:\n${kids}`;
  assert.equal(by(o('** DONE Zed\n*** TODO Kid\n** DONE Yak\n*** TODO Elf\n** TODO Xan\n'), 9, T), '"*** TODO Kid"');
  assert.equal(by(o('** TODO Zed\n*** TODO Kid\n** TODO Yak\n'), 7, T), '"** TODO Zed"');
  assert.equal(by(o('** TODO Zed\n** DONE Yak\n*** TODO Kid\n** TODO Xan\n'), 8, T), '"** TODO Zed"');
  assert.equal(by(o('** DONE Zed\n*** DONE Kid\n**** TODO Elf\n** TODO Yak\n'), 8, T), '"**** TODO Elf"');
  assert.equal(by(o('** DONE Zed\n*** STARTED Kid\n** TODO Yak\n'), 7, T), '"*** STARTED Kid"');
  assert.equal(by(o('** TODO Zed\n** TODO Yak\n*** TODO Elf\n*** TODO Fox\n'), 8, T), '"TODO Zed"');
});
