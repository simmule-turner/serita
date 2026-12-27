// Settings, Emacs: the rows of the agenda variables, of speed keys and of property inheritance. One table: the section, the label, the
// variable, its Emacs default as Lisp, the choices offered as chips, and words the search finds it by. The defaults are the documented ones.

const ON_OFF = [['t', 'On'], ['nil', 'Off']];
const SHOWN = [['t', 'Shown'], ['nil', 'Hidden']];
const HIDE = [['nil', 'Shown'], ['t', 'Hidden']];
const IGNORE = [['nil', 'None'], ['t', 'All'], ["'past", 'Due'], ["'future", 'Still to come']];
const NO_LIMIT = [['nil', 'No limit']];

/** [section, label, variable, default as Lisp, chips or null, search words] */
export const AGENDA_ROWS = Object.freeze([
  ['Agenda entries', 'Archived trees', 'org-agenda-skip-archived-trees', 't', [['t', 'Hidden'], ['nil', 'Shown']], 'archive tag'],
  ['Agenda entries', 'Blocked entries', 'org-agenda-dim-blocked-tasks', 't', [['t', 'Dimmed'], ['nil', 'As others'], ["'invisible", 'Hidden']], 'dependencies children ordered checkbox'],
  ['Agenda entries', 'COMMENT trees', 'org-agenda-skip-comment-trees', 't', [['t', 'Hidden'], ['nil', 'Shown']], 'commented heading'],
  ['Agenda entries', 'Count from last repeat', 'org-agenda-prefer-last-repeat', 'nil', ON_OFF, 'late repeater'],
  ['Agenda entries', 'Days without entries', 'org-agenda-show-all-dates', 't', SHOWN, 'empty dates'],
  ['Agenda entries', 'Deadline warning days', 'org-deadline-warning-days', '14', null, 'prewarning ahead'],
  ['Agenda entries', 'Deadlines', 'org-agenda-include-deadlines', 't', SHOWN, 'due'],
  ['Agenda entries', 'Delay, if a deadline', 'org-agenda-skip-scheduled-delay-if-deadline', 'nil', [['nil', 'Counts'], ['t', 'Ignored']], 'scheduled later'],
  ['Agenda entries', 'Done: deadlines', 'org-agenda-skip-deadline-if-done', 'nil', HIDE, 'finished skip'],
  ['Agenda entries', 'Done: scheduled', 'org-agenda-skip-scheduled-if-done', 'nil', HIDE, 'finished skip'],
  ['Agenda entries', 'Done: timestamps', 'org-agenda-skip-timestamp-if-done', 'nil', HIDE, 'finished skip'],
  ['Agenda entries', 'Early warning if scheduled', 'org-agenda-skip-deadline-prewarning-if-scheduled', 'nil', [['nil', 'Yes'], ['t', 'No'], ["'pre-scheduled", 'From that day']], 'deadline'],
  ['Agenda entries', 'Entry types', 'org-agenda-entry-types', "'(:deadline :scheduled :timestamp :sexp)", [["'(:deadline :scheduled :timestamp :sexp)", 'All'], ["'(:deadline :scheduled)", 'Planned only'], ["'(:deadline* :scheduled*)", 'With a time only']], 'kinds'],
  ['Agenda entries', 'Further timestamps', 'org-agenda-skip-additional-timestamps-same-entry', 'nil', HIDE, 'second same entry twice'],
  ['Agenda entries', 'Future repeats', 'org-agenda-show-future-repeats', 't', [['t', 'All'], ["'next", 'Next only'], ['nil', 'None']], 'repeater'],
  ['Agenda entries', 'Inactive timestamps', 'org-agenda-include-inactive-timestamps', 'nil', [['nil', 'Hidden'], ['t', 'Shown']], 'square brackets'],
  ['Agenda entries', 'Most effort', 'org-agenda-max-effort', 'nil', NO_LIMIT, 'limit maximum minutes'],
  ['Agenda entries', 'Most entries', 'org-agenda-max-entries', 'nil', NO_LIMIT, 'limit maximum'],
  ['Agenda entries', 'Most tagged entries', 'org-agenda-max-tags', 'nil', NO_LIMIT, 'limit maximum'],
  ['Agenda entries', 'Most TODO entries', 'org-agenda-max-todos', 'nil', NO_LIMIT, 'limit maximum'],
  ['Agenda entries', 'Scheduled delay days', 'org-scheduled-delay-days', '0', null, 'later'],
  ['Agenda entries', 'Scheduled, if deadline shows', 'org-agenda-skip-scheduled-if-deadline-is-shown', 'nil', [['nil', 'Shown'], ['t', 'Hidden'], ["'not-today", 'On its day'], ["'repeated-after-deadline", 'No repeats after']], 'twice'],
  ['Agenda entries', 'Skip function', 'org-agenda-skip-function-global', 'nil', [['nil', 'None']], 'lisp hide leave out'],
  ['Agenda entries', 'Tag search: below a match', 'org-tags-match-list-sublevels', 't', [['t', 'Shown'], ["'indented", 'With dots'], ['nil', 'Hidden']], 'sublevels children inherited'],
  ['Agenda line', 'AM and PM', 'org-agenda-timegrid-use-ampm', 'nil', ON_OFF, '12 hour clock time'],
  ['Agenda line', 'Date line', 'org-agenda-format-date', "'org-agenda-format-date-aligned", [["'org-agenda-format-date-aligned", 'Aligned'], ['"%Y-%m-%d %a"', '2026-11-26 Thu']], 'day heading format'],
  ['Agenda line', 'Dates of a range', 'org-agenda-remove-timeranges-from-blocks', 'nil', [['nil', 'Shown'], ['t', 'Hidden']], 'timestamp heading days'],
  ['Agenda line', 'Deadline labels', 'org-agenda-deadline-leaders', '\'("Deadline:  " "In %3d d.: " "%2d d. ago: ")', null, 'leaders'],
  ['Agenda line', 'Default duration', 'org-agenda-default-appointment-duration', 'nil', [['nil', 'None'], ['30', '30 min'], ['60', '1 hour']], 'end time appointment'],
  ['Agenda line', 'Hide tags matching', 'org-agenda-hide-tags-regexp', 'nil', [['nil', 'None']], 'regexp'],
  ['Agenda line', 'Inactive label', 'org-agenda-inactive-leader', '"["', null, 'leader'],
  ['Agenda line', 'Inherited tags', 'org-agenda-show-inherited-tags', 't', SHOWN, 'parent'],
  ['Agenda line', 'Leading zero', 'org-agenda-time-leading-zero', 'nil', ON_OFF, '08:00 time hour'],
  ['Agenda line', 'Range labels', 'org-agenda-timerange-leaders', '\'("" "(%d/%d): ")', null, 'leaders'],
  ['Agenda line', 'Scheduled labels', 'org-agenda-scheduled-leaders', '\'("Scheduled: " "Sched.%2dx: ")', null, 'leaders'],
  ['Agenda line', 'Tags', 'org-agenda-remove-tags', 'nil', [['nil', 'Shown'], ['t', 'Hidden'], ["'prefix", 'If not in prefix']], 'remove'],
  ['Agenda line', 'Time in the heading', 'org-agenda-search-headline-for-time', 't', [['t', 'Used'], ['nil', 'Ignored']], 'clock 10:30 9am headline'],
  ['Agenda line', 'Time stays in the heading', 'org-agenda-remove-times-when-in-prefix', 't', [['t', 'No'], ["'beg", 'Unless first'], ['nil', 'Yes']], 'headline clock'],
  ['Agenda line', 'TODO state format', 'org-agenda-todo-keyword-format', '"%-1s"', [['"%-1s"', 'As it is'], ['"%-10s"', 'In a column'], ['""', 'Hidden']], 'keyword'],
  ['Agenda opening', 'Clock report', 'org-agenda-start-with-clockreport-mode', 'nil', ON_OFF, 'clocktable'],
  ['Agenda opening', 'Clock report options', 'org-agenda-clockreport-parameter-plist', "'(:link t :maxlevel 2)", null, 'clocktable'],
  ['Agenda opening', 'Entry text', 'org-agenda-start-with-entry-text-mode', 'nil', ON_OFF, 'body lines'],
  ['Agenda opening', 'Entry text lines', 'org-agenda-entry-text-maxlines', '5', null, 'body most'],
  ['Agenda opening', 'Follow', 'org-agenda-start-with-follow-mode', 'nil', ON_OFF, 'pane beside'],
  ['Agenda opening', 'Keep views open', 'org-agenda-sticky', 'nil', ON_OFF, 'several agendas sticky buffers'],
  ['Agenda opening', 'Log items', 'org-agenda-log-mode-items', "'(closed clock)", [["'(closed clock)", 'Closed, clocked'], ["'(closed clock state)", 'With states']], 'log mode'],
  ['Agenda opening', 'Log mode', 'org-agenda-start-with-log-mode', 'nil', [['nil', 'Off'], ['t', 'On'], ["'(closed clock state)", 'With states'], ["'only", 'Log only']], 'closed clocked'],
  ['Agenda opening', 'Log notes', 'org-agenda-log-mode-add-notes', 't', SHOWN, 'clock note'],
  ['Agenda opening', 'Span', 'org-agenda-span', "'week", [["'day", 'Day'], ["'week", 'Week'], ["'fortnight", '2 weeks'], ["'month", 'Month'], ["'year", 'Year']], 'how many days'],
  ['Agenda opening', 'Start day', 'org-agenda-start-day', 'nil', [['nil', 'Today'], ['"+1d"', 'Tomorrow']], 'first date'],
  ['Agenda opening', 'Week starts on', 'org-agenda-start-on-weekday', '1', [['1', 'Monday'], ['0', 'Sunday'], ['6', 'Saturday'], ['nil', 'Today']], 'weekday'],
  ['Agenda TODO list', 'Ignore dated entries', 'org-agenda-todo-ignore-with-date', 'nil', ON_OFF, 'scheduled deadline timestamp'],
  ['Agenda TODO list', 'Ignore deadlines', 'org-agenda-todo-ignore-deadlines', 'nil', [['nil', 'None'], ["'all", 'All'], ["'near", 'Near'], ["'far", 'Far'], ["'past", 'Due'], ["'future", 'Still to come']], 'due'],
  ['Agenda TODO list', 'Ignore scheduled', 'org-agenda-todo-ignore-scheduled', 'nil', IGNORE, 'planned'],
  ['Agenda TODO list', 'Ignore timestamps', 'org-agenda-todo-ignore-timestamp', 'nil', IGNORE, 'plain date'],
  ['Agenda TODO list', 'Same in tag searches', 'org-agenda-tags-todo-honor-ignore-options', 'nil', ON_OFF, 'ignore options match'],
  ['Agenda TODO list', 'TODO inside a TODO', 'org-agenda-todo-list-sublevels', 't', SHOWN, 'sublevels children'],
  ['Agenda and calendar', 'Property inheritance', 'org-use-property-inheritance', 'nil', ON_OFF, 'parent match inherit'],
  ['Keys and editing', 'Own speed keys', 'org-speed-commands', 'nil', [['nil', 'None']], 'user commands heading'],
  ['Keys and editing', 'Speed keys', 'org-use-speed-commands', 'nil', ON_OFF, 'single letter heading commands'],
]);

/** The id of a row: its variable without the common start, which no other row uses. */
export const rowId = (variable) => variable.replace(/^org-(agenda-)?/, 'v-');
