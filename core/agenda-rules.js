// The agenda variables that decide which entries show and how their times and labels read: one table of the variables with the values
// each one takes, and the small tests the views ask. No DOM here.
// Written from the Org manual's descriptions and results recorded from Emacs 30.1 (conformance 0.1.219 and 0.1.244); no Emacs or Org source was read.

import { readForms, isSym } from './lisp-read.js';
import { emacsRegexp } from './regexp.js';
import { formatTime } from './export-common.js';

const nil = (v) => v === null;
const yes = (v) => v === true;
const word = (v) => (nil(v) ? 'nil' : yes(v) ? 't' : typeof v === 'string' ? JSON.stringify(v) : isSym(v) ? v.sym : Array.isArray(v) ? `(${v.map(word).join(' ')})` : String(v));
const flag = (v) => (nil(v) ? null : true);
const int = (v) => Number.isInteger(v);
const sym = (v, ...names) => isSym(v) && names.includes(v.sym);
const strings = (v, n) => Array.isArray(v) && v.tail === undefined && v.every((s) => typeof s === 'string') && (n === undefined || v.length === n);
/** Takes a value that fits the test as it is, a symbol as its name; anything else is an error that says what the variable takes. */
const only = (test, takes) => (v) => { if (!test(v)) throw new Error(`Expected ${takes}`); return isSym(v) ? v.sym : v; };
const bool = (dflt) => ({ dflt, read: flag });
const ENTRY_TYPES = [':scheduled', ':scheduled*', ':deadline', ':deadline*', ':timestamp', ':sexp'];
const LOG_ITEMS = ['closed', 'clock', 'state'];
const listOf = (names) => (v) => Array.isArray(v) && v.tail === undefined && v.every((x) => sym(x, ...names));
const LIMITED = ['agenda', 'todo', 'tags', 'search'];
/** org-agenda-max-*: nil, a number, or an alist from a view to a number. */
const limit = { dflt: null, read: (v) => {
  if (nil(v) || int(v)) return v;
  if (!Array.isArray(v)) throw new Error('Expected nil, a number or an alist of views and numbers');
  return Object.fromEntries(v.map((p) => { const n = p?.tail ?? p?.[1]; if (!Array.isArray(p) || !sym(p[0], ...LIMITED) || !int(n)) throw new Error('Expected pairs such as (agenda . 5)'); return [p[0].sym, n]; }));
} };
const ignore = (...more) => ({ dflt: null, read: only((v) => nil(v) || yes(v) || int(v) || sym(v, 'all', 'past', 'future', ...more), `nil, t, all, past, future${more.map((m) => `, ${m}`).join('')} or a number of days`) });

/** Each variable: its default and how a Lisp value is read (an error says what it takes). */
export const RULES = Object.freeze({
  'org-deadline-warning-days': { dflt: 14, read: only(int, 'a number of days') },
  'org-scheduled-delay-days': { dflt: 0, read: only(int, 'a number of days') },
  'org-agenda-skip-scheduled-if-done': bool(null),
  'org-agenda-skip-deadline-if-done': bool(null),
  'org-agenda-skip-timestamp-if-done': bool(null),
  'org-agenda-skip-scheduled-if-deadline-is-shown': { dflt: null, read: only((v) => nil(v) || yes(v) || sym(v, 'not-today', 'repeated-after-deadline'), 'nil, t, not-today or repeated-after-deadline') },
  'org-agenda-skip-deadline-prewarning-if-scheduled': { dflt: null, read: only((v) => nil(v) || yes(v) || int(v) || sym(v, 'pre-scheduled'), 'nil, t, pre-scheduled or a number of days') },
  'org-agenda-skip-scheduled-delay-if-deadline': { dflt: null, read: only((v) => nil(v) || yes(v) || int(v) || sym(v, 'post-deadline'), 'nil, t, post-deadline or a number of days') },
  'org-agenda-skip-additional-timestamps-same-entry': bool(null),
  'org-agenda-skip-comment-trees': bool(true),
  'org-agenda-skip-function-global': { dflt: null, read: (v) => (yes(v) ? null : v) }, // a function or a form, which core/agenda-skip.js runs
  'org-agenda-search-headline-for-time': bool(true),
  'org-agenda-remove-times-when-in-prefix': { dflt: true, read: only((v) => nil(v) || yes(v) || sym(v, 'beg'), 'nil, t or beg') },
  'org-agenda-remove-timeranges-from-blocks': bool(null),
  'org-agenda-dim-blocked-tasks': { dflt: true, read: only((v) => nil(v) || yes(v) || sym(v, 'invisible'), 'nil, t or invisible') },
  'org-agenda-skip-archived-trees': bool(true),
  'org-agenda-show-all-dates': bool(true),
  'org-agenda-show-future-repeats': { dflt: true, read: (v) => (sym(v, 'next') ? 'next' : flag(v)) },
  'org-agenda-prefer-last-repeat': { dflt: null, read: only((v) => nil(v) || yes(v) || strings(v), 'nil, t or a list of TODO states') },
  'org-agenda-entry-types': { dflt: null, read: (v) => { if (nil(v)) return null; if (!listOf(ENTRY_TYPES)(v)) throw new Error(`Expected a list of ${ENTRY_TYPES.join(' ')}`); return v.map((x) => x.sym); } },
  'org-agenda-include-deadlines': bool(true),
  'org-agenda-include-inactive-timestamps': bool(null),
  'org-agenda-timegrid-use-ampm': bool(null),
  'org-agenda-time-leading-zero': bool(null),
  'org-agenda-default-appointment-duration': { dflt: null, read: only((v) => nil(v) || int(v), 'nil or a number of minutes') },
  'org-agenda-scheduled-leaders': { dflt: null, read: only((v) => strings(v, 2), 'a list of two strings') },
  'org-agenda-deadline-leaders': { dflt: null, read: only((v) => strings(v, 3), 'a list of three strings') },
  'org-agenda-timerange-leaders': { dflt: null, read: only((v) => strings(v, 2), 'a list of two strings') },
  'org-agenda-inactive-leader': { dflt: '[', read: only((v) => typeof v === 'string', 'a string') },
  'org-agenda-format-date': { dflt: null, read: (v) => (sym(v, 'org-agenda-format-date-aligned') ? null : only((x) => typeof x === 'string', 'a string such as "%Y-%m-%d %a"')(v)) },
  'org-agenda-remove-tags': { dflt: null, read: only((v) => nil(v) || yes(v) || sym(v, 'prefix'), 'nil, t or prefix') },
  'org-agenda-hide-tags-regexp': { dflt: null, read: only((v) => nil(v) || typeof v === 'string', 'nil or a regexp') },
  'org-agenda-show-inherited-tags': { dflt: true, read: (v) => (sym(v, 'always') ? true : listOf(['agenda', 'todo', 'search'])(v) ? v.map((x) => x.sym) : flag(v)) },
  'org-agenda-todo-keyword-format': { dflt: '%-1s', read: only((v) => typeof v === 'string', 'a format such as "%-1s"') },
  'org-agenda-max-entries': limit,
  'org-agenda-max-todos': limit,
  'org-agenda-max-tags': limit,
  'org-agenda-max-effort': limit,
  'org-tags-match-list-sublevels': { dflt: true, read: (v) => (sym(v, 'indented') ? 'indented' : flag(v)) },
  'org-agenda-start-on-weekday': { dflt: 1, read: only((v) => nil(v) || (int(v) && v >= 0 && v < 7), 'nil or a day from 0 (Sunday) to 6') },
  'org-agenda-start-day': { dflt: null, read: only((v) => nil(v) || typeof v === 'string', 'nil or a date such as "+2d"') },
  'org-agenda-span': { dflt: 'week', read: only((v) => (int(v) && v > 0) || sym(v, 'day', 'week', 'fortnight', 'month', 'year'), 'day, week, fortnight, month, year or a number of days') },
  'org-agenda-todo-list-sublevels': bool(true),
  'org-agenda-todo-ignore-scheduled': ignore(),
  'org-agenda-todo-ignore-deadlines': ignore('near', 'far'),
  'org-agenda-todo-ignore-timestamp': ignore(),
  'org-agenda-todo-ignore-with-date': bool(null),
  'org-agenda-tags-todo-honor-ignore-options': bool(null),
  'org-agenda-start-with-entry-text-mode': bool(null),
  'org-agenda-start-with-follow-mode': bool(null),
  'org-agenda-sticky': bool(null),
  'org-agenda-entry-text-maxlines': { dflt: 5, read: only((v) => int(v) && v > 0, 'a number of lines') },
  'org-agenda-start-with-log-mode': { dflt: null, read: (v) => (sym(v, 'only', 'clockcheck') ? v.sym : Array.isArray(v) ? logItems(v) : flag(v)) },
  'org-agenda-log-mode-items': { dflt: ['closed', 'clock'], read: (v) => logItems(v) },
  'org-agenda-log-mode-add-notes': bool(true),
  'org-agenda-start-with-clockreport-mode': bool(null),
  'org-agenda-clockreport-parameter-plist': { dflt: '(:link t :maxlevel 2)', read: (v) => { if (!Array.isArray(v) || v.length % 2 || v.some((x, i) => i % 2 === 0 && !(isSym(x) && x.sym[0] === ':'))) throw new Error('Expected a list such as (:link t :maxlevel 2)'); return `(${v.map(word).join(' ')})`; } },
});
function logItems(v) { if (nil(v)) return []; if (!listOf(LOG_ITEMS)(v)) throw new Error('Expected a list of closed, clock and state'); return v.map((x) => x.sym); }

/** One variable's value from its Lisp value; an error names what it takes. */
export const readRule = (name, value) => RULES[name].read(plain(value && value.quote !== undefined ? value.quote : value));
/** Whole numbers come from the reader as BigInt; the rules count in plain numbers. */
function plain(v) {
  if (typeof v === 'bigint') return Number(v);
  if (!Array.isArray(v)) return v;
  const out = v.map(plain);
  if (v.tail !== undefined) out.tail = plain(v.tail);
  return out;
}

/**
 * The rules in force. `get(name)` gives a variable's value as Lisp text, or nothing for its default.
 * @returns {Record<string, any>} every variable of RULES with a value
 */
export function agendaRules(get = () => null) {
  const out = {};
  for (const [name, { dflt }] of Object.entries(RULES)) {
    const text = get(name);
    out[name] = text === undefined || text === null || text === '' ? dflt : readRule(name, readForms(text, { integers: true })[0]);
  }
  return out;
}
export const DEFAULT_RULES = Object.freeze(agendaRules());

const pad2 = (n) => String(n).padStart(2, '0');
/** A time of day (HH:MM) as the agenda writes it: 24 hours or am and pm; `zero` gives a one-digit hour a leading zero. */
export function clockOf(time, rules) {
  const [h, m] = time.split(':');
  const n = Number(h);
  const ampm = rules['org-agenda-timegrid-use-ampm'];
  const hour = ampm ? ((n + 11) % 12) + 1 : n;
  return `${rules['org-agenda-time-leading-zero'] ? pad2(hour) : hour}:${m}${ampm ? (n < 12 ? 'am' : 'pm') : ''}`;
}
/** The time column of an entry: a range, or the start with dots after it. The start is set right in the five columns of 00:00. */
export function timeText({ time, until }, rules, fill = '......') {
  const at = clockOf(time, rules);
  const start = `${' '.repeat(Math.max(0, 5 - at.replace(/[ap]m$/, '').length))}${at}`;
  // with am and pm the text is wider than its column, and a space follows it
  return `${until ? `${start}-${clockOf(until, rules)}` : `${start}${fill}`}${rules['org-agenda-timegrid-use-ampm'] ? ' ' : ''}`;
}
/** The end that org-agenda-default-appointment-duration gives an entry with a start only. */
export function withDuration(st, rules) {
  const n = rules['org-agenda-default-appointment-duration'];
  if (!n || !st.time || st.until) return st;
  const [h, m] = st.time.split(':').map(Number);
  const end = (h * 60 + m + n) % 1440;
  return { ...st, until: `${pad2(Math.floor(end / 60))}:${pad2(end % 60)}` };
}

const count = (format, ...values) => { let i = 0; return format.replace(/%%|%(-?)(\d*)d/g, (all, left, width) => { if (all === '%%') return '%'; const s = String(values[i++] ?? ''); return left ? s.padEnd(Number(width)) : s.padStart(Number(width)); }); };
/** A label from a leader the person has set, or null to keep Org's own. `which` is the leader's place in its list. */
export function leader(rules, name, which, ...values) {
  const list = rules[name];
  return list ? count(list[which], ...values) : null;
}

/** The line of a day in org-agenda-format-date, or null for the usual one. `d` is a UTC date. */
export function dateText(d, rules) {
  const f = rules['org-agenda-format-date'];
  return f === null ? null : formatTime(f, new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/** Whether an entry of this kind (scheduled, deadline, stamp, range, sexp) is asked for by org-agenda-entry-types; a starred type wants a time of day. */
export function wantsKind(rules, kind, timed) {
  if (kind === 'deadline' && !rules['org-agenda-include-deadlines']) return false;
  const types = rules['org-agenda-entry-types'];
  if (!types) return true;
  const type = { scheduled: ':scheduled', deadline: ':deadline', sexp: ':sexp' }[kind] ?? ':timestamp';
  return types.includes(type) || (timed && types.includes(`${type}*`));
}

const limitFor = (rules, name, view) => { const v = rules[name]; return v !== null && typeof v === 'object' ? v[view] ?? null : v; };
/**
 * The rows left by org-agenda-max-entries, -max-todos and -max-tags. A positive number keeps the first so many rows that have the thing and drops
 * the rows without it, the time grid included; a negative one keeps the rows without it. `entryOf(row)` is the entry of a row, or null for a grid line.
 */
export function limited(rows, view, rules, entryOf) {
  let out = rows;
  for (const [name, has] of [['org-agenda-max-entries', () => true], ['org-agenda-max-todos', (e) => !!e.todo], ['org-agenda-max-tags', (e) => (e.tags?.length ?? 0) + (e.itags?.length ?? 0) > 0]]) {
    const n = limitFor(rules, name, view);
    if (n === null) continue;
    let left = Math.abs(n);
    out = out.filter((r) => { const e = entryOf(r); return e && has(e) ? left-- > 0 : n < 0; });
  }
  // org-agenda-max-effort counts the minutes of the rows in their order: a row that takes the sum past the number is left out, and so is one without an effort
  const most = limitFor(rules, 'org-agenda-max-effort', view);
  if (most !== null) { let sum = 0; out = out.filter((r) => { const e = entryOf(r); if (!e || e.effort === null || e.effort === undefined) return false; sum += e.effort; return sum <= Math.abs(most); }); }
  return out;
}

/** The start of the agenda's days around `d`: the weekday org-agenda-start-on-weekday names, on or before it, or the day itself when that is nil. */
export function weekStart(d, rules) {
  const w = rules['org-agenda-start-on-weekday'];
  return w === null ? d : new Date(d.getTime() - ((d.getUTCDay() - w + 7) % 7) * 86400000);
}

/** Whether a date `days` from today (negative when past) is one an ignore option leaves out. */
const ignores = (option, days, warn) => {
  if (option === null) return false;
  if (typeof option === 'number') return option >= 0 ? days >= option : days <= option;
  return option === 'all' || (option === 'past' ? days <= 0 : option === 'future' ? days > 0 : option === 'far' ? days > warn : warn === null || days <= warn);
};
/** The org-agenda-todo-ignore-* options on one heading: `plan` holds its dates as numbers of days from today, or null. */
export function ignored(plan, rules) {
  if (rules['org-agenda-todo-ignore-with-date'] && (plan.scheduled !== null || plan.deadline !== null || plan.stamp !== null)) return true;
  return (plan.scheduled !== null && ignores(rules['org-agenda-todo-ignore-scheduled'], plan.scheduled, null))
    || (plan.deadline !== null && ignores(rules['org-agenda-todo-ignore-deadlines'], plan.deadline, plan.warn))
    || (plan.stamp !== null && ignores(rules['org-agenda-todo-ignore-timestamp'], plan.stamp, null));
}

/** The tags an entry shows, own and inherited, after org-agenda-remove-tags, -hide-tags-regexp and -show-inherited-tags. */
export function shownTags(e, view, rules, tagInPrefix) {
  const gone = rules['org-agenda-remove-tags'];
  if (gone === true || (gone === 'prefix' && tagInPrefix)) return { tags: [], inherited: [] };
  const re = rules['org-agenda-hide-tags-regexp'] ? emacsRegexp(rules['org-agenda-hide-tags-regexp'], true) : null;
  const keep = (t) => { if (!re) return true; re.lastIndex = 0; return !re.test(t); };
  const show = rules['org-agenda-show-inherited-tags'];
  const from = show === true || (Array.isArray(show) && show.includes(view)) ? (e.itags ?? []).filter((t) => !e.tags.includes(t)) : [];
  return { tags: e.tags.filter(keep), inherited: from.filter(keep) };
}

/** Those tags as Emacs writes them: the inherited ones first, :work::home: with the heading's own and :work:: without. */
export const tagsText = ({ tags, inherited }) => (tags.length || inherited.length ? `${inherited.length ? `:${inherited.join(':')}:` : ''}${tags.length ? `:${tags.join(':')}:` : ':'}` : '');

/** The TODO keyword of an entry in org-agenda-todo-keyword-format; nothing when that comes out empty. */
export function keywordText(keyword, rules) {
  return rules['org-agenda-todo-keyword-format'].replace(/%(-?)(\d*)s/g, (_, left, width) => (left ? keyword.padEnd(Number(width)) : keyword.padStart(Number(width))));
}
