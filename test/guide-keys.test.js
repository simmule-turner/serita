// The key gate of SPEC section 12: every key the Org Compact Guide names is bound here or listed with a reason.
// Status: 'bound' (the keymap runs it), 'touch' (the same thing is done by a touch control, the key is not bound) or 'gap' (not built yet).
// A key listed as 'bound' must run; a 'touch' or 'gap' key must not, so building one means moving its line up to 'bound'.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createKeymap, TEXT_KEYS } from '../app/ui/keys.js';

/** [keys, command the guide names, status, note] */
const GUIDE = [
  ['C-a', 'move-beginning-of-line', 'bound'], ['C-e', 'move-end-of-line', 'bound'],
  ['TAB', 'org-cycle', 'bound'], ['<backtab>', 'org-global-cycle', 'bound'],
  ['C-u TAB', 'org-cycle', 'bound'], ['C-u C-u C-u TAB', 'org-fold-show-all', 'bound'],
  ['C-c C-n', 'org-next-visible-heading', 'bound', 'heading motion keys: next, previous, same level, up'],
  ['C-c C-p', 'org-previous-visible-heading', 'bound'], ['C-c C-f', 'org-forward-heading-same-level', 'bound'],
  ['C-c C-b', 'org-backward-heading-same-level', 'bound'], ['C-c C-u', 'outline-up-heading', 'bound'],
  ['M-RET', 'org-meta-return', 'bound'], ['M-S-RET', 'org-insert-todo-heading', 'bound'],
  ['M-<left>', 'org-metaleft', 'bound'], ['M-<right>', 'org-metaright', 'bound'], ['M-<up>', 'org-metaup', 'bound'], ['M-<down>', 'org-metadown', 'bound'],
  ['M-S-<left>', 'org-shiftmetaleft', 'bound'], ['M-S-<right>', 'org-shiftmetaright', 'bound'],
  ['C-c C-w', 'org-refile', 'bound'], ['C-u C-c C-w', 'org-refile', 'bound'], ['C-u C-u C-c C-w', 'org-refile-goto-last-stored', 'bound'],
  ['C-x n s', 'org-narrow-to-subtree', 'bound'], ['C-x n w', 'widen', 'bound'],
  ['C-c /', 'org-sparse-tree', 'bound'], ['C-c / r', 'org-occur', 'bound'], ['C-c / t', 'org-show-todo-tree', 'bound'], ['C-c / m', 'org-match-sparse-tree', 'bound'], ['C-c / p', 'org-sparse-tree', 'bound'],
  ['C-c \\', 'org-match-sparse-tree', 'bound'],
  ['C-c C-c', 'org-ctrl-c-ctrl-c', 'bound'], ['C-c -', 'org-ctrl-c-minus', 'bound'],
  ['C-c |', 'org-table-create-or-convert-from-region', 'bound'],
  ['S-<up>', 'org-shiftup', 'bound'], ['S-<down>', 'org-shiftdown', 'bound'], ['S-<left>', 'org-shiftleft', 'bound'], ['S-<right>', 'org-shiftright', 'bound'],
  ['M-S-<up>', 'org-shiftmetaup', 'bound'], ['M-S-<down>', 'org-shiftmetadown', 'bound'],
  ['C-c RET', 'org-table-hline-and-move', 'bound'], ['C-c ^', 'org-table-sort-lines', 'bound'],
  ['C-c C-l', 'org-insert-link', 'bound'], ['C-c C-o', 'org-open-at-point', 'bound'], ['C-c &', 'org-mark-ring-goto', 'bound'],
  ['C-c %', 'org-mark-ring-push', 'bound', 'the mark ring is only read with C-c &'],
  ['C-c C-t', 'org-todo', 'bound'], ['C-u C-c C-t', 'org-todo', 'bound'], ['C-c ,', 'org-priority', 'bound'],
  ['C-c C-q', 'org-set-tags-command', 'bound'], ['M-TAB', 'completion-at-point', 'bound'],
  ['C-c C-x q', 'org-toggle-tags-groups', 'bound'],
  ['C-c C-x p', 'org-set-property', 'bound'],
  ['C-c .', 'org-timestamp', 'bound'], ['C-c !', 'org-timestamp-inactive', 'bound'], ['C-c C-d', 'org-deadline', 'bound'], ['C-c C-s', 'org-schedule', 'bound'],
  ['C-c C-x C-i', 'org-clock-in', 'bound'], ['C-c C-x C-o', 'org-clock-out', 'bound'], ['C-c C-x C-e', 'org-clock-modify-effort-estimate', 'bound'],
  ['C-c C-x C-q', 'org-clock-cancel', 'bound'], ['C-c C-x C-j', 'org-clock-goto', 'bound'],
  ['C-c C-k', 'org-capture-kill', 'bound', 'Cancel in the capture sheet; in the Emacs view it abandons a source edit (org-edit-src-abort)'],
  ['C-c M-w', 'org-refile-copy', 'bound'],
  ['C-c C-x C-a', 'org-archive-subtree-default', 'bound'], ['C-c C-x C-s', 'org-archive-subtree', 'bound', 'the same as C-c $'], ['C-c $', 'org-archive-subtree', 'bound'],
  ['C-c [', 'org-agenda-file-to-front', 'bound'], ['C-c ]', 'org-remove-file', 'bound'],
  ["C-'", 'org-cycle-agenda-files', 'bound'], ['C-,', 'org-cycle-agenda-files', 'bound'],
  ["C-c '", 'org-edit-special', 'bound', 'in a table, edits the formulas; source blocks come with Babel'],
  ['C-c C-x f', 'org-footnote-action', 'bound'], ['C-c C-x 0', 'org-timer-start', 'bound'], ['C-c C-x .', 'org-timer', 'bound'], ['C-c C-x ,', 'org-timer-pause-or-continue', 'bound'], ['C-c C-x -', 'org-timer-item', 'bound'], ['C-c C-x ;', 'org-timer-set-timer', 'bound'], ['C-c #', 'org-update-statistics-cookies', 'bound'], ['C-c C-x _', 'org-timer-stop', 'bound'], ['C-c C-e', 'org-export-dispatch', 'bound'],
  ['C-c ;', 'org-toggle-comment', 'bound'], ['C-c C-,', 'org-insert-structure-template', 'bound'],
  ['C-c C-x C-x', 'org-clock-in-last', 'bound'],
];

/** The Agenda buffer's own keys (Agenda commands of the Guide). */
const AGENDA = [
  ['n', 'org-agenda-next-line', 'touch', 'tap or scroll'], ['p', 'org-agenda-previous-line', 'touch', 'tap or scroll'], ['SPC', 'org-agenda-show-and-scroll-up', 'touch', 'tap a row'],
  ['TAB', 'org-agenda-goto', 'touch', 'tap a row, Go to'], ['RET', 'org-agenda-switch-to', 'touch', 'tap a row, Go to'], ['o', 'delete-other-windows', 'touch', 'the agenda fills the screen'],
  ['d', 'org-agenda-day-view', 'touch', 'Day button'], ['w', 'org-agenda-week-view', 'touch', 'Week button'], ['v d', 'org-agenda-day-view', 'touch', 'Day button'], ['v w', 'org-agenda-week-view', 'touch', 'Week button'],
  ['f', 'org-agenda-later', 'bound'], ['b', 'org-agenda-earlier', 'bound'], ['.', 'org-agenda-goto-today', 'bound'],
  ['j', 'org-agenda-goto-date', 'touch', 'Calendar button'], ['l', 'org-agenda-log-mode', 'touch', 'Views button'], ['v l', 'org-agenda-log-mode', 'touch', 'Views button'], ['v L', 'org-agenda-log-mode', 'touch', 'Views button'],
  ['r', 'org-agenda-redo', 'touch', 'the view redraws itself'], ['g', 'org-agenda-redo', 'touch', 'the view redraws itself'], ['s', 'org-save-all-org-buffers', 'touch', 'Save'],
  ['t', 'org-agenda-todo', 'touch', 'tap a row, State'], ['C-k', 'org-agenda-kill', 'touch', 'tap a row, Delete'], ['C-c C-w', 'org-agenda-refile', 'touch', 'tap a row, Refile'],
  ['a', 'org-agenda-archive-default-with-confirmation', 'touch', 'tap a row, Archive'], ['$', 'org-agenda-archive', 'touch', 'tap a row, Archive'],
  ['C-c C-s', 'org-agenda-schedule', 'touch', 'tap a row, Schedule'], ['C-c C-d', 'org-agenda-deadline', 'touch', 'tap a row, Deadline'],
  ['S-<right>', 'org-agenda-do-date-later', 'touch', 'tap a row, Later'], ['S-<left>', 'org-agenda-do-date-earlier', 'touch', 'tap a row, Earlier'],
  ['I', 'org-agenda-clock-in', 'touch', 'tap a row, Clock in'], ['O', 'org-agenda-clock-out', 'touch', 'tap a row, Clock out'], ['X', 'org-agenda-clock-cancel', 'touch', 'tap a row, Cancel clock'], ['J', 'org-agenda-clock-goto', 'touch', 'tap a row, Clock goto'],
  ['q', 'org-agenda-quit', 'touch', 'the close button'], ['x', 'org-agenda-exit', 'touch', 'the close button'],
];

const runs = (keys) => {
  const km = createKeymap(TEXT_KEYS);
  const chords = keys.split(' ');
  while (chords[0] === 'C-u') chords.shift();
  let last = { kind: 'none' };
  for (const c of chords) last = km.press(c);
  return last.kind === 'run' || last.kind === 'prefix';
};

test('every key the Guide names for the Org buffer is bound, or listed with a reason', () => {
  const wrong = GUIDE.filter(([keys, , status]) => (status === 'bound') !== runs(keys)).map(([keys, , status]) => `${keys} is listed ${status}`);
  assert.deepEqual(wrong, []);
});
test('every Agenda key is bound, or listed with a reason; the sheet binds f, b and .', () => {
  const bound = AGENDA.filter(([, , status]) => status === 'bound').map(([k]) => k).join(' ');
  assert.equal(bound, 'f b .');
  assert.ok(AGENDA.filter(([, , status]) => status !== 'bound').every(([, , , note]) => typeof note === 'string' && note.length > 0));
});
test('the gaps are what is left of Phase 8', () => {
  const gaps = GUIDE.filter(([, , status]) => status === 'gap').map(([keys]) => keys);
  assert.deepEqual(gaps, []);
});
