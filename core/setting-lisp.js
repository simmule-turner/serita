// A setting as the Lisp an init file would hold, and back: Settings, Emacs shows and edits every row this way. Reading goes through the
// init file's own loader, so a form means here what it means there. Written from the Emacs Lisp manual's description of setq and from
// the variables' documented defaults; no Emacs source was read.

import { loadInit, printLisp, settingKey as keyOf } from './init.js';
import { LAYOUT_SYMBOLS } from './attach.js';
import { AGENDA_ROWS, rowId } from './agenda-rows.js';
import { EXPORT_ROWS } from './export-rows.js';
import { EDIT_ROWS } from './edit-rows.js';

const BOOL = [['t', 'On'], ['nil', 'Off']];
const LOG = [['nil', 'Off'], ["'time", 'Time'], ["'note", 'Note']];

/** variable: [kind, default as Lisp, chips: [Lisp, label][]]. A kind is how the setting holds the value. */
const VARS = {
  'org-agenda-files': ['files', 'nil'],
  'org-contacts-files': ['spaced', 'nil'],
  'org-agenda-text-search-extra-files': ['extras', 'nil'],
  'diary-file': ['text', '"~/.emacs.d/diary"'],
  'org-contacts-birthday-property': ['text', '"BIRTHDAY"'],
  'org-contacts-birthday-format': ['text', '"Birthday: %l (%Y)"'],
  'org-agenda-include-diary': ['word', 'nil', BOOL],
  'diary-show-holidays-flag': ['word', 't', BOOL],
  'org-agenda-use-time-grid': ['word', 't', BOOL],
  'calendar-date-style': ['word', "'american", [["'american", 'American'], ["'european", 'European'], ["'iso", 'ISO']]],
  'org-tags-column': ['int', '-77'],
  'org-startup-indented': ['word', 'nil', BOOL],
  'org-hide-emphasis-markers': ['word', 'nil', BOOL],
  'org-hide-leading-stars': ['word', 'nil', BOOL],
  'org-link-descriptive': ['word', 't', BOOL],
  'org-archive-location': ['text', '"%s_archive::"'],
  'org-archive-mark-done': ['word', 'nil', [['nil', 'Off'], ['t', 'On']]],
  'org-archive-reversed-order': ['word', 'nil', BOOL],
  'org-archive-subtree-add-inherited-tags': ['word', 'infile', [['nil', 'No'], ['t', 'Always'], ['infile', 'In same file']]],
  'org-blank-before-new-entry': ['heading', 'auto', [['t', 'Always'], ['auto', 'Only if above has one'], ['nil', 'Never']]],
  'org-insert-heading-respect-content': ['word', 'nil', [['t', 'Yes'], ['nil', 'No']]],
  'org-archive-save-context-info': ['symbols', "'(time file olpath category todo itags)"],
  'org-icalendar-use-scheduled': ['symbols', "'(todo-start)"],
  'org-icalendar-use-deadline': ['symbols', "'(event-if-not-todo todo-due)"],
  'org-icalendar-include-todo': ['word', 'nil', [['nil', 'None'], ['t', 'Open'], ["'all", 'All'], ["'unblocked", 'Unblocked']]],
  'org-icalendar-include-body': ['word', 't'],
  'org-icalendar-include-sexps': ['word', 't', BOOL],
  'org-icalendar-exclude-tags': ['spaced', 'nil'],
  'org-cycle-open-archived-trees': ['word', 'nil', BOOL],
  'org-startup-align-all-tables': ['word', 'nil', BOOL],
  'org-startup-truncated': ['word', 't', BOOL],
  'org-startup-with-inline-images': ['word', 'nil', BOOL],
  'org-image-actual-width': ['raw', 't'],
  'org-display-remote-inline-images': ['word', "'skip", [["'skip", 'Off'], ["'download", 'On']]],
  'org-use-tag-inheritance': ['inherit', 't'],
  'org-tags-exclude-from-inheritance': ['spaced', 'nil'],
  'org-attach-id-dir': ['text', '"data/"'],
  'org-attach-method': ['word', "'cp", [["'cp", 'Copy'], ["'mv", 'Move']]],
  'org-attach-preferred-new-method': ['word', "'id", [["'id", 'By ID'], ["'dir", 'By DIR'], ["'ask", 'Ask'], ['nil', 'None']]],
  'org-attach-auto-tag': ['text', '"ATTACH"'],
  'org-attach-dir-relative': ['word', 'nil', BOOL],
  'org-attach-use-inheritance': ['word', "'selective", [["'selective", 'Selective'], ['t', 'Always'], ['nil', 'Never']]],
  'org-attach-store-link-p': ['word', "'attached", [['nil', 'No'], ['t', 'Yes'], ["'file", 'File'], ["'attached", 'Attached']]],
  'org-attach-archive-delete': ['word', 'nil', [['nil', 'No'], ['t', 'Yes'], ["'query", 'Ask']]],
  'org-attach-expert': ['word', 'nil', BOOL],
  'org-confirm-babel-evaluate': ['word', 't', [['t', 'Ask'], ['nil', 'Run']]],
  'org-src-fontify-natively': ['word', 't', BOOL],
  'org-src-tab-acts-natively': ['word', 't', BOOL],
  'org-yank-folded-subtrees': ['word', 't', BOOL],
  'org-adapt-indentation': ['word', 'nil', [['nil', 'Off'], ['t', 'On'], ["'headline-data", 'Headline data']]],
  'org-cycle-emulate-tab': ['word', 't', [['t', 'Indent'], ['nil', 'Cycle'], ["'white", 'Indent blank lines'], ["'whitestart", 'Indent in blanks']]],
  'tab-always-indent': ['word', 't', [['t', 'Indent'], ['nil', 'TAB character'], ["'complete", 'Indent, then complete']]],
  'fill-column': ['int', '70'],
  'org-attach-id-to-path-function-list': ['layouts', "'(org-attach-id-uuid-folder-format org-attach-id-ts-folder-format org-attach-id-fallback-folder-format)"],
  'org-log-note-clock-out': ['word', 'nil', BOOL],
  'org-clock-in-switch-to-state': ['text', 'nil'],
  'org-clock-out-switch-to-state': ['text', 'nil'],
  'org-clock-clocked-in-display': ['word', "'mode-line", [["'mode-line", 'Mode line'], ["'frame-title", 'Frame title'], ["'both", 'Both'], ['nil', 'Nothing']]],
  'org-clock-string-limit': ['int', '0'],
  'org-clock-idle-time': ['int', 'nil'],
  'org-clock-auto-clock-resolution': ['word', "'when-no-clock-is-running", [['t', 'Always'], ["'when-no-clock-is-running", 'If none runs'], ['nil', 'Never']]],
  'org-clock-goto-may-find-recent-task': ['word', 't', BOOL],
  'org-clock-mode-line-total': ['word', "'auto", [["'auto", 'Auto'], ["'all", 'All'], ["'current", 'Current'], ["'repeat", 'Repeat'], ["'today", 'Today'], ['nil', 'Nothing']]],
  'org-clock-out-when-done': ['word', 't', BOOL],
  'org-enforce-todo-dependencies': ['word', 'nil', BOOL],
  'org-enforce-todo-checkbox-dependencies': ['word', 'nil', BOOL],
  'org-checkbox-hierarchical-statistics': ['word', 't', BOOL],
  'org-hierarchical-todo-statistics': ['word', 't', BOOL],
  'org-timer-default-timer': ['text', '"0"'],
  'appt-active': ['word', 'nil', BOOL],
  'appt-audible': ['word', 't', BOOL],
  'appt-message-warning-time': ['int', '12'],
  'appt-display-interval': ['int', '3'],
  'org-clock-sound': ['word', 'nil', [['t', 'Beep'], ['nil', 'Off']]],
  'org-provide-todo-statistics': ['word', 't', [['t', 'Tasks'], ["'all-headlines", 'All headings'], ['nil', 'Off']]],
  'epa-file-cache-passphrase-for-symmetric-encryption': ['word', 'nil', BOOL],
  'org-clock-out-remove-zero-time-clocks': ['word', 'nil', BOOL],
  'org-clock-into-drawer': ['drawer', 't'],
  'org-duration-format': ['format', "'((\"d\" . nil) (special . h:mm))"],
  'org-duration-units': ['raw', '\'(("min" . 1) ("h" . 60) ("d" . 1440) ("w" . 10080) ("m" . 43200) ("y" . 525960.0))'],
  'org-log-into-drawer': ['drawer', 'nil'],
  'org-use-fast-todo-selection': ['word', 'auto', [['auto', 'When keys exist'], ['nil', 'Never']]],
  'org-log-repeat': ['word', "'time", LOG],
  'org-log-done': ['word', 'nil', LOG],
  'org-log-reschedule': ['word', 'nil', LOG],
  'org-log-redeadline': ['word', 'nil', LOG],
  'org-log-refile': ['word', 'nil', LOG],
  'org-support-shift-select': ['word', 'nil', [['t', 'On'], ['nil', 'Off'], ["'always", 'Always']]],
  'org-link-abbrev-alist': ['raw', 'nil'],
  'org-modules': ['symbols', "'(ol-doi ol-w3m ol-bbdb ol-bibtex ol-docview ol-gnus ol-info ol-irc ol-mhe ol-rmail ol-eww)"],
  'org-priority-highest': ['raw', '?A'],
  'org-priority-lowest': ['raw', '?C'],
  'org-priority-default': ['raw', '?B'],
  'org-agenda-time-grid': ['raw', '\'((daily today require-timed) (800 1000 1200 1400 1600 1800 2000) "......" "----------------")'],
  'org-agenda-show-current-time-in-grid': ['word', 't', BOOL],
  'org-agenda-current-time-string': ['text', '"now - - - - - - - - - - - - - - - - - - - - - - - - -"'],
  'org-sort-agenda-notime-is-late': ['word', 't', BOOL],
  'org-sort-agenda-noeffort-is-high': ['word', 't', BOOL],
  'org-habit-graph-column': ['int', '40'],
  'org-habit-preceding-days': ['int', '21'],
  'org-habit-following-days': ['int', '7'],
  'org-habit-show-habits': ['word', 't', BOOL],
  'org-habit-show-habits-only-for-today': ['word', 't', BOOL],
  'org-habit-show-all-today': ['word', 'nil', BOOL],
  'org-habit-show-done-always-green': ['word', 'nil', BOOL],
  'org-habit-today-glyph': ['raw', '?!'],
  'org-habit-completed-glyph': ['raw', '?*'],
  'org-habit-scheduled-past-days': ['raw', 'nil'],
  'org-agenda-cmp-user-defined': ['raw', 'nil'],
  'org-agenda-tags-column': ['raw', "'auto"],
  'org-agenda-sorting-strategy': ['raw', "'((agenda habit-down time-up priority-down category-keep) (todo priority-down category-keep) (tags priority-down category-keep) (search category-keep))"],
  'org-link-search-must-match-exact-headline': ['word', "'query-to-create", [["'query-to-create", 'Ask to create'], ['t', 'Exact headline'], ['nil', 'Any text']]],
  'org-link-keep-stored-after-insertion': ['word', 'nil', BOOL],
  'serita-contact-photos': ['word', 't', BOOL],
  'serita-agenda-search-context': ['word', 'nil', BOOL],
  'org-id-link-to-org-use-id': ['word', 'nil', [['nil', 'Off'], ['t', 'Create if missing'], ["'use-existing", 'Existing only']]],
  'org-footnote-auto-label': ['word', 't', [['t', 'Numbers'], ["'confirm", 'Ask'], ['nil', 'Always ask'], ["'anonymous", 'Anonymous'], ["'random", 'Random']]],
  'org-footnote-section': ['text', '"Footnotes"'],
  'org-footnote-define-inline': ['word', 'nil', BOOL],
  'org-footnote-auto-adjust': ['word', 'nil', BOOL],
  'org-refile-allow-creating-parent-nodes': ['word', 'nil', [['nil', 'Not allowed'], ["'confirm", 'Ask'], ['t', 'Allowed']]],
  'holiday-local-holidays': ['forms', 'nil'],
  'org-html-head': ['text', '""'],
  'org-latex-packages-alist': ['forms', 'nil'],
  ...Object.fromEntries([...AGENDA_ROWS, ...EXPORT_ROWS].map(([, , name, dflt, chips]) => [name, [name === 'org-use-property-inheritance' ? 'inherit' : 'lisp', dflt, ...(chips ? [chips] : [])]])),
  ...Object.fromEntries(EDIT_ROWS.map(([, , name, dflt, chips, , kind]) => [name, [kind, dflt, ...(chips ? [chips] : [])]])),
};

/** The rows of Settings, Emacs, and the variables each sets; a row with no entry here has no Lisp form. */
const ROWS = {
  'agenda-files': ['org-agenda-files'], 'birthday-format': ['org-contacts-birthday-format'], 'contacts-files': ['org-contacts-files'], 'search-extra': ['org-agenda-text-search-extra-files'], 'diary-file': ['diary-file'], 'birthday-property': ['org-contacts-birthday-property'],
  'diary-on': ['org-agenda-include-diary'], 'holidays-agenda': ['diary-show-holidays-flag'], 'time-grid': ['org-agenda-use-time-grid'], 'date-style': ['calendar-date-style'],
  'adapt-indent': ['org-adapt-indentation'], 'cycle-emulate': ['org-cycle-emulate-tab'], 'tab-indent': ['tab-always-indent'], 'fill-column': ['fill-column'],
  'tags-column': ['org-tags-column'], indented: ['org-startup-indented'], stars: ['org-hide-leading-stars'], 'link-descriptive': ['org-link-descriptive'], markers: ['org-hide-emphasis-markers'], archive: ['org-archive-location'],
  'archive-done': ['org-archive-mark-done'], 'archive-reversed': ['org-archive-reversed-order'], 'archive-itags': ['org-archive-subtree-add-inherited-tags'], 'new-blank': ['org-blank-before-new-entry'], 'new-respect': ['org-insert-heading-respect-content'], 'archive-context': ['org-archive-save-context-info'],
  'ics-scheduled': ['org-icalendar-use-scheduled'], 'ics-deadline': ['org-icalendar-use-deadline'], 'ics-todo': ['org-icalendar-include-todo'],
  'ics-body': ['org-icalendar-include-body'], 'ics-sexps': ['org-icalendar-include-sexps'], 'ics-exclude': ['org-icalendar-exclude-tags'],
  'cycle-archived': ['org-cycle-open-archived-trees'], 'align-tables': ['org-startup-align-all-tables'], truncated: ['org-startup-truncated'], 'inline-images': ['org-startup-with-inline-images'], 'image-width': ['org-image-actual-width'],
  'remote-images': ['org-display-remote-inline-images'], 'tag-inherit': ['org-use-tag-inheritance'], 'tag-inherit-exclude': ['org-tags-exclude-from-inheritance'],
  'attach-folder': ['org-attach-id-dir'], 'attach-method': ['org-attach-method'], 'attach-new': ['org-attach-preferred-new-method'], 'attach-tag': ['org-attach-auto-tag'],
  'attach-relative': ['org-attach-dir-relative'], 'attach-inherit': ['org-attach-use-inheritance'], 'attach-link': ['org-attach-store-link-p'],
  'attach-archive': ['org-attach-archive-delete'], 'attach-expert': ['org-attach-expert'], 'attach-layouts': ['org-attach-id-to-path-function-list'],
  'babel-confirm': ['org-confirm-babel-evaluate'], 'babel-fontify': ['org-src-fontify-natively'], 'babel-tab': ['org-src-tab-acts-natively'], 'yank-folded': ['org-yank-folded-subtrees'],
  'log-clock-out': ['org-log-note-clock-out'], 'clock-in-state': ['org-clock-in-switch-to-state'], 'clock-out-state': ['org-clock-out-switch-to-state'],
  'todo-dependencies': ['org-enforce-todo-dependencies'], 'todo-checkbox-dependencies': ['org-enforce-todo-checkbox-dependencies'], 'checkbox-statistics': ['org-checkbox-hierarchical-statistics'], 'todo-statistics': ['org-hierarchical-todo-statistics'], 'timer-default': ['org-timer-default-timer'], 'alert-appt': ['appt-active'], 'alert-clock-sound': ['org-clock-sound'], 'alert-sound': ['appt-audible'], 'alert-warning': ['appt-message-warning-time'], 'todo-provide': ['org-provide-todo-statistics'],
  'clock-when-done': ['org-clock-out-when-done'], 'clock-idle': ['org-clock-idle-time'], 'clock-open': ['org-clock-auto-clock-resolution'], 'crypt-reuse': ['epa-file-cache-passphrase-for-symmetric-encryption'], 'clock-total': ['org-clock-mode-line-total'], 'clock-display': ['org-clock-clocked-in-display'], 'clock-string-limit': ['org-clock-string-limit'], 'clock-goto-recent': ['org-clock-goto-may-find-recent-task'], 'clock-zero': ['org-clock-out-remove-zero-time-clocks'], 'clock-drawer': ['org-clock-into-drawer'],
  'fast-todo': ['org-use-fast-todo-selection'], duration: ['org-duration-format'], 'duration-units': ['org-duration-units'], 'log-drawer': ['org-log-into-drawer'], 'log-repeat': ['org-log-repeat'],
  'log-done': ['org-log-done'], 'log-reschedule': ['org-log-reschedule'], 'log-redeadline': ['org-log-redeadline'], 'log-refile': ['org-log-refile'],
  'shift-select': ['org-support-shift-select'], 'link-abbrev': ['org-link-abbrev-alist'], 'agenda-sorting': ['org-agenda-sorting-strategy'], 'agenda-user-cmp': ['org-agenda-cmp-user-defined'], 'agenda-tags-column': ['org-agenda-tags-column'], 'habit-column': ['org-habit-graph-column'], 'habit-preceding': ['org-habit-preceding-days'], 'habit-following': ['org-habit-following-days'], 'habit-show': ['org-habit-show-habits'], 'habit-today-only': ['org-habit-show-habits-only-for-today'], 'habit-all-today': ['org-habit-show-all-today'], 'habit-green': ['org-habit-show-done-always-green'], 'habit-today-glyph': ['org-habit-today-glyph'], 'habit-done-glyph': ['org-habit-completed-glyph'], 'habit-past-days': ['org-habit-scheduled-past-days'], 'org-modules': ['org-modules'], 'modules': ['org-modules'], 'priority-highest': ['org-priority-highest'], 'priority-lowest': ['org-priority-lowest'], 'priority-default': ['org-priority-default'], 'time-grid-spec': ['org-agenda-time-grid'], 'grid-now': ['org-agenda-show-current-time-in-grid'], 'grid-now-text': ['org-agenda-current-time-string'], 'notime-late': ['org-sort-agenda-notime-is-late'], 'noeffort-high': ['org-sort-agenda-noeffort-is-high'], 'link-search': ['org-link-search-must-match-exact-headline'],
  'link-keep': ['org-link-keep-stored-after-insertion'], 'contact-photos': ['serita-contact-photos'], 'search-context': ['serita-agenda-search-context'], 'link-id': ['org-id-link-to-org-use-id'], 'fn-label': ['org-footnote-auto-label'],
  'fn-section': ['org-footnote-section'], 'fn-inline': ['org-footnote-define-inline'], 'fn-adjust': ['org-footnote-auto-adjust'],
  'refile-new': ['org-refile-allow-creating-parent-nodes'], 'holidays-local': ['holiday-local-holidays'], 'html-head': ['org-html-head'], 'latex-packages': ['org-latex-packages-alist'],
  ...Object.fromEntries([...AGENDA_ROWS, ...EXPORT_ROWS, ...EDIT_ROWS].map(([, , name]) => [rowId(name), [name]])),
  // Rows whose setting holds several setq forms as text
  refile: ['org-refile-targets', 'org-refile-use-outline-path', 'org-reverse-note-order', 'org-refile-use-cache', 'org-refile-keep'],
  'agenda-prefix': ['org-agenda-prefix-format', 'org-agenda-category-icon-alist'],
  'agenda-commands': ['org-agenda-custom-commands'],
  'capture-templates': ['org-capture-templates'],
  holidays: ['holiday-general-holidays', 'holiday-christian-holidays', 'holiday-hebrew-holidays', 'holiday-islamic-holidays', 'holiday-bahai-holidays', 'holiday-oriental-holidays', 'holiday-solar-holidays', 'calendar-christian-all-holidays-flag', 'calendar-hebrew-all-holidays-flag', 'calendar-islamic-all-holidays-flag', 'calendar-bahai-all-holidays-flag', 'calendar-chinese-all-holidays-flag'],
};
const GROUPED = { refile: 'org-refile-settings', 'agenda-prefix': 'org-agenda-prefix-settings', 'agenda-commands': 'org-agenda-custom-commands', 'capture-templates': 'org-capture-templates', holidays: 'calendar-holidays' };
const KINDS = ['general', 'christian', 'hebrew', 'islamic', 'bahai', 'chinese', 'solar'];
const KIND_VARIABLE = { general: 'holiday-general-holidays', christian: 'holiday-christian-holidays', hebrew: 'holiday-hebrew-holidays', islamic: 'holiday-islamic-holidays', bahai: 'holiday-bahai-holidays', chinese: 'holiday-oriental-holidays', solar: 'holiday-solar-holidays' };
const FLAG_VARIABLE = { christian: 'calendar-christian-all-holidays-flag', hebrew: 'calendar-hebrew-all-holidays-flag', islamic: 'calendar-islamic-all-holidays-flag', bahai: 'calendar-bahai-all-holidays-flag', chinese: 'calendar-chinese-all-holidays-flag' };

export const hasLisp = (row) => row in ROWS;
export const rowVariables = (row) => ROWS[row] ?? [];
/** The settings a row writes: its own keys, which Reset empties. */
export const rowKeys = (row, keyOf) => (GROUPED[row] ? [GROUPED[row]] : ROWS[row].map(keyOf));
/** What a row of the agenda table shows: the name of its choice, or the value as Lisp. */
export const rowShows = (row, get) => { const v = rhs(ROWS[row][0], get(keyOf(ROWS[row][0]))); return rowChips(row)?.find(([lisp]) => lisp === v)?.[1] ?? v.replace(/^'/, ''); };
/** The chips that rewrite a row's form: [Lisp, label]; none for a row that takes any value. */
export const rowChips = (row) => (ROWS[row]?.length === 1 ? VARS[ROWS[row][0]]?.[2] ?? null : null);

const quote = (word) => (word === 't' || word === 'nil' || /^['(]/.test(word) ? word : `'${word}`);
const layouts = Object.fromEntries(Object.entries(LAYOUT_SYMBOLS).map(([sym, name]) => [name, sym]));
const stringList = (words) => (words.length ? `'(${words.map((w) => printLisp(w)).join(' ')})` : 'nil');

/** The right-hand side of the setq for a setting's stored text; unset ('' or missing) is the Emacs default. */
function rhs(name, stored) {
  const [kind, dflt] = VARS[name];
  if (stored === undefined || stored === '') return dflt;
  switch (kind) {
    case 'text': return stored === 'nil' && /switch-to-state|auto-tag|footnote-section|repeat-to-state|bullet-regexp|user-|location-name|weather-format/.test(name) ? 'nil' : printLisp(stored);
    case 'int': return stored;
    case 'word': return quote(stored);
    case 'raw': return /^\(/.test(stored) ? `'${stored}` : stored;
    case 'rounding': { const n = stored.split(' '); return `'(${n.length > 1 ? n[0] : 0} ${n.at(-1)})`; }
    case 'headings': return `'(${Object.entries(JSON.parse(stored)).map(([k, v]) => `(${k} . ${printLisp(v)})`).join(' ')})`;
    case 'triggers': return stored === 'nil' ? 'nil' : `'(${JSON.parse(stored).map((e) => `(${/^(?:done|todo)$/.test(e.state) ? e.state : printLisp(e.state)}${e.changes.map(([tag, on]) => ` (${printLisp(tag)}${on ? ' . t' : ''})`).join('')})`).join(' ')})`;
    case 'lisp': return /^(?:t$|nil$|[-\d"])/.test(stored) ? stored : `'${stored}`;
    case 'heading': return `'((heading . ${stored}) (plain-list-item . auto))`;
    case 'format': return `'${stored}`;
    case 'files': return `'${stored}`;
    case 'extras': return `'(${stored.split(/\s+/).filter(Boolean).map((w) => (w === 'agenda-archives' ? w : printLisp(w))).join(' ')})`;
    case 'spaced': return stringList(stored.split(/\s+/).filter(Boolean));
    case 'symbols': return stored === 'nil' ? 'nil' : `'(${stored})`;
    case 'forms': return `'(${stored})`;
    case 'layouts': return stored === 'nil' ? 'nil' : `'(${stored.split(/\s+/).map((n) => layouts[n] ?? n).join(' ')})`;
    case 'inherit': return stored === 't' || stored === 'nil' ? stored : stored.startsWith('"') ? stored : stringList(stored.split(/\s+/));
    case 'drawer': return stored === 'nil' ? 'nil' : /^\d+$/.test(stored) ? stored : printLisp(stored);
    default: throw new Error(`No Lisp form for ${name}`);
  }
}

/**
 * A row as init-file Lisp.
 * @param {string} row
 * @param {(key: string) => string | undefined} get the stored text of a setting
 * @param {Record<string, string>} defaults the text of a setting that holds forms, when none is stored
 */
export function rowLisp(row, get, defaults) {
  if (row === 'holidays') {
    const words = (get('calendar-holidays') ?? '').split(/\s+/).filter(Boolean);
    const only = words.filter((w) => !w.startsWith('all-'));
    const on = !words.length || (!only.length && words[0] !== 'nil') ? KINDS : only[0] === 'nil' ? [] : only;
    const lines = [...KINDS.filter((k) => !on.includes(k)).map((k) => `(setq ${KIND_VARIABLE[k]} nil)`), ...Object.entries(FLAG_VARIABLE).filter(([k]) => words.includes(`all-${k}`)).map(([, v]) => `(setq ${v} t)`)];
    return lines.length ? lines.join('\n') : ';; Every kind of holiday is on, as Emacs does; the full Hebrew, Islamic, Bahá’í and Chinese lists are off.';
  }
  if (GROUPED[row]) return get(GROUPED[row]) || defaults[GROUPED[row]];
  return ROWS[row].map((n) => `(setq ${n} ${rhs(n, get(keyOf(n)))})`).join('\n');
}

/**
 * The settings a row's Lisp gives: `set` holds what to store (an empty text for each key the text leaves out or leaves at its default),
 * `error` says why the text cannot be used.
 */
export async function lispRow(row, text, defaults) {
  const keys = rowKeys(row, keyOf);
  const run = async (src) => loadInit({ file: 'row.el', read: async () => src, trusted: async () => true });
  const got = await run(text);
  const bad = got.report.find((r) => r.kind !== 'untrusted');
  if (bad) return { error: bad.message };
  const stray = Object.keys(got.settings).filter((k) => !keys.includes(k));
  if (stray.length) return { error: `${stray[0]} is not set here` };
  const set = Object.fromEntries(keys.map((k) => [k, got.settings[k] ?? '']));
  // A value equal to the Emacs default is stored as unset
  const base = await run(rowLisp(row, () => undefined, defaults));
  for (const k of keys) if (set[k] !== '' && set[k] === base.settings[k]) set[k] = '';
  return { set };
}
