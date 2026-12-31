// The init file: a Lisp file run at startup and on demand. `load` runs another file; a file name may start with a provider, as in
// github:org/globals.el. A form that fails is reported with its file and line and the rest still runs. A setting the app does not
// use yet is kept and reported, never dropped. A file runs only when `trusted` says its name and content hash are known.
// Written from the Emacs Lisp manual's descriptions of load, setq, defvar, defun and add-to-list; no Emacs source was read.

import { parseStrategy } from './agenda-sort.js';
import { parseCode } from './priority.js';
import { parseTimeGrid } from './timegrid.js';
import { RULES, readRule } from './agenda-rules.js';
import { WRITE_VARS, readWriteVar } from './agenda-print.js';
import { exporterSettings } from './blocks.js';
import { EXPORT_VARS, readExportVar } from './export-vars.js';
import { EXPORT_HOOKS } from './export-lisp.js';
import { EXPORT_ROWS } from './export-rows.js';
import { userKeys } from './speedkeys.js';
import { readForms, isSym } from './lisp-read.js';
import { makeLisp } from './elisp.js';
import { isFlo, floatText } from './lisp-num.js';
import { Pair, show } from './lisp-lib.js';
import { parseName, formatName, PROVIDERS } from './names.js';
import { formatStringList } from './lisp-list.js';
import { parseTemplates } from './capture.js';
import { parseCommands } from './blocks.js';
import { LAYOUT_SYMBOLS } from './attach.js';
import { ARCHIVE_CONTEXT } from './refile.js';

const sym = (x) => (isSym(x) ? x.sym : null);
const MAX_DEPTH = 8;

/** Lisp data as text: what `setq` would have to be given to build it. */
const isPlain = (x) => typeof x === 'string' || typeof x === 'number' || isSym(x) || Boolean(x?.lambda);
export function printLisp(x) {
  if (x === null) return 'nil';
  if (x === true) return 't';
  if (typeof x === 'number' || typeof x === 'bigint') return String(x);
  if (isFlo(x)) return floatText(x.f);
  if (typeof x === 'string') return `"${x.replace(/[\\"]/g, '\\$&').replace(/\n/g, '\\n').replace(/\t/g, '\\t')}"`;
  if (isSym(x)) return x.sym;
  if (x && x.quote !== undefined) return `'${printLisp(x.quote)}`;
  if (Array.isArray(x) && !x.vector && x.length === 2 && isSym(x[0], 'quote')) return `'${printLisp(x[1])}`;
  if (x && x.lambda) return printLisp([{ sym: 'lambda' }, x.lambda.map((p) => ({ sym: p })), ...x.body]); // what a closure captured is not kept
  if (x instanceof Pair) return isPlain(x.cdr) ? `(${printLisp(x.car)} . ${printLisp(x.cdr)})` : show(x, true);
  if (Array.isArray(x)) return `(${x.map(printLisp).join(' ')}${x.tail !== undefined ? ` . ${printLisp(x.tail)}` : ''})`;
  throw new Error('Cannot show this value');
}

const bool = (v) => (v === null ? 'nil' : 't');
const text = (v) => { if (typeof v !== 'string') throw new Error('Expected a string'); return v; };
const word = (v) => { if (v === null) return 'nil'; if (v === true) return 't'; if (isSym(v)) return v.sym; throw new Error('Expected a symbol'); };
const strings = (v) => { if (v === null) return []; if (!Array.isArray(v) || v.some((s) => typeof s !== 'string')) throw new Error('Expected a list of strings'); return v; };
const symbols = (v) => { if (v === null) return []; if (!Array.isArray(v) || v.some((s) => !isSym(s))) throw new Error('Expected a list of symbols'); return v.map(sym); };

// Variables that give one setting: [setting key, how the setting holds the value]
/** A priority setting as text: a number below 65 as it is, a letter's code as ?A. */
/** A function setting as text: a name, or a lambda written out (what a closure captured is not kept). */
function userFunctionText(v) {
  if (v === null) return '';
  if (v && v.lambda) return printLisp([{ sym: 'lambda' }, v.lambda.map((p) => ({ sym: p })), ...v.body]);
  return printLisp(v);
}
/** A glyph setting as text: a character code as ?X. */
const glyphText = (v) => (typeof v === 'number' ? `?${String.fromCodePoint(v)}` : String(v));
const priorityText = (v) => { if (v === null) return ''; const n = typeof v === 'number' ? v : parseCode(printLisp(v)); if (n === null) return ''; return n >= 65 ? `?${String.fromCodePoint(n)}` : String(n); };
const SIMPLE = {
  'org-agenda-files': ['org-agenda-files', (v) => formatStringList(strings(v).map((n) => { const p = parseName(n); return formatName(p.provider, p.path); }))],
  'org-contacts-files': ['org-contacts-files', (v) => strings(v).join(' ')],
  'org-agenda-text-search-extra-files': ['org-agenda-text-search-extra-files', (v) => { if (v === null) return ''; if (!Array.isArray(v) || v.some((s) => typeof s !== 'string' && !(isSym(s) && sym(s) === 'agenda-archives'))) throw new Error('Expected a list of strings and agenda-archives'); return v.map((s) => (typeof s === 'string' ? s : 'agenda-archives')).join(' '); }],
  'diary-file': ['diary-file', text],
  'org-occur-case-fold-search': ['org-occur-case-fold-search', (v) => (v === null ? 'nil' : isSym(v) && v.sym === 'smart' ? 'smart' : 't')],
  'org-show-context-detail': ['org-show-context-detail', (v) => printLisp(v)],
  'org-auto-align-tags': ['org-auto-align-tags', bool],
  'org-special-ctrl-a/e': ['org-special-ctrl-a/e', (v) => (v === null ? 'nil' : printLisp(v))],
  'org-archive-sibling-heading': ['org-archive-sibling-heading', text],
  'org-columns-default-format': ['org-columns-default-format', text],
  'org-columns-default-format-for-agenda': ['org-columns-default-format-for-agenda', (v) => (v === null ? '' : text(v))],
  'org-agenda-block-separator': ['org-agenda-block-separator', (v) => (v === null ? 'nil' : typeof v === 'number' ? glyphText(v) : printLisp(text(v)))],
  'org-agenda-compact-blocks': ['org-agenda-compact-blocks', bool],
  'org-stuck-projects': ['org-stuck-projects', (v) => { if (!Array.isArray(v) || v.length !== 4 || typeof v[0] !== 'string' || typeof v[3] !== 'string') throw new Error('Expected a match, a list of keywords, a list of tags and a regexp'); strings(v[1]); strings(v[2]); return printLisp(v); }],
  'org-columns-skip-archived-trees': ['org-columns-skip-archived-trees', bool],
  'org-contacts-birthday-property': ['org-contacts-birthday-property', text],
  'org-contacts-birthday-format': ['org-contacts-birthday-format', text],
  'org-agenda-include-diary': ['org-agenda-include-diary', bool],
  'diary-show-holidays-flag': ['diary-show-holidays-flag', bool],
  'org-agenda-use-time-grid': ['org-agenda-use-time-grid', bool],
  'calendar-date-style': ['calendar-date-style', word],
  'org-tags-column': ['org.tagsColumn', (v) => { if (!Number.isInteger(v)) throw new Error('Expected an integer'); return String(v); }],
  'org-startup-indented': ['org-startup-indented', bool],
  'display-line-numbers-mode': ['view.lineNumbers', (v) => (v === null || v === 0 ? 'false' : 'true')],
  'org-startup-truncated': ['org-startup-truncated', bool],
  'org-hide-emphasis-markers': ['org-hide-emphasis-markers', bool],
  'appt-message-warning-time': ['appt-message-warning-time', (v) => { if (!Number.isInteger(v) || v < 0) throw new Error('Expected a whole number of minutes'); return String(v); }],
  'org-hide-leading-stars': ['org-hide-leading-stars', bool],
  'org-link-descriptive': ['org-link-descriptive', bool],
  'org-archive-location': ['org-archive-location', text],
  'org-archive-mark-done': ['org-archive-mark-done', word],
  'org-archive-reversed-order': ['org-archive-reversed-order', bool],
  'org-archive-subtree-add-inherited-tags': ['org-archive-subtree-add-inherited-tags', word],
  'org-archive-save-context-info': ['org-archive-save-context-info', (v) => { const l = symbols(v); const bad = l.find((x) => !ARCHIVE_CONTEXT.includes(x)); if (bad) throw new Error(`${bad} is not one of ${ARCHIVE_CONTEXT.join(', ')}`); return l.length ? l.join(' ') : 'nil'; }],
  'org-log-into-drawer': ['org-log-into-drawer', (v) => (typeof v === 'string' ? v : v === true ? 'LOGBOOK' : 'nil')],
  'org-log-repeat': ['org-log-repeat', word],
  'org-use-fast-todo-selection': ['org-use-fast-todo-selection', (v) => (v === null ? 'nil' : 'auto')], // t, auto and any other value use the keys the keywords have
  'org-property-format': ['org-property-format', (v) => { if (typeof v !== 'string') throw new Error('Expected a format string'); return v; }],
  'org-time-stamp-rounding-minutes': ['org-time-stamp-rounding-minutes', (v) => { const n = Array.isArray(v) ? v[1] : v; if (typeof n !== 'number' || n < 1) throw new Error('Expected a list of two numbers'); return Array.isArray(v) && v[0] > 1 ? `${v[0]} ${n}` : String(n); }],
  'org-table-copy-increment': ['org-table-copy-increment', (v) => (Number.isInteger(v) ? String(v) : bool(v))],
  // settings that only the init file changes: they have no row on the Settings screens
  ...Object.fromEntries(['org-special-ctrl-k', 'org-odd-levels-only', 'org-list-allow-alphabetical', 'org-list-use-circular-motion', 'org-priority-start-cycle-with-default', 'org-cycle-global-at-bob', 'org-cycle-level-after-item/entry-creation', 'org-sparse-tree-open-archived-trees',
    'org-table-automatic-realign', 'org-table-auto-blank-field', 'org-edit-timestamp-down-means-later', 'org-yank-adjusted-subtrees', 'org-src-preserve-indentation', 'org-return-follows-link', 'delete-selection-mode', 'sentence-end-double-space',
    'kill-whole-line', 'org-read-date-popup-calendar', 'org-read-date-display-live'].map((n) => [n, [n, bool]])),
  ...Object.fromEntries(['org-list-indent-offset', 'org-cycle-separator-lines', 'org-edit-src-content-indentation'].map((n) => [n, [n, (v) => { if (!Number.isInteger(v)) throw new Error('Expected a whole number'); return String(v); }]])),
  ...Object.fromEntries(['org-M-RET-may-split-line', 'org-list-demote-modify-bullet', 'org-list-automatic-rules', 'org-loop-over-headlines-in-active-region', 'org-read-date-prefer-future']
    .map((n) => [n, [n, (v) => (v === null ? 'nil' : printLisp(v))]])),
  'org-list-two-spaces-after-bullet-regexp': ['org-list-two-spaces-after-bullet-regexp', (v) => (v === null ? 'nil' : text(v))],
  'org-table-number-fraction': ['org-table-number-fraction', (v) => { if (typeof v !== 'number' && !isFlo(v)) throw new Error('Expected a number'); return String(isFlo(v) ? v.f : v); }],
  'org-plain-list-ordered-item-terminator': ['org-plain-list-ordered-item-terminator', (v) => { if (v === true) return 't'; if (v === 46) return '?.'; if (v === 41) return '?\\)'; throw new Error('Expected t, ?. or ?\\)'); }],
  'org-fold-show-context-detail': ['org-show-context-detail', (v) => printLisp(v)],
  'org-table-tab-jumps-over-hlines': ['org-table-tab-jumps-over-hlines', bool],
  'org-log-done-with-time': ['org-log-done-with-time', bool],
  'org-log-states-order-reversed': ['org-log-states-order-reversed', bool],
  'org-treat-S-cursor-todo-selection-as-state-change': ['org-treat-S-cursor-todo-selection-as-state-change', bool],
  'org-todo-repeat-to-state': ['org-todo-repeat-to-state', (v) => (typeof v === 'string' ? v : 'nil')],
  // the tags a state sets: ("DONE" ("done" . t) ("wait")) is kept as JSON, [{ state, changes: [[tag, on]] }]; a keyword is a string, done and todo are symbols, "" is no keyword
  'org-todo-state-tags-triggers': ['org-todo-state-tags-triggers', (v) => {
    if (v === null) return 'nil';
    if (!Array.isArray(v)) throw new Error('Expected a list of (STATE (TAG . t) ...)');
    return JSON.stringify(v.map((e) => {
      if (!Array.isArray(e)) throw new Error('Expected (STATE (TAG . t) ...)');
      const [k, ...rest] = e;
      const state = typeof k === 'string' ? k : isSym(k) ? k.sym : null;
      if (state === null) throw new Error('Expected a keyword, done, todo or ""');
      return { state, changes: rest.map((c) => { const pair = Array.isArray(c) ? [c[0], c.tail] : c && 'car' in c ? [c.car, c.cdr] : null; if (!pair || typeof pair[0] !== 'string') throw new Error('Expected (TAG . t) or (TAG)'); return [pair[0], pair[1] === true || isSym(pair[1], 't')]; }) };
    }));
  }],
  'org-log-done': ['org-log-done', word],
  'org-log-reschedule': ['org-log-reschedule', word],
  'org-support-shift-select': ['org-support-shift-select', word],
  'org-log-redeadline': ['org-log-redeadline', word],
  'org-log-refile': ['org-log-refile', word],
  'org-weather-format': ['org-weather-format', (v) => { if (v === null) return ''; if (typeof v !== 'string') throw new Error('Expected a string'); return v; }],
  'org-weather-refresh-interval': ['org-weather-refresh-interval', (v) => { if (v !== null && typeof v !== 'number' && !isFlo(v)) throw new Error('Expected a number of hours or nil'); return v === null ? '' : String(isFlo(v) ? v.f : v); }],
  'org-weather-temperature-unit': ['org-weather-temperature-unit', (v) => String(v?.sym ?? v)],
  'org-weather-speed-unit': ['org-weather-speed-unit', (v) => String(v?.sym ?? v)],
  'calendar-latitude': ['calendar-latitude', (v) => { if (v === null) return ''; if (typeof v !== 'number' && !isFlo(v)) throw new Error('Expected a number'); return isFlo(v) ? String(v.f) : String(v); }],
  'calendar-longitude': ['calendar-longitude', (v) => { if (v === null) return ''; if (typeof v !== 'number' && !isFlo(v)) throw new Error('Expected a number'); return isFlo(v) ? String(v.f) : String(v); }],
  'calendar-location-name': ['calendar-location-name', (v) => (v === null ? '' : text(v))],
  'org-pretty-entities': ['org-pretty-entities', bool],
  'org-pretty-entities-include-sub-superscripts': ['org-pretty-entities-include-sub-superscripts', bool],
  'org-use-sub-superscripts': ['org-use-sub-superscripts', word],
  'org-icalendar-use-scheduled': ['org-icalendar-use-scheduled', (v) => { const l = symbols(v); return l.length ? l.join(' ') : 'nil'; }],
  'org-icalendar-use-deadline': ['org-icalendar-use-deadline', (v) => { const l = symbols(v); return l.length ? l.join(' ') : 'nil'; }],
  'org-icalendar-include-todo': ['org-icalendar-include-todo', word],
  'org-icalendar-include-body': ['org-icalendar-include-body', (v) => (typeof v === 'number' ? String(v) : word(v))],
  'org-icalendar-include-sexps': ['org-icalendar-include-sexps', bool],
  'org-icalendar-exclude-tags': ['org-icalendar-exclude-tags', (v) => strings(v).join(' ')],
  'org-cycle-open-archived-trees': ['org-cycle-open-archived-trees', bool],
  'org-startup-align-all-tables': ['org-startup-align-all-tables', bool],
  'org-startup-with-inline-images': ['org-startup-with-inline-images', bool],
  'org-image-actual-width': ['org-image-actual-width', (v) => (v === null ? 'nil' : v === true ? 't' : printLisp(v.quote ?? v))],
  'org-display-remote-inline-images': ['org-display-remote-inline-images', word],
  ...Object.fromEntries(Object.keys(WRITE_VARS).map((n) => [n, [n, (v) => { const t = printLisp(v); readWriteVar(n, readForms(t)[0]); return t; }]])),
  'org-agenda-exporter-settings': ['org-agenda-exporter-settings', (v) => { const t = printLisp(v); exporterSettings(t); return t; }],
  ...Object.fromEntries(Object.keys(RULES).map((n) => [n, [n, (v) => { const t = printLisp(v); readRule(n, readForms(t, { integers: true })[0]); return t; }]])),
  ...Object.fromEntries(Object.keys(EXPORT_VARS).map((n) => [n, [n, (v) => { const t = printLisp(v); readExportVar(n, readForms(t, { integers: true })[0]); return t; }]])),
  'org-use-speed-commands': ['org-use-speed-commands', bool],
  'org-speed-commands': ['org-speed-commands', (v) => { const t = printLisp(v); userKeys(t); return t; }],
  'org-use-property-inheritance': ['org-use-property-inheritance', (v) => (v === true ? 't' : v === null ? 'nil' : typeof v === 'string' ? JSON.stringify(v) : strings(v).join(' '))],
  'org-use-tag-inheritance': ['org-use-tag-inheritance', (v) => (v === true ? 't' : v === null ? 'nil' : typeof v === 'string' ? JSON.stringify(v) : strings(v).join(' '))],
  'org-tags-exclude-from-inheritance': ['org-tags-exclude-from-inheritance', (v) => strings(v).join(' ')],
  'org-attach-id-dir': ['org-attach-id-dir', text],
  'org-attach-method': ['org-attach-method', word],
  'org-attach-preferred-new-method': ['org-attach-preferred-new-method', word],
  'org-attach-auto-tag': ['org-attach-auto-tag', (v) => (typeof v === 'string' ? v : 'nil')],
  'org-attach-dir-relative': ['org-attach-dir-relative', bool],
  'org-attach-use-inheritance': ['org-attach-use-inheritance', word],
  'org-attach-store-link-p': ['org-attach-store-link-p', word],
  'org-attach-archive-delete': ['org-attach-archive-delete', word],
  'org-attach-expert': ['org-attach-expert', bool],
  'org-attach-id-to-path-function-list': ['org-attach-id-to-path-function-list', (v) => {
    const l = symbols(v);
    const bad = l.find((s) => !LAYOUT_SYMBOLS[s]);
    if (bad) throw new Error(`${bad} is not an attachment folder layout (${Object.keys(LAYOUT_SYMBOLS).join(', ')})`);
    return l.map((s) => LAYOUT_SYMBOLS[s]).join(' ') || 'nil';
  }],
  'user-login-name': ['user-login-name', (v) => (v === null ? '' : text(v))],
  'user-full-name': ['user-full-name', (v) => (v === null ? '' : text(v))],
  'calendar-time-display-form': ['calendar-time-display-form', (v) => { if (v === null) return ''; if (!Array.isArray(v)) throw new Error('Expected a list'); return printLisp(v); }],
  'org-log-note-clock-out': ['org-log-note-clock-out', bool],
  'org-clock-in-switch-to-state': ['org-clock-in-switch-to-state', (v) => (typeof v === 'string' ? v : 'nil')],
  'org-clock-out-switch-to-state': ['org-clock-out-switch-to-state', (v) => (typeof v === 'string' ? v : 'nil')],
  'org-clock-out-when-done': ['org-clock-out-when-done', bool],
  'org-enforce-todo-dependencies': ['org-enforce-todo-dependencies', bool],
  'org-enforce-todo-checkbox-dependencies': ['org-enforce-todo-checkbox-dependencies', bool],
  'org-checkbox-hierarchical-statistics': ['org-checkbox-hierarchical-statistics', bool],
  'org-hierarchical-todo-statistics': ['org-hierarchical-todo-statistics', bool],
  'org-timer-default-timer': ['org-timer-default-timer', text],
  'appt-display-interval': ['appt-display-interval', (v) => { if (!Number.isInteger(v) || v < 1) throw new Error('Expected a whole number of minutes, 1 or more'); return String(v); }],
  'appt-active': ['appt-active', bool],
  'appt-audible': ['appt-audible', bool],
  'org-clock-sound': ['org-clock-sound', (v) => (v === null || v === true ? word(v) : 'nil')], // a sound file cannot be played here, so a name turns the sound off
  'org-provide-todo-statistics': ['org-provide-todo-statistics', (v) => (Array.isArray(v) ? strings(v).join(' ') : word(v))],
  'epa-file-cache-passphrase-for-symmetric-encryption': ['epa-file-cache-passphrase-for-symmetric-encryption', bool],
  'org-clock-mode-line-total': ['org-clock-mode-line-total', word],
  'org-clock-clocked-in-display': ['org-clock-clocked-in-display', word],
  'org-clock-string-limit': ['org-clock-string-limit', (v) => { if (!Number.isInteger(v) || v < 0) throw new Error('Expected a non-negative integer'); return String(v); }],
  'org-clock-idle-time': ['org-clock-idle-time', (v) => { if (v === null) return 'nil'; if (!Number.isInteger(v) || v < 0) throw new Error('Expected a non-negative integer or nil'); return String(v); }],
  'org-clock-auto-clock-resolution': ['org-clock-auto-clock-resolution', word],
  'org-clock-goto-may-find-recent-task': ['org-clock-goto-may-find-recent-task', bool],
  'org-confirm-babel-evaluate': ['org-confirm-babel-evaluate', bool],
  'org-src-fontify-natively': ['org-src-fontify-natively', bool],
  'org-src-tab-acts-natively': ['org-src-tab-acts-natively', bool],
  'org-yank-folded-subtrees': ['org-yank-folded-subtrees', bool],
  'org-adapt-indentation': ['org-adapt-indentation', word],
  'org-cycle-emulate-tab': ['org-cycle-emulate-tab', word],
  'tab-always-indent': ['tab-always-indent', word],
  'fill-column': ['fill-column', (v) => { if (!Number.isInteger(v) || v < 1) throw new Error('Expected a positive integer'); return String(v); }],
  'org-clock-out-remove-zero-time-clocks': ['org-clock-out-remove-zero-time-clocks', bool],
  'org-clock-into-drawer': ['org-clock-into-drawer', (v) => (typeof v === 'string' ? v : Number.isInteger(v) ? String(v) : v === null ? 'nil' : ''), ],
  'org-duration-format': ['org-duration-format', (v) => printLisp(v)],
  'org-html-head': ['org-html-head', text],
  // (("options" "package" snippet-flag compilers) "text inserted as it is" ...) held as the entries' text
  'org-latex-packages-alist': ['org-latex-packages-alist', (v) => {
    if (v === null) return '';
    if (!Array.isArray(v)) throw new Error('Expected a list of ("options" "package") entries or strings');
    for (const e of v) if (typeof e !== 'string' && !(Array.isArray(e) && typeof e[0] === 'string' && typeof e[1] === 'string' && (e.length < 4 || e[3] === null || Array.isArray(e[3])))) throw new Error('Expected ("options" "package" snippet-flag compilers) or a string');
    return v.map(printLisp).join(' ');
  }],
  'org-duration-units': ['org-duration-units', (v) => printLisp(v)],
  // ((done . "CLOSING NOTE %t") (state . "State %-12s from %-12S %t") ...) held as JSON; a kind that is left out keeps its Emacs heading
  'org-log-note-headings': ['org-log-note-headings', (v) => {
    if (v === null) return '{}';
    if (!Array.isArray(v)) throw new Error('Expected a list of (kind . "heading") pairs');
    const out = {};
    for (const e of v) { const [k, text1] = Array.isArray(e) ? [e[0], e.tail] : [e?.car, e?.cdr]; if (!isSym(k) || typeof text1 !== 'string') throw new Error('Expected (kind . "heading")'); out[k.sym] = text1; }
    return JSON.stringify(out);
  }],
  'org-link-abbrev-alist': ['org-link-abbrev-alist', (v) => (v === null ? '' : printLisp(v))],
  'org-modules': ['org-modules', (v) => { const l = symbols(v); return l.length ? l.join(' ') : 'nil'; }],
  'org-priority-highest': ['org-priority-highest', (x) => (x === null ? "" : printLisp(x))],
  'org-priority-lowest': ['org-priority-lowest', (x) => (x === null ? "" : printLisp(x))],
  'org-priority-default': ['org-priority-default', (x) => (x === null ? "" : printLisp(x))],
  'org-agenda-time-grid': ['org-agenda-time-grid', (x) => (x === null ? "" : printLisp(x))],
  'org-agenda-show-current-time-in-grid': ['org-agenda-show-current-time-in-grid', bool],
  'org-agenda-current-time-string': ['org-agenda-current-time-string', text],
  'org-sort-agenda-notime-is-late': ['org-sort-agenda-notime-is-late', bool],
  'org-sort-agenda-noeffort-is-high': ['org-sort-agenda-noeffort-is-high', bool],
  'org-priority-highest': ['org-priority-highest', priorityText],
  'org-priority-lowest': ['org-priority-lowest', priorityText],
  'org-priority-default': ['org-priority-default', priorityText],
  'org-agenda-time-grid': ['org-agenda-time-grid', (v) => { const t = v === null ? '' : printLisp(v); parseTimeGrid(t); return t; }],
  'org-agenda-show-current-time-in-grid': ['org-agenda-show-current-time-in-grid', bool],
  'org-agenda-current-time-string': ['org-agenda-current-time-string', text],
  'org-sort-agenda-notime-is-late': ['org-sort-agenda-notime-is-late', bool],
  'org-sort-agenda-noeffort-is-high': ['org-sort-agenda-noeffort-is-high', bool],
  'org-habit-graph-column': ['org-habit-graph-column', (x) => { if (!Number.isInteger(x) || x < 0) throw new Error("Expected a whole number"); return String(x); }],
  'org-habit-preceding-days': ['org-habit-preceding-days', (x) => { if (!Number.isInteger(x) || x < 0) throw new Error("Expected a whole number"); return String(x); }],
  'org-habit-following-days': ['org-habit-following-days', (x) => { if (!Number.isInteger(x) || x < 0) throw new Error("Expected a whole number"); return String(x); }],
  'org-habit-show-habits': ['org-habit-show-habits', bool],
  'org-habit-show-habits-only-for-today': ['org-habit-show-habits-only-for-today', bool],
  'org-habit-show-all-today': ['org-habit-show-all-today', bool],
  'org-habit-show-done-always-green': ['org-habit-show-done-always-green', bool],
  'org-habit-today-glyph': ['org-habit-today-glyph', glyphText],
  'org-habit-completed-glyph': ['org-habit-completed-glyph', glyphText],
  'org-habit-scheduled-past-days': ['org-habit-scheduled-past-days', (x) => { if (x !== null && !Number.isInteger(x)) throw new Error("Expected a whole number or nil"); return x === null ? "nil" : String(x); }],
  'org-agenda-cmp-user-defined': ['org-agenda-cmp-user-defined', userFunctionText],
  'org-agenda-tags-column': ['org-agenda-tags-column', (v) => { if (isSym(v) && v.sym === 'auto') return 'auto'; if (!Number.isInteger(v)) throw new Error('Expected a number or auto'); return String(v); }],
  'org-agenda-sorting-strategy': ['org-agenda-sorting-strategy', (v) => { const text = v === null ? 'nil' : printLisp(v); parseStrategy(text); return text; }],
  'org-link-search-must-match-exact-headline': ['org-link-search-must-match-exact-headline', word],
  'org-link-keep-stored-after-insertion': ['org-link-keep-stored-after-insertion', bool],
  'serita-contact-photos': ['serita-contact-photos', bool],
  'serita-god-pad-opacity': ['serita-god-pad-opacity', (x) => { if (!Number.isInteger(x) || x < 40 || x > 100) throw new Error('Expected a whole number from 40 to 100'); return String(x); }],
  'serita-agenda-search-context': ['serita-agenda-search-context', bool],
  'org-id-link-to-org-use-id': ['org-id-link-to-org-use-id', word],
  'org-footnote-auto-label': ['org-footnote-auto-label', word],
  'org-footnote-section': ['org-footnote-section', (v) => (typeof v === 'string' ? v : 'nil')],
  'org-footnote-define-inline': ['org-footnote-define-inline', bool],
  'org-footnote-auto-adjust': ['org-footnote-auto-adjust', bool],
  'org-refile-allow-creating-parent-nodes': ['org-refile-allow-creating-parent-nodes', word],
  // org-blank-before-new-entry is an alist; the setting keeps what it says for headings
  'org-blank-before-new-entry': ['org-blank-before-new-entry', (v) => { if (v === null) return 'nil'; if (!Array.isArray(v)) throw new Error('Expected an alist'); const e = v.find((x) => x && isSym(Array.isArray(x) ? x[0] : x.car, 'heading')); if (!e) return 'auto'; return word(e.tail ?? e.cdr ?? null); }],
  'org-insert-heading-respect-content': ['org-insert-heading-respect-content', bool],
  'holiday-local-holidays': ['holiday-local-holidays', (v) => { if (v === null) return ''; if (!Array.isArray(v)) throw new Error('Expected a list of holiday forms'); return v.map(printLisp).join(' '); }],
};
// Variables that go together into one setting that holds them as setq forms
const GROUPS = {
  'org-refile-settings': ['org-refile-targets', 'org-refile-use-outline-path', 'org-reverse-note-order', 'org-refile-use-cache', 'org-refile-keep'],
  'org-agenda-prefix-settings': ['org-agenda-prefix-format', 'org-agenda-category-icon-alist'],
};
/** The setting a variable gives; a variable that goes with others (refile, agenda prefix) gives the setting of its group. */
export const settingKey = (name) => SIMPLE[name]?.[0] ?? Object.keys(GROUPS).find((k) => GROUPS[k].includes(name)) ?? (name === 'org-capture-templates' || name === 'org-agenda-custom-commands' ? name : name.startsWith('holiday-') || name in HOLIDAY_FLAGS ? 'calendar-holidays' : name);
const HOLIDAYS = { 'holiday-general-holidays': 'general', 'holiday-christian-holidays': 'christian', 'holiday-hebrew-holidays': 'hebrew', 'holiday-islamic-holidays': 'islamic', 'holiday-bahai-holidays': 'bahai', 'holiday-oriental-holidays': 'chinese', 'holiday-solar-holidays': 'solar' };
/** The variables that ask for the whole list of a calendar's holidays; each is kept in the holiday setting as a word. */
const HOLIDAY_FLAGS = { 'calendar-christian-all-holidays-flag': 'all-christian', 'calendar-hebrew-all-holidays-flag': 'all-hebrew', 'calendar-islamic-all-holidays-flag': 'all-islamic', 'calendar-bahai-all-holidays-flag': 'all-bahai', 'calendar-chinese-all-holidays-flag': 'all-chinese' };

/** Where a loaded name is: names with a provider are as given; a bare name is beside the file that loads it. */
export function resolveName(name, from) {
  const m = /^([a-z][a-z0-9]*):/.exec(name);
  if (m && PROVIDERS.includes(m[1])) return name;
  const p = parseName(from);
  const dir = p.path.includes('/') ? p.path.slice(0, p.path.lastIndexOf('/') + 1) : '';
  return formatName(p.provider, `${dir}${name}`);
}

const lineOf = (src, at) => src.slice(0, at).split('\n').length;

const sha256 = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');

/**
 * Runs the init file.
 * @param {{ file: string, read: (name: string) => Promise<string>, trusted: (name: string, hash: string, text: string) => Promise<boolean>, now?: Date }} o
 * @returns {Promise<{ settings: Record<string, string>, files: { name: string, hash: string }[], report: { kind: 'error' | 'untrusted' | 'kept', file: string, line?: number, message: string }[] }>}
 */
// Definition forms whose arguments are names and bodies, not values to evaluate; they are reported as not supported
const DEFINERS = new Set(['transient-define-prefix', 'transient-define-suffix', 'transient-define-infix', 'use-package', 'define-minor-mode', 'define-derived-mode', 'cl-defun', 'cl-defmacro', 'defmacro', 'defadvice', 'advice-add']);

/** The hooks and the variables that hold a function which Serita's alerts call. */
export const ALERT_HOOKS = new Set(['org-timer-done-hook', 'org-timer-set-hook', 'org-timer-stop-hook', 'org-clock-in-hook', 'org-clock-out-hook']);
export const ALERT_VARS = new Set(['appt-disp-window-function', 'appt-delete-window-function', 'appt-display-format', 'appt-display-interval', 'org-show-notification-handler']);

export async function loadInit({ file, read, trusted, now }) {
  const lisp = makeLisp([], now ? { now } : {});
  for (const name of EXPORT_HOOKS) lisp.evaluate([{ sym: 'setq' }, { sym: name }, null]);
  for (const [, , name, dflt] of EXPORT_ROWS) lisp.evaluate([{ sym: 'setq' }, { sym: name }, readForms(dflt, { integers: true })[0]]); // add-to-list adds to the documented defaults
  lisp.define('org-link-set-parameters', () => null);
  const report = [];
  const files = [];
  const touched = new Set();
  const defuns = new Map();
  const userVars = new Set(); // variables the init file defines for its own functions: the alerts run them again
  const exportForms = []; // the forms an export runs again: its hooks and filters, link types, and the variables they use
  const alertForms = []; // the hook and handler forms the alerts run again
  let menuForm = null; // the last easy-menu-define
  const loading = [];

  const run = async (name, depth) => {
    if (loading.includes(name)) { report.push({ kind: 'error', file: name, message: 'Loading itself again' }); return; }
    if (depth > MAX_DEPTH) { report.push({ kind: 'error', file: name, message: 'Files load too deeply' }); return; }
    let src;
    try { src = await read(name); } catch (e) { report.push({ kind: 'error', file: name, message: `Cannot read: ${e.message}` }); return; }
    const hash = await sha256(src);
    if (!(await trusted(name, hash, src))) { report.push({ kind: 'untrusted', file: name, message: 'Not run: the file is not trusted' }); return; }
    files.push({ name, hash });
    loading.push(name);
    const forms = readForms(src, { spans: true });
    for (const { form, start, end } of forms) {
      const line = lineOf(src, start);
      try {
        if (Array.isArray(form) && sym(form[0]) === 'load') {
          const target = lisp.evaluate(form[1]);
          if (typeof target !== 'string') throw new Error('load needs a file name');
          await loadOne(resolveName(target, name), depth + 1);
          continue;
        }
        if (Array.isArray(form) && DEFINERS.has(sym(form[0]))) throw new Error(`void-function ${sym(form[0])}`);
        lisp.evaluate(form);
        const note = (form) => {
        const head = Array.isArray(form) ? sym(form[0]) : null;
        if (head === 'with-eval-after-load') { if (lisp.evaluate([{ sym: 'featurep' }, form[1]])) for (const f of form.slice(2)) note(f); return; }
        if (head === 'defun') defuns.set(sym(form[1]), src.slice(start, end));
        else if (head === 'easy-menu-define') menuForm = src.slice(start, end);
        else if (head === 'add-hook' || head === 'remove-hook') { const hook = sym(lisp.evaluate(form[1])); if (ALERT_HOOKS.has(hook)) alertForms.push(src.slice(start, end)); if (EXPORT_HOOKS.has(hook)) exportForms.push(src.slice(start, end)); }
        else if (head === 'org-link-set-parameters') {
          exportForms.push(src.slice(start, end));
          const other = form.slice(2).filter((x, i) => i % 2 === 0 && sym(x) !== ':export').map(sym);
          if (other.length) report.push({ kind: 'kept', file: name, line, message: `org-link-set-parameters: only :export is used, not ${other.join(', ')}` });
        }
        else if (head === 'appt-activate') touched.add('appt-active');
        else if (head === 'setq' || head === 'setq-default') { for (let i = 1; i < form.length; i += 2) { touched.add(sym(form[i])); if (ALERT_VARS.has(sym(form[i]))) alertForms.push(src.slice(start, end)); if (EXPORT_HOOKS.has(sym(form[i])) || userVars.has(sym(form[i])) || (sym(form[i]) in EXPORT_VARS && lisp.get(sym(form[i]))?.lambda)) exportForms.push(src.slice(start, end)); } }
        else if (head === 'add-to-list') { const name = sym(lisp.evaluate(form[1])); if (EXPORT_HOOKS.has(name)) exportForms.push(src.slice(start, end)); else touched.add(name); }
        else if (head === 'defvar' && form.length > 2) { touched.add(sym(form[1])); userVars.add(sym(form[1])); alertForms.push(src.slice(start, end)); exportForms.push(src.slice(start, end)); }
        else if (head === 'defconst') { alertForms.push(src.slice(start, end)); exportForms.push(src.slice(start, end)); }
        };
        note(form);
      } catch (e) {
        const m = e.message ?? String(e);
        report.push({ kind: 'error', file: name, line, message: /^void-function /.test(m) ? `Not supported: ${m.slice('void-function '.length)}` : m });
      }
    }
    if (forms.error) report.push({ kind: 'error', file: name, line: lineOf(src, forms.error.at), message: forms.error.message.replace(/ at character \d+$/, '') });
    loading.pop();
  };
  // A name without .el is tried with .el first, as load does
  const loadOne = async (name, depth) => {
    if (/\.[a-z]+$/i.test(name)) return run(name, depth);
    try { await read(`${name}.el`); return run(`${name}.el`, depth); } catch { return run(name, depth); }
  };

  await run(file, 0);

  const settings = {};
  const value = (n) => lisp.get(n);
  const problem = (n, e) => report.push({ kind: 'error', file, message: `${n}: ${e.message}` });
  const keep = (n) => report.push({ kind: 'kept', file, message: `${n} is kept but not used yet` });
  let kinds = null;
  const flags = new Set();
  const groupSeen = {};
  for (const n of touched) {
    try {
      if (SIMPLE[n]) { const [key, fmt] = SIMPLE[n]; settings[key] = fmt(value(n)); }
      else if (HOLIDAYS[n]) { kinds ??= new Set(Object.values(HOLIDAYS)); if (value(n) === null) kinds.delete(HOLIDAYS[n]); }
      else if (HOLIDAY_FLAGS[n]) { kinds ??= new Set(Object.values(HOLIDAYS)); if (value(n) !== null) flags.add(HOLIDAY_FLAGS[n]); }
      else if (n === 'org-capture-templates' || n === 'org-agenda-custom-commands') { /* below, with the functions */ }
      else if (ALERT_VARS.has(n) || EXPORT_HOOKS.has(n)) { /* run again with the hooks, in alerts and exports */ }
      else {
        const g = Object.keys(GROUPS).find((k) => GROUPS[k].includes(n));
        if (g) (groupSeen[g] ??= []).push(n);
        else if (!userVars.has(n)) keep(n);
      }
    } catch (e) { problem(n, e); }
  }
  for (const [key, vars] of Object.entries(groupSeen)) settings[key] = vars.map((n) => `(setq ${n} ${valueText(value(n))})`).join('\n');
  if (kinds) settings['calendar-holidays'] = kinds.size === Object.keys(HOLIDAYS).length && !flags.size ? '' : kinds.size || flags.size ? [...kinds, ...flags].join(' ') : 'nil';
  const functions = [...defuns.values()].join('\n\n');
  // Each setting keeps only its own form; the init file's functions are kept once, in `functions`, and the app puts them in front when it reads a setting.
  if (menuForm) settings['serita-extra-menu'] = `${menuForm}\n`;
  if (touched.has('org-capture-templates')) {
    try {
      const t = `(setq org-capture-templates ${valueText(value('org-capture-templates'))})\n`;
      parseTemplates(`${functions}\n\n${t}`);
      settings['org-capture-templates'] = t;
    } catch (e) { problem('org-capture-templates', e); }
  }
  if (touched.has('org-agenda-custom-commands')) {
    try {
      const t = `(setq org-agenda-custom-commands ${valueText(value('org-agenda-custom-commands'))})\n`;
      parseCommands(t);
      settings['org-agenda-custom-commands'] = t;
    } catch (e) { problem('org-agenda-custom-commands', e); }
  }
  return { settings, files, report, functions, alerts: [...new Set(alertForms)].join('\n'), exports: [...new Set(exportForms)].join('\n') };
}

const valueText = (v) => (Array.isArray(v) || isSym(v) ? `'${printLisp(v)}` : printLisp(v));
