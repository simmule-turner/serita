// Speed keys (org-use-speed-commands): plain letters that act as commands at the start of a heading or a source block.
// Written from the Org manual and results recorded from Emacs 30.1 (conformance 0.1.244 sk-*); no Emacs or Org source was read.

import { readForms, isSym } from './lisp-read.js';

/** The keys at the first star of a heading: [key, the Emacs command, what it does]. The groups are those the ? list shows. */
export const HEADING_KEYS = Object.freeze({
  'Moving between headings': [['n', 'org-next-visible-heading', 'Next heading'], ['p', 'org-previous-visible-heading', 'Previous heading'], ['f', 'org-forward-heading-same-level', 'Next heading of the same level'],
    ['b', 'org-backward-heading-same-level', 'Previous heading of the same level'], ['u', 'outline-up-heading', 'Heading above'], ['F', 'org-next-block', 'Next block'], ['B', 'org-previous-block', 'Previous block'],
    ['j', 'org-goto', 'Go to a heading'], ['g', 'org-refile-goto', 'Go to a refile target']],
  Showing: [['c', 'org-cycle', 'Fold or unfold'], ['C', 'org-shifttab', 'Fold or unfold everything'], [' ', 'org-display-outline-path', 'Show the headings above'], ['s', 'org-toggle-narrow-to-subtree', 'Narrow to the subtree, or widen'], ['=', 'org-columns', 'Column view']],
  'Changing the outline': [['U', 'org-metaup', 'Move the subtree up'], ['D', 'org-metadown', 'Move the subtree down'], ['r', 'org-metaright', 'Demote the heading'], ['l', 'org-metaleft', 'Promote the heading'],
    ['R', 'org-shiftmetaright', 'Demote the subtree'], ['L', 'org-shiftmetaleft', 'Promote the subtree'], ['i', 'org-insert-heading-respect-content', 'New heading after the subtree'], ['^', 'org-sort', 'Sort the children'],
    ['w', 'org-refile', 'Refile'], ['a', 'org-archive-subtree-default-with-confirmation', 'Archive, after asking'], ['@', 'org-mark-subtree', 'Mark the subtree'], ['#', 'org-toggle-comment', 'Comment or uncomment'], ['k', 'org-cut-subtree', 'Cut the subtree']],
  Clocks: [['I', 'org-clock-in', 'Clock in'], ['O', 'org-clock-out', 'Clock out']],
  'Changing the entry': [['t', 'org-todo', 'Change the TODO state'], [',', 'org-priority', 'Set the priority'], ['0', 'priority-0', 'Remove the priority'], ['1', 'priority-1', 'Priority A'], ['2', 'priority-2', 'Priority B'], ['3', 'priority-3', 'Priority C'],
    [':', 'org-set-tags-command', 'Set the tags'], ['e', 'org-set-effort', 'Set the effort'], ['E', 'org-inc-effort', 'Next allowed effort'], ['W', 'appt-warntime', 'Set the appointment warning time']],
  'Agenda and the rest': [['v', 'org-agenda', 'Agenda'], ['/', 'org-sparse-tree', 'Sparse tree'], ['o', 'org-open-at-point', 'Open a link of the entry'], ['?', 'org-speed-command-help', 'This list'],
    ['<', 'org-agenda-set-restriction-lock', 'Limit the agenda to the subtree'], ['>', 'org-agenda-remove-restriction-lock', 'Lift the limit']],
});

/** The keys at the start of a #+begin_src line. */
export const BLOCK_KEYS = Object.freeze([['n', 'org-babel-next-src-block', 'Next source block'], ['p', 'org-babel-previous-src-block', 'Previous source block'], ['e', 'org-babel-execute-maybe', 'Run the block'], ['s', 'org-babel-execute-subtree', 'Run the blocks of the subtree'],
  ['b', 'org-babel-execute-buffer', 'Run every block'], ['t', 'org-babel-tangle', 'Tangle'], ['v', 'org-babel-expand-src-block', 'Show the expanded code'], ['k', 'org-babel-remove-result-one-or-many', 'Remove the result'], ['d', 'org-babel-demarcate-block', 'Split the block'],
  ['u', 'org-babel-goto-src-block-head', 'Start of the block'], ['f', 'org-babel-tangle-file', 'Tangle a file by name'], ['c', 'org-babel-check-src-block', 'Check the header arguments of the block'], ['o', 'org-babel-open-src-block-result', 'Open the result of the block'], ['i', 'org-babel-lob-ingest', null], ['I', 'org-babel-view-src-block-info', 'Show how the block runs'],
  ['a', 'org-babel-sha1-hash', 'Show the hash of the block'], ['j', 'org-babel-insert-header-arg', 'Add a header argument'], ['g', 'org-babel-goto-named-src-block', 'Go to a source block by name'], ['r', 'org-babel-goto-named-result', 'Go to a result by name'], ['l', 'org-babel-load-in-session', null], ['z', 'org-babel-switch-to-session', null], ['x', 'org-babel-do-key-sequence-in-edit-buffer', null], ['h', 'org-babel-describe-bindings', 'This list']]);

/** The user's own keys, from org-speed-commands as Lisp text: (("Group") ("z" . org-priority-up) ...). A pair whose value is not a command's name is an error. */
export function userKeys(text) {
  if (!text || text === 'nil') return [];
  const list = readForms(text)[0];
  if (!Array.isArray(list)) throw new Error('org-speed-commands is a list of pairs');
  const out = [];
  for (const p of list) {
    if (!Array.isArray(p) || typeof p[0] !== 'string') throw new Error('org-speed-commands is a list of pairs such as ("z" . org-priority-up)');
    if (p.tail === undefined && p.length === 1) continue; // a group's title
    const cmd = p.tail ?? p[1];
    if (!isSym(cmd)) throw new Error(`org-speed-commands: ${JSON.stringify(p[0])} takes the name of a command`);
    out.push([p[0], cmd.sym, null]);
  }
  return out;
}

/** The Emacs command a typed character runs on a line whose start the cursor is at, or null when it is just text. */
export function speedCommand(char, line, user = []) {
  if (/^\*+ /.test(line)) return (user.find(([k]) => k === char) ?? Object.values(HEADING_KEYS).flat().find(([k]) => k === char))?.[1] ?? null;
  if (/^[ \t]*#\+begin_src(?:[ \t]|$)/i.test(line)) return BLOCK_KEYS.find(([k]) => k === char)?.[1] ?? null;
  return null;
}
