// The agenda: the dated entries of some files laid out by day, the global TODO list, a tags view and a search view.
// The text it makes is what Emacs's agenda buffers hold (the layout is checked against recorded Emacs 30.1 results); the entries behind
// the text carry the file, the line and the parts, so a screen can draw them as rows. No DOM here.
// Written from the Org manual's description and observed Emacs results; no Emacs or Org source was read.

import { lispSkip } from './agenda-skip.js';
import { prioRank } from './priority.js';
import { emacsRegexp } from './regexp.js';
import { sortItems, usesDefault, keysFor } from './agenda-sort.js';
import { DEFAULT_GRID, DEFAULT_NOW } from './timegrid.js';
import { HABIT_DEFAULTS, parseHabit, habitGraph, habitAdjust, withGraph } from './habit.js';
import { analyze } from './outline.js';
import { fileCategory as fileCategoryOf } from './setupfile.js';
import { splitLines } from './parse.js';
import { propertiesOf } from './properties.js';
import { matcher } from './sparse.js';
import { effortMinutes } from './effort.js';
import { tagsOf as inheritedTagsOf } from './inherit.js';
import { keeps } from './agenda-filter.js';
import { agendaLines, diaryEntries, hooks, ev } from './diary.js';
import { readForms } from './lisp-read.js';
import { anniversaries, parseContacts } from './contacts.js';
import { holidaysOf } from './holidays.js';
import { DEFAULT_FORMATS, formatPrefix, iconFor } from './prefix.js';
import { DEFAULT_RULES, timeText, withDuration, leader, dateText, wantsKind, limited, ignored, shownTags, tagsText, keywordText } from './agenda-rules.js';
import { logEntries } from './agenda-log.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAY = 86400000;
const two = (n) => String(n).padStart(2, '0');
const utc = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
const addDays = (d, n) => new Date(d.getTime() + n * DAY);
const key = (d) => d.getTime();
const diffDays = (a, b) => Math.round((a.getTime() - b.getTime()) / DAY);

/** The ISO week number of a date. */
export function weekOf(d) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / DAY + 1) / 7);
}

/**
 * The ranges on a line, from the left: { text, index, a, b, active, lead }. Emacs looks for a timestamp and then for the next one that is joined to another by `--`, so
 * that <a> or [b]--[c] is one range from a to c; it is inactive and takes a with it (conformance 0.1.260, 0.1.261). `lead` is true when it begins with an inactive one.
 */
const RANGES = /[<[]\d{4}-\d\d-\d\d[^\n]*?[>\]]--([<[]\d{4}-\d\d-\d\d[^\n]*?[>\]])/g;
function rangesOf(line) {
  return [...line.matchAll(RANGES)].map((m) => {
    const first = new RegExp(STAMP.source).exec(m[0]);
    const a = parseStamp(first?.[0] ?? ''), b = parseStamp(m[1]);
    return { text: m[0], index: m.index, from: first?.[0] ?? '', to: m[1], a, b, active: !!a?.active && !!b?.active && m[0] === `${first[0]}--${m[1]}`, lead: !!a && !a.active };
  });
}
const STAMP = /([<[])(\d{4})-(\d\d)-(\d\d)(?: [^\s\d>\]+.-][^\s>\]]*)?(?: (\d{1,2}):(\d\d)(?:-(\d{1,2}):(\d\d))?)?(?: ((?:\+\+|\.\+|\+)(\d+)([hdwmy])))?[^>\]]*([>\]])/g;
const PLAN = /(SCHEDULED|DEADLINE|CLOSED):\s*([<[][^>\]]*[>\]])/g;

const parseStamp = (s) => {
  const m = new RegExp(STAMP.source).exec(s);
  if (!m) return null;
  return { active: m[1] === '<', date: utc(+m[2], +m[3], +m[4]), time: m[5] !== undefined ? `${two(+m[5])}:${m[6]}` : null, until: m[7] !== undefined ? `${two(+m[7])}:${m[8]}` : null,
    repeat: m[9] ? { n: +m[10], unit: m[11], kind: m[9].replace(/\d.*/, '') } : null, delay: delayDays(s), warn: warnPeriod(s) };
};

/** The days of a delay (`--2d`) in a scheduling stamp: the task does not show before its date plus the delay. */
const periodDays = (m) => (m ? Number(m[1]) * { h: 0, d: 1, w: 7, m: 30, y: 365 }[m[2]] : 0);
const delayDays = (s) => periodDays(/\s--(\d+)([hdwmy])/.exec(s));
/** The warning period of a deadline (`-3d`), or null when it has none and the default applies. */
const warnPeriod = (s) => { const m = /\s-(\d+)([hdwmy])/.exec(s); return m ? periodDays(m) : null; };

const step = (d, r, k) => {
  const y = d.getUTCFullYear(), mo = d.getUTCMonth() + 1, da = d.getUTCDate();
  const n = r.n * k;
  return r.unit === 'd' ? addDays(d, n) : r.unit === 'w' ? addDays(d, 7 * n) : r.unit === 'm' ? utc(y, mo + n, da) : r.unit === 'y' ? utc(y + n, mo, da) : d;
};

/** The dates of a stamp that fall in [from, to]: its own, and with a repeater every repeat. */
function occurrences(st, from, to, since = null) {
  const out = [];
  if (!st.repeat || st.repeat.unit === 'h') { if (st.date >= from && st.date <= to) out.push(st.date); return out; }
  // Before `since` (today) only the day of the stamp itself shows, not its repeats.
  for (let k = 0; k < 4000; k++) { const d = step(st.date, st.repeat, k); if (d > to) break; if (d >= from && (!since || d >= since || k === 0)) out.push(d); }
  return out;
}

/** The <%%(sexp)> timestamps of a line: the sexp's source, what follows it inside the brackets (a time), and where it sits. */
function sexpStamps(text) {
  const out = [];
  for (let at = text.indexOf('<%%('); at >= 0; at = text.indexOf('<%%(', at + 1)) {
    let depth = 0; let str = false; let end = -1;
    for (let k = at + 3; k < text.length; k++) {
      const c = text[k];
      if (str) { if (c === '\\') k++; else if (c === '"') str = false; continue; }
      if (c === '"') str = true; else if (c === '(') depth++; else if (c === ')' && --depth === 0) { end = k; break; }
    }
    if (end < 0) break;
    const close = text.indexOf('>', end);
    if (close < 0) break;
    out.push({ sexp: text.slice(at + 3, end + 1), rest: text.slice(end + 1, close), start: at, end: close + 1 });
  }
  return out;
}

const KIND_RANK = { scheduled: 0, deadline: 1, range: 1.5, stamp: 2 };
/** Priority letters count down from the lowest (C): A is 3, B 2, C 1, and a letter past the lowest is below it. */
/** How late an entry is for the sort. A scheduled entry counts a day more than it is late, so it comes before an overdue deadline, which in turn comes before anything due today. */
const urgency = (e) => (e.kind === 'scheduled' ? e.late + 1 : e.kind === 'deadline' && e.late > 0 ? e.late / (e.late + 1) : e.late);
const prioOf = (e) => prioRank(e.priority);

/** org-agenda-skip-function-global as a function of a heading, or null. */
const globalSkip = (rules, tags = false) => (rules['org-agenda-skip-function-global'] ? lispSkip(rules['org-agenda-skip-function-global'], { value: true, fold: tags }) : null);

/** Every heading of every file as the pieces the views use. */
function headings(files, archived = false, skip = null, want = () => true, rules = DEFAULT_RULES, tags = false) {
  const everywhere = globalSkip(rules, tags);
  const comments = !rules['org-agenda-skip-comment-trees'];
  const out = [];
  files.forEach((f, fi) => {
    let skipUntil = 0; // org-agenda-skip-function: a skipped subtree ends here
    const a = analyze(f.text);
    const lines = splitLines(f.text);
    // A :CATEGORY: property on the heading or an ancestor wins over the file's #+CATEGORY: line, which wins over its name.
    const fileCategory = fileCategoryOf(f.text) ?? f.category;
    const categoryOf = (h) => { for (let x = h; x; x = x.parent) { const p = propertiesOf(f.text, x.line, lines).find(([n]) => n.toUpperCase() === 'CATEGORY'); if (p) return p[1]; } return fileCategory; };
    for (const h of a.heads) {
      // Commented trees and archived trees (a heading with the ARCHIVE tag, or below one) are left out of every view, except when `archived` (org-agenda-archives-mode) asks for them.
      let skipped = false;
      for (let x = h; x; x = x.parent) if ((x.comment && !comments) || (!archived && (x.tags?.includes('ARCHIVE') || x.fileTags?.includes('ARCHIVE')))) skipped = true;
      if (skipped || h.line < skipUntil || (f.within && (h.line < f.within.from || h.line >= f.within.to))) continue; // org-agenda-set-restriction-lock
      const own = [];
      for (let i = h.line + 1; i < h.bodyEnd; i++) own.push(lines[i].text);
      const hd = { file: fi, category: categoryOf(h), line: h.line, h: h.comment ? Object.assign(Object.create(h), { title: `COMMENT ${h.title}`.trimEnd() }) : h, a, own, text: f.text, lines, order: out.length, name: f.name };
      const asked = (everywhere || skip) && want(hd);
      const what = (asked && everywhere ? everywhere(hd) : null) ?? (asked && skip ? skip(hd) : null);
      if (what === 'subtree') skipUntil = h.end; else if (typeof what === 'number') skipUntil = what;
      if (what) continue;
      out.push(hd);
    }
  });
  return out;
}

const done = (hd) => hd.h.todo && hd.a.todo.done.includes(hd.h.todo);

/** The first time of day written in a headline (10:30, 14:00-15:30, 9am), with the text around it, or null. */
const HEAD_TIME = /(^|\s)(\d{1,2})(?::(\d\d))?([ap]m)?(?:-(\d{1,2})(?::(\d\d))?([ap]m)?)?(?=\s|$)/gi;
function timeInTitle(title) {
  const at = (h, m, half) => { const n = half ? (Number(h) % 12) + (/^p/i.test(half) ? 12 : 0) : Number(h); return n < 24 && Number(m ?? 0) < 60 ? `${two(n)}:${m ?? '00'}` : null; };
  for (const m of title.matchAll(HEAD_TIME)) {
    if (m[3] === undefined && !m[4]) continue; // a bare number is no time
    if (m[5] !== undefined && m[6] === undefined && !m[7]) continue;
    const time = at(m[2], m[3], m[4]);
    const until = m[5] !== undefined ? at(m[5], m[6], m[7]) : null;
    if (time) return { time, until, start: m.index === 0 && m[1] === '', without: `${title.slice(0, m.index)}${m[1]}${title.slice(m.index + m[0].length).replace(/^\s/, '')}` };
  }
  return null;
}

/** The lines of a day: its timed entries with the time grid among them (a grid line comes after an Org entry of the same time and before a diary entry), then the untimed ones. */
/** The rank of each TODO keyword for todo-state sorting: the finished states first, each group in the order of the files taken last to first. */
const todoRanks = (files) => {
  const words = []; const finished = new Set();
  for (const f of [...files].reverse()) {
    const a = analyze(f.text);
    for (const w of [...a.todo.open, ...a.todo.done]) if (!words.includes(w)) words.push(w);
    a.todo.done.forEach((w) => finished.add(w));
  }
  const ranks = new Map();
  words.filter((w) => finished.has(w)).forEach((w, i) => ranks.set(w, i - 1000));
  words.filter((w) => !finished.has(w)).forEach((w, i) => ranks.set(w, i));
  return ranks;
};
const gridMarks = (now, prefix, grid = DEFAULT_GRID, nowText = DEFAULT_NOW, entries = [], rules = DEFAULT_RULES) => {
  const row = (time, text) => `${formatPrefix(prefix.formats.agenda, { time: timeText({ time }, rules, grid.fill), icon: iconFor(prefix.icons, '') ? ' ' : '' })}${text}`;
  const taken = grid.flags.has('remove-match') ? new Set(entries.map((e) => e.time).filter(Boolean)) : new Set();
  return [...grid.times.filter((time) => !taken.has(time)).map((time) => ({ grid: true, time, text: row(time, grid.line) })), ...(now ? [{ grid: true, time: now, text: row(now, nowText) }] : [])];
};
/** The entries of a day as they were gathered: file by file (a diary entry after them all), the deadlines of a file first, then its scheduled entries, then the rest. */
const gatherOrder = (list) => list.map((e, i) => ({ e, i })).sort((a, b) => {
  const rank = (e) => (e.file < 0 ? Infinity : e.file);
  const kind = (e) => (e.kind === 'deadline' ? 0 : e.kind === 'scheduled' ? 1 : 2);
  return rank(a.e) - rank(b.e) || kind(a.e) - kind(b.e) || a.i - b.i;
}).map((x) => x.e);
const gridLines = (entries, now, prefix, grid, nowText, gridFirst, rules) => {
  const timed = entries.filter((e) => e.time && !e.habit); // a habit goes after the others, timed or not
  const marks = gridMarks(now, prefix, grid, nowText, entries, rules);
  const rows = [...timed.map((e) => ({ entry: e, time: e.time, rank: e.diary ? 1 : 0 })), ...marks.map((m) => ({ ...m, rank: gridFirst ? -1 : 0.5 }))]
    .sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : a.rank - b.rank));
  return [...rows, ...entries.filter((e) => !e.time || e.habit).map((e) => ({ entry: e }))];
};

const NO_PREFIX = { formats: DEFAULT_FORMATS, icons: [] };

/** One line of an agenda buffer: the prefix of the view's format (the default has two spaces, the category and a colon padded to 12, the time, the label), the headline, the tags at the right. */
export const entryText = (e, view, prefix = NO_PREFIX, forSort = false) => entryLine(e, view, prefix, forSort).line;
/** The same line with `at`, the place in it where the keyword or the title starts. */
export function entryLine(e, view, prefix = NO_PREFIX, forSort = false) {
  const agenda = view === 'agenda';
  // The time of day written in a heading leaves its text only when the prefix shows the time (a %t field).
  const timeShown = /%\??[-+0-9.]*[ .;,:!?=|/<>]?t/.test(prefix.formats[view]);
  const rules = prefix.rules ?? DEFAULT_RULES;
  const head = [e.todo ? keywordText(e.todo, rules) : null, e.priority ? `[#${e.priority}]` : null, e.fullTitle && !timeShown ? e.fullTitle : e.title].filter(Boolean).join(' ');
  const left = `${formatPrefix(prefix.formats[view], {
    category: e.category, icon: iconFor(prefix.icons, e.category) ? ' ' : '', time: agenda ? e.clock : '', label: agenda ? e.label : '', exact: e.exact,
    level: e.level, effort: view === 'search' ? '' : e.effortText, crumbs: e.crumbs, tag: e.itags?.at(-1),
  })}${e.dots ?? ''}${head}`;
  const withTags = (line) => ({ line: e.graph && agenda ? withGraph(line, e.graph, e.graphColumn) : line, at: left.length - head.length });
  const { tags: own, inherited } = shownTags(e, view, rules, /%\??[-+0-9.]*[ .;,:!?=|/<>]?T/.test(prefix.formats[view])); // the inherited tags come first: :work::home: with the heading's own, :work:: without
  if (!own.length && !inherited.length) return withTags(left);
  const tags = tagsText({ tags: own, inherited });
  // Links show as their description (or their target), so that is the width the tags column is aligned by.
  const shown = left.replace(/\[\[[^\]]*\]\[([^\]]*)\]\]/g, '$1').replace(/\[\[([^\]]*)\]\]/g, '$1').length;
  // The line a user-defined sort function gets has its tags 49 columns after its prefix, whatever the tags column is (conformance round 175).
  // org-agenda-tags-column: a negative number is the column the tags end at, a positive one the column they start at (conformance round 175)
  const col = prefix.tagsColumn ?? -79;
  const width = forSort ? left.length - head.length + 49 : col < 0 ? -col : col + tags.length;
  return withTags(shown + tags.length + 1 > width && (forSort || col < 0 || shown + 1 > col) ? `${left} ${tags}` : `${left}${' '.repeat(width - shown - tags.length)}${tags}`);
}

const crumbsOf = (h) => { const out = []; for (let x = h.parent; x; x = x.parent) out.unshift(`${x.title}->`); return out.join(''); };
const inheritedTags = (h) => inheritedTagsOf(h);
/** The dates of a heading's SCHEDULED and DEADLINE, its first plain active timestamp and its first inactive one (Dates, or null). */
function planDates(hd) {
  if (hd.plan) return hd.plan;
  const out = { sched: null, deadline: null, stampDate: null, inactive: null, warn: null };
  const plan = hd.own.length && /^\s*(?:CLOSED|DEADLINE|SCHEDULED):/.test(hd.own[0]) ? hd.own[0] : '';
  for (const m of plan.matchAll(PLAN)) {
    const st = parseStamp(m[2]);
    if (st?.active && m[1] === 'SCHEDULED') out.sched = st.date; else if (st?.active && m[1] === 'DEADLINE') { out.deadline = st.date; out.warn = st.warn; }
  }
  for (const text of [hd.h.title, ...hd.own.slice(plan ? 1 : 0)]) {
    for (const m of text.matchAll(STAMP)) {
      const st = parseStamp(m[0]);
      if (st?.active && !out.stampDate) out.stampDate = st.date;
      else if (st && !st.active && !out.inactive) out.inactive = st.date;
    }
  }
  hd.plan = out;
  return out;
}

/**
 * org-agenda-skip-function as the manual gives it: (org-agenda-skip-entry-if CONDITION...) skips the entry itself, (org-agenda-skip-subtree-if CONDITION...) the entry and
 * everything below it, when any condition holds. A condition is todo, nottodo (alone, or with done, any or a list of keywords), scheduled, notscheduled, deadline,
 * notdeadline, regexp or notregexp (with a regexp; the tags views ignore case, the agenda and the TODO list match it). Returns a function of a heading: 'entry', 'subtree' or null.
 */
export function skipFunction(which, conditions, fold = true) {
  const region = (hd) => hd.lines.slice(hd.line, which === 'subtree' ? hd.h.end : hd.h.bodyEnd).map((l) => l.text).join('\n');
  const has = (re) => (hd) => re.test(region(hd));
  const tests = conditions.map(({ kind, arg }) => {
    const keyword = (h, hd) => {
      const kw = h.todo;
      if (!kw) return false;
      if (arg === undefined) return false;
      if (arg === 'todo' || arg === 'done') return hd.a.todo.done.includes(kw) === (arg === 'done');
      if (arg === 'any') return true;
      return arg.includes(kw);
    };
    // of a subtree, every heading in it counts, as the region Emacs searches (0.1.250 sk-05)
    const todo = (hd) => (which === 'subtree' ? hd.a.heads.filter((h) => h.line >= hd.line && h.line < hd.h.end) : [hd.h]).some((h) => keyword(h, hd));
    if (kind === 'todo') return todo;
    if (kind === 'nottodo') return (hd) => !todo(hd);
    const re = { scheduled: /SCHEDULED:[ \t]*[<[]/, deadline: /DEADLINE:[ \t]*[<[]/, timestamp: /[<[]\d{4}-\d\d-\d\d/ }[kind.replace(/^not/, '')];
    if (re) return kind.startsWith('not') ? (hd) => !has(re)(hd) : has(re);
    const rx = emacsRegexp(arg, fold);
    const found = (hd) => { rx.lastIndex = 0; return rx.test(region(hd)); };
    return kind === 'regexp' ? found : (hd) => !found(hd);
  });
  return (hd) => (tests.some((t) => t(hd)) ? which : null);
}

/** The top-level heading an entry is under (itself when it is one): the line and the title. */
const topOf = (h) => { let x = h; while (x.parent) x = x.parent; return { line: x.line, title: x.title }; };
const base = (hd) => ({ ...planDates(hd), todoRank: hd.h.todo ? (hd.a.todo.done.includes(hd.h.todo) ? -1 : hd.a.todo.open.includes(hd.h.todo) ? hd.a.todo.open.indexOf(hd.h.todo) : null) : null, file: hd.file, line: hd.line, category: hd.category, todo: hd.h.todo, priority: hd.h.priority, title: hd.h.title, tags: hd.h.tags, done: done(hd),
  itags: inheritedTags(hd.h), top: topOf(hd.h), level: hd.h.level, crumbs: crumbsOf(hd.h),
  habit: propertiesOf(hd.text, hd.line, hd.lines).some(([n, v]) => n.toUpperCase() === 'STYLE' && v.trim().toLowerCase() === 'habit'),
  habitSpec: () => ({ title: hd.h.title, style: 'habit', scheduled: planDates(hd).sched, schedText: /SCHEDULED:\s*(<[^>]*>)/.exec(hd.own[0] ?? '')?.[1] ?? '', body: hd.own, done: hd.a.todo.done }),
  effortText: propertiesOf(hd.text, hd.line, hd.lines).find(([n]) => n.toUpperCase() === 'EFFORT')?.[1] ?? '', effort: effortMinutes(propertiesOf(hd.text, hd.line, hd.lines).find(([n]) => n.toUpperCase() === 'EFFORT')?.[1]),
  text: [hd.h.todo, hd.h.priority ? `[#${hd.h.priority}]` : null, hd.h.title].filter(Boolean).join(' ') });

/** The lines of an entry whose timestamps count: not those of comments and of blocks that hold code or examples (conformance 0.1.260). */
function placesOf(lines) {
  let block = null;
  return lines.map((l) => {
    if (block !== null) { if (new RegExp(`^[ \\t]*#\\+end_${block}[ \\t]*$`, 'i').test(l)) block = null; return 'block'; }
    const m = /^[ \t]*#\+begin_(example|src|export|comment)\b/i.exec(l);
    if (m && lines.some((x) => new RegExp(`^[ \\t]*#\\+end_${m[1]}[ \\t]*$`, 'i').test(x))) { [, block] = m; return 'block'; }
    return /^[ \t]*#(?:[ \t]|$)/.test(l) ? 'comment' : 'text';
  });
}
const titled = (hd, title) => { const b = base(hd); return { ...b, title, text: [hd.h.todo, hd.h.priority ? `[#${hd.h.priority}]` : null, title].filter(Boolean).join(' ') }; };

/**
 * The agenda for a span of days.
 * @param {{ category: string, text: string }[]} files
 * @param {{ start: Date, span: 'day'|'week'|'fortnight'|'month'|'year'|number, today: Date, warn?: number, now?: string }} o dates are UTC dates
 */
export function agenda(files, { start, span, today, rules = DEFAULT_RULES, log = null, now = null, timeGrid = true, habits: habitsOpt = false, grid: gridSpec = DEFAULT_GRID, nowShown = true, nowText = DEFAULT_NOW, filter = null, diary = null, holidays = null, contacts = null, prefix = NO_PREFIX, sorting = null, archived = !rules['org-agenda-skip-archived-trees'], skip = null }) {
  const hab = habitsOpt ? { ...HABIT_DEFAULTS, ...(habitsOpt === true ? {} : habitsOpt) } : null;
  let from = start;
  let days = typeof span === 'number' ? span : { day: 1, week: 7, fortnight: 14 }[span];
  // A month or a year starts on the given day and runs for as many days as that month or year has.
  if (span === 'month') days = Math.round((utc(start.getUTCFullYear(), start.getUTCMonth() + 2, 1) - utc(start.getUTCFullYear(), start.getUTCMonth() + 1, 1)) / DAY);
  if (span === 'year') days = Math.round((utc(start.getUTCFullYear() + 1, 1, 1) - utc(start.getUTCFullYear(), 1, 1)) / DAY);
  const to = addDays(from, days - 1);
  const todayIn = today >= from && today <= to;
  const byDay = new Map();
  for (let i = 0; i < days; i++) byDay.set(key(addDays(from, i)), []);
  // An entry goes in when its type is asked for (org-agenda-entry-types); log mode's `only` leaves every other entry out.
  const logOnly = !!log?.only;
  const put = (d, e) => { if (!logOnly && (e.file < 0 || wantsKind(rules, e.kind, !!e.time))) byDay.get(key(d))?.push({ ts: d, ...e }); };
  const timeLabel = (st) => timeText(st, rules);
  const lasting = (st) => withDuration(st, rules);
  const labelled = (label, name, which, ...values) => { const own = leader(rules, name, which, ...values); return own === null ? { label } : { label: own, exact: 'raw' }; };
  const warnDays = rules['org-deadline-warning-days'];
  const future = rules['org-agenda-show-future-repeats'];
  /** The days of a stamp in the span, without the repeats after today that org-agenda-show-future-repeats leaves out. */
  const daysOf = (st, since = null) => {
    const all = occurrences(st, from, to, since);
    if (future === true || !st.repeat) return all;
    const next = future === 'next' ? occurrences(st, addDays(today, 1), addDays(today, 3660), null)[0] : null;
    return all.filter((d) => d <= today || key(d) === key(st.date) || (next && key(d) === key(next)));
  };
  /** org-agenda-prefer-last-repeat: a repeating stamp counts from its last repeat up to today. */
  const latest = (hd, st) => {
    const prefer = rules['org-agenda-prefer-last-repeat'];
    if (!st.repeat || st.date >= today || done(hd) || !prefer || (Array.isArray(prefer) && !prefer.includes(hd.h.todo))) return st;
    return { ...st, date: occurrences(st, st.date, today).at(-1) ?? st.date };
  };
  /** The inactive timestamps of a heading (org-agenda-include-inactive-timestamps): each on its day, a clock line as the range it is. */
  const inactive = (hd, at) => {
    for (const line of [hd.h.title, ...hd.own.slice(at).filter((l) => !/^[ \t]*#(?:[ \t]|$)/.test(l))]) {
      let text = line; // the ranges of more days, and those that begin with an active timestamp, are not here
      if (!/^\s*CLOCK:/.test(line)) for (const r of rangesOf(line)) if (!r.lead || (r.b && key(r.a.date) !== key(r.b.date))) text = text.replace(r.text, ' '.repeat(r.text.length));
      const stamps = [...text.matchAll(STAMP)].map((m) => ({ m, st: parseStamp(m[0]) })).filter((x) => x.st && !x.st.active);
      for (let i = 0; i < stamps.length; i++) {
        const { m, st } = stamps[i];
        const next = stamps[i + 1];
        const range = next && text.slice(m.index + m[0].length, next.m.index) === '--' ? next.st : null;
        const until = range && key(range.date) === key(st.date) ? range.time : st.until;
        put(st.date, { ...base(hd), ...(hd.h.title.includes('<') ? titled(hd, hd.h.title.replace(new RegExp(STAMP.source, 'g'), (s) => (s[0] === '<' ? '' : s))) : {}), kind: 'stamp', label: rules['org-agenda-inactive-leader'], exact: 'raw', clock: st.time ? timeLabel(lasting({ ...st, until })) : '', late: 0, time: st.time });
        if (range) i++;
      }
    }
  };
  // Lisp of the user's own runs at the line that puts the entry in the agenda, once for each kind of line
  const asks = [globalSkip(rules), skip?.lisp ? skip : null].filter(Boolean);
  const plain = asks.length ? { ...rules, 'org-agenda-skip-function-global': null } : rules;
  const left = (hd, kind, line) => asks.some((f) => f(hd, kind, line, Math.max(0, kind === 'stamp' ? hd.lines[line].text.search(/<(?:\d{4}-|%%)/) : 0)) !== null);
  const leftOut = (hd, kind) => {
    if (!asks.length) return false;
    if (kind !== 'stamp') return left(hd, kind, hd.line + 1);
    const from = hd.own.length && /^\s*(?:CLOSED|DEADLINE|SCHEDULED):/.test(hd.own[0]) ? 2 : 1;
    for (let l = hd.line; l < hd.h.bodyEnd; l = l === hd.line ? hd.line + from : l + 1) if (/<\d{4}-\d\d-\d\d|<%%\(/.test(hd.lines[l].text)) return left(hd, kind, l);
    return false;
  };
  const heads = headings(files, archived, skip?.lisp ? null : skip, (hd) => hd.own.some((l) => /<(?:[^>]*\d{4}-\d\d-\d\d|%%\()/.test(l)) || /<\d{4}-\d\d-\d\d/.test(hd.lines[hd.line].text), plain); // the function is asked at each heading that holds a date
  for (const hd of heads) {
    const plan = hd.own.length && /^\s*(?:CLOSED|DEADLINE|SCHEDULED):/.test(hd.own[0]) ? hd.own[0] : '';
    const planned = [...plan.matchAll(PLAN)].map((m) => ({ word: m[1], st: parseStamp(m[2]) })).filter((x) => x.st?.active);
    const first = (word) => planned.find((x) => x.word === word)?.st ?? null;
    const written = rules['org-agenda-search-headline-for-time'] ? timeInTitle(hd.h.title) : null;
    const gone = rules['org-agenda-remove-times-when-in-prefix'];
    const noStamps = (title) => title.replace(new RegExp(STAMP.source, 'g'), (m) => (m[0] === '<' ? '' : m));
    /** The time of a stamp, or else the one written in the headline, which then leaves the text (a timestamp in the headline leaves it as well). */
    const inHead = (st, own = true, range = true, plain = false) => { // `plain`: not of the planning line, whose entries keep a timestamp in the title (conformance 0.1.260)
      if (own && st.time) return { ...(plain && hd.h.title.includes('<') ? { ...titled(hd, noStamps(hd.h.title)), fullTitle: hd.h.title } : {}), clock: timeLabel(range ? lasting(st) : { ...st, until: null }), time: st.time };
      if (!written) return { clock: '', time: null };
      const cut = gone === true || (gone === 'beg' && written.start);
      return { ...(cut ? { ...titled(hd, written.without), fullTitle: hd.h.title } : {}), clock: timeLabel(range ? lasting({ time: written.time, until: written.until }) : { time: written.time, until: null }), time: written.time };
    };
    const dueOn = new Set(); // the days this heading's deadline shows on
    const putDue = (d, e) => { if (wantsKind(rules, 'deadline', !!e.time)) dueOn.add(key(d)); put(d, e); };
    for (const { word, st: given } of [...planned].sort((x, y) => (x.word === 'DEADLINE' ? 0 : 1) - (y.word === 'DEADLINE' ? 0 : 1))) {
      if (leftOut(hd, word)) continue;
      const st = latest(hd, given);
      if (word === 'SCHEDULED') {
        if (done(hd) && rules['org-agenda-skip-scheduled-if-done']) continue;
        // org-scheduled-delay-days counts when the stamp has no delay of its own, and a negative number of days even when it has one
        const days0 = rules['org-scheduled-delay-days'];
        const due = first('DEADLINE');
        const delay = due && rules['org-agenda-skip-scheduled-delay-if-deadline'] !== null ? 0 : days0 < 0 ? -days0 : st.delay || (st.repeat ? 0 : st.warn) || days0;
        const hidden = (d, sameDay) => { const r = rules['org-agenda-skip-scheduled-if-deadline-is-shown']; if (r === 'repeated-after-deadline') return !!(st.repeat && due && d > due.date); return !!r && !(r === 'not-today' && sameDay) && dueOn.has(key(d)); };
        // A task that was due before today shows again on today, counted in days late; each repeat also shows on its own day.
        const overdue = todayIn && st.date < today && !done(hd) && diffDays(today, st.date) >= delay;
        const late = diffDays(today, st.date);
        if (overdue && !hidden(today, false)) put(today, { ...base(hd), ts: st.date, kind: 'scheduled', ...labelled(`Sched.${String(late).padStart(2)}x:`, 'org-agenda-scheduled-leaders', 1, late), late });
        for (const d of daysOf(done(hd) ? { ...st, repeat: null } : st, today).filter((x) => !delay || (st.repeat && !done(hd) && x >= addDays(st.date, delay)))) {
          if (overdue && st.repeat && d.getTime() === today.getTime()) continue;
          const own = d.getTime() === st.date.getTime();
          if (hidden(d, own)) continue;
          put(d, { ...base(hd), kind: 'scheduled', ...labelled('Scheduled:', 'org-agenda-scheduled-leaders', 0), ...inHead(st), again: !!st.repeat && !own, late: st.repeat ? Math.max(0, diffDays(d, st.date)) : Math.max(0, diffDays(today, d)) });
        }
        // org-habit-show-all-today: a habit scheduled later shows on today as well
        if (hab?.allToday && base(hd).habit && todayIn && st.date > today && !done(hd)) put(today, { ...base(hd), kind: 'scheduled', ...labelled('Scheduled:', 'org-agenda-scheduled-leaders', 0), late: 0 });
      } else if (word === 'DEADLINE') {
        if (done(hd) && rules['org-agenda-skip-deadline-if-done']) continue;
        // a repeating deadline that is late is listed on today as late; the repeat that falls on today is not listed again
        for (const d of daysOf(done(hd) ? { ...st, repeat: null } : st, today).filter((x) => !(st.repeat && !done(hd) && todayIn && key(x) === key(today) && st.date < today))) putDue(d, { ...base(hd), kind: 'deadline', ...labelled('Deadline:', 'org-agenda-deadline-leaders', 0), ...inHead(st, true, false), late: 0 });
        if (todayIn && !done(hd)) {
          const ahead = diffDays(st.date, today);
          // the warning days: the stamp's own, else org-deadline-warning-days, which rules over both when it is 0 or negative
          let warn = warnDays <= 0 ? -warnDays : st.warn ?? warnDays;
          const early = rules['org-agenda-skip-deadline-prewarning-if-scheduled'];
          const sched = first('SCHEDULED');
          if (sched && early !== null) warn = typeof early === 'number' ? Math.min(warn, early) : early === true || sched.date > today ? 0 : warn;
          if (ahead > 0 && ahead <= warn) putDue(today, { ...base(hd), ts: st.date, kind: 'deadline', ...labelled(`In ${String(ahead).padStart(3)} d.:`, 'org-agenda-deadline-leaders', 1, ahead), late: -ahead });
          else if (ahead < 0) putDue(today, { ...base(hd), ts: st.date, kind: 'deadline', ...labelled(`${String(-ahead).padStart(2)} d. ago:`, 'org-agenda-deadline-leaders', 2, -ahead), late: -ahead });
        }
      }
    }
    if (rules['org-agenda-include-inactive-timestamps']) inactive(hd, plan ? 1 : 0);
    if (done(hd) && rules['org-agenda-skip-timestamp-if-done']) continue;
    if (leftOut(hd, 'stamp')) continue;
    const stamped = new Set(); // org-agenda-skip-additional-timestamps-same-entry: an entry shows once a day for its plain timestamps
    const another = (d) => !(rules['org-agenda-skip-additional-timestamps-same-entry'] && stamped.has(key(d))) && !!stamped.add(key(d));
    // A timestamp in the headline shows the heading on its day, with the stamp taken out of the text.
    const withInactive = rules['org-agenda-include-inactive-timestamps'];
    /** The days of a range that holds an inactive timestamp: with `lead` as the inactive ones show, else as a plain range. */
    const mixedDays = (r, whole) => {
      const total = diffDays(r.b.date, r.a.date) + 1;
      if (total < 1 || (total === 1 && r.lead)) return;
      for (let i = 0; i < total; i++) {
        const d = addDays(r.a.date, i);
        if (d < from || d > to) continue;
        const at = i === 0 && r.a.time ? r.a : i === total - 1 && r.b.time ? r.b : null;
        const own = total === 1 ? { label: '' } : labelled(`(${i + 1}/${total}):`, 'org-agenda-timerange-leaders', 1, i + 1, total);
        put(d, { ...(whole && at === r.a && !r.lead ? titled(hd, whole.replace(new RegExp(`${r.from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[ \\t]*`), '')) : base(hd)), kind: 'range', exact: true, ...own, ...(r.lead ? { label: `${rules['org-agenda-inactive-leader'].trimEnd()}${own.label}` } : {}), clock: at ? timeLabel(lasting(at)) : '', late: 0, time: at?.time ?? null });
      }
    };
    if (hd.h.title.includes('<') || (withInactive && hd.h.title.includes('['))) {
      let rest = hd.h.title;
      for (const r of rangesOf(hd.h.title)) { // a range of days: the first and the last day lose their own half of it
        const { a, b } = r;
        if (!r.active) { if (a && b) { rest = rest.replace(r.text, ' '.repeat(r.text.length)); if (withInactive) mixedDays(r, hd.h.title); } continue; }
        if (b.date <= a.date) continue;
        rest = rest.replace(r.text, ' '.repeat(r.text.length));
        const total = diffDays(b.date, a.date) + 1;
        for (let i = 0; i < total; i++) {
          const d = addDays(a.date, i);
          if (d < from || d > to) continue;
          const at = i === 0 && a.time ? a : i === total - 1 && b.time ? b : null;
          const title = at ? hd.h.title.replace(at === a ? r.from : r.to, '') : rules['org-agenda-remove-timeranges-from-blocks'] ? hd.h.title.replace(r.text, '') : hd.h.title;
          put(d, { ...titled(hd, title), kind: 'range', exact: true, ...labelled(`(${i + 1}/${total}):`, 'org-agenda-timerange-leaders', 1, i + 1, total), clock: at ? timeLabel({ ...at, until: null }) : '', late: 0, time: at?.time ?? null });
        }
      }
      for (const m of rest.matchAll(STAMP)) {
        const st = parseStamp(m[0]);
        if (!st || !st.active) continue;
        const bare = noStamps(st.time ? hd.h.title.replace(new RegExp(`${m[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[ \\t]*`), '') : hd.h.title);
        for (const d of daysOf(st)) if (another(d)) put(d, { ...titled(hd, bare), kind: 'stamp', label: '', clock: st.time ? timeLabel(lasting(st)) : '', late: 0, time: st.time });
      }
    }
    const body = hd.own.slice(plan ? 1 : 0);
    if (withInactive && plan) for (const r of rangesOf(plan)) if (!r.active && r.a && r.b) mixedDays(r, null);
    const where = placesOf(body);
    for (const [i, text] of body.entries()) {
      if (where[i] === 'comment') continue;
      // A range <a>--<b> shows on every day of it, numbered (n/total); the first day has the start time and the last the end time.
      let rest = text;
      for (const r of rangesOf(text)) {
        const { a, b } = r;
        rest = rest.replace(r.text, ' '.repeat(r.text.length));
        if (!r.active) { if (withInactive && a && b && !/^\s*CLOCK:/.test(text)) mixedDays(r, null); continue; } // an inactive range shows even from a block
        if (where[i] === 'block' || b.date < a.date) continue;
        const total = diffDays(b.date, a.date) + 1;
        if (total === 1 && a.time && b.time) { // one day with two times is a time range
          for (const d of daysOf(a)) put(d, { ...base(hd), kind: 'range', label: '', clock: timeLabel({ ...a, until: b.time }), late: 0, time: a.time });
          continue;
        }
        for (let i = 0; i < total; i++) {
          const d = addDays(a.date, i);
          if (d < from || d > to) continue;
          const at = i === 0 && a.time ? a : i === total - 1 && b.time ? b : null;
          put(d, { ...base(hd), kind: 'range', exact: true, ...labelled(`(${i + 1}/${total}):`, 'org-agenda-timerange-leaders', 1, i + 1, total), clock: at ? timeLabel({ ...at, until: null }) : '', late: 0, time: at?.time ?? null });
        }
      }
      if (where[i] === 'block') continue;
      for (const m of rest.matchAll(STAMP)) {
        const st = parseStamp(m[0]);
        if (!st || !st.active) continue;
        for (const d of daysOf(st)) if (another(d)) put(d, { ...base(hd), kind: 'stamp', label: '', late: 0, ...inHead(st, true, true, true) });
      }
    }
  }
  // Contacts: org-contacts-anniversaries in a diary or in an agenda file (an option: { texts, property, format })
  const book = contacts ? parseContacts(contacts.texts) : [];
  const born = new Set(); // the texts the contacts hook produced: those entries are birthdays
  const isBirthday = (t) => [...born].some((b) => t.includes(b));
  hooks['org-contacts-anniversaries'] = (args, date) => {
    const lines = anniversaries(book, date, { field: args[0] ?? contacts?.property ?? 'BIRTHDAY', ...(contacts?.format ? { format: contacts.format } : {}) });
    lines.forEach((l) => born.add(l));
    return { lines };
  };
  // Sexp lines (%%(...)) in the agenda files show on their day with the file's category, with no time or label
  files.forEach((f, i) => {
    if (!f.text.includes('%%(')) return;
    const every = headings(files, archived, null, () => true, plain).filter((x) => x.file === i);
    for (const e of diaryEntries(f.text, { y: from.getUTCFullYear(), m: from.getUTCMonth() + 1, d: from.getUTCDate() }, days, { sexpOnly: true })) {
      if (f.within && (e.line < f.within.from || e.line >= f.within.to)) continue;
      const hd = every.filter((x) => x.file === i && x.line < e.line).pop();
      if (hd && left(hd, 'sexp', e.line)) continue;
      for (const l of agendaLines(e.text)) put(utc(e.y, e.m, e.d), { file: i, line: e.line, category: hd?.category ?? f.category, todo: null, priority: null, title: l.text, tags: hd ? base(hd).tags : [], itags: hd ? base(hd).itags : [], effort: null, text: l.text, done: false, kind: 'sexp', label: '', clock: l.time ? timeLabel(l) : '', late: 0, time: l.time, quiet: e.quiet, birthday: isBirthday(l.text) });
    }
  });
  // <%%(sexp)> timestamps in a headline, a body line or after SCHEDULED/DEADLINE show the heading on each day the sexp holds.
  const sexpDays = (sexp) => {
    let form;
    try { form = readForms(sexp)[0]; } catch { return []; }
    const hits = [];
    for (let i = 0; i < days; i++) {
      const d = addDays(from, i);
      let r = null;
      try { r = ev(form, [d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCFullYear()]); } catch { r = null; }
      if (r !== null && r !== false && r !== undefined && !(Array.isArray(r) && !r.length)) hits.push(d);
    }
    return hits;
  };
  const clockOf = (rest) => {
    const m = /(\d{1,2}):(\d\d)(?:-(\d{1,2}):(\d\d))?/.exec(rest);
    return m ? { time: `${two(+m[1])}:${m[2]}`, until: m[3] !== undefined ? `${two(+m[3])}:${m[4]}` : null, text: m[0] } : null;
  };
  for (const hd of heads) {
    const plan = hd.own.length && /^\s*(?:CLOSED|DEADLINE|SCHEDULED):/.test(hd.own[0]) ? hd.own[0] : '';
    if (!asks.length || !hd.text.includes('<%%(')) { /* nothing to ask, or nothing to show */ } else if (sexpStamps(plan).length ? leftOut(hd, /DEADLINE:\s*<%%/.test(plan) ? 'DEADLINE' : 'SCHEDULED') : leftOut(hd, 'stamp')) continue;
    const head = sexpStamps(hd.h.title);
    let shown = hd.h.title;
    for (const st of [...head].reverse()) { const c = clockOf(st.rest); if (c) shown = shown.slice(0, st.start) + shown.slice(st.start, st.end).replace(c.text, '') + shown.slice(st.end); }
    shown = shown.replace(new RegExp(STAMP.source, 'g'), (m) => (m[0] === '<' ? '' : m));
    for (const st of head) {
      const c = clockOf(st.rest);
      for (const d of sexpDays(st.sexp)) put(d, { ...titled(hd, shown), kind: 'stamp', label: '', clock: c ? timeLabel(c) : '', late: 0, time: c?.time ?? null });
    }
    for (const st of sexpStamps(plan)) {
      const kw = /(SCHEDULED|DEADLINE):\s*$/.exec(plan.slice(0, st.start))?.[1];
      if (!kw) continue;
      const c = clockOf(st.rest);
      for (const d of sexpDays(st.sexp)) put(d, { ...titled(hd, hd.h.title), kind: kw === 'SCHEDULED' ? 'scheduled' : 'deadline', label: kw === 'SCHEDULED' ? 'Scheduled:' : 'Deadline:', clock: c ? timeLabel({ ...c, until: kw === 'DEADLINE' ? null : c.until }) : '', late: 0, time: c?.time ?? null });
    }
    for (const text of hd.own.slice(plan ? 1 : 0)) {
      if (/^\s*:[A-Za-z_]+:/.test(text)) continue;
      for (const st of sexpStamps(text)) {
        const c = clockOf(st.rest);
        for (const d of sexpDays(st.sexp)) put(d, { ...titled(hd, hd.h.title), kind: 'stamp', label: '', clock: c ? timeLabel(c) : '', late: 0, time: c?.time ?? null });
      }
    }
  }
  // Holidays (options like holidaysOf takes) show as Diary lines, as Emacs shows them; a solar time becomes the line's time
  if (holidays) {
    const last = new Date(from.getTime() + (days - 1) * 86400000);
    for (let y = from.getUTCFullYear(); y <= last.getUTCFullYear(); y++) {
      for (const x of holidaysOf(y, holidays)) {
        const at = utc(x.y, x.m, x.d);
        if (at < from || at > last) continue;
        const text = x.said ?? x.name;
        put(at, { file: -1, line: 0, diary: true, category: 'Diary', todo: null, priority: null, title: text, tags: [], itags: [], effort: null, text, done: false, kind: 'diary', label: '', clock: x.time ? timeLabel({ time: x.time }) : '', late: -1e6, time: x.time ?? null, holiday: true });
      }
    }
  }
  // The diary: its entries for each day show with the category Diary (org-agenda-include-diary)
  if (diary) {
    for (const e of diaryEntries(diary.text, { y: from.getUTCFullYear(), m: from.getUTCMonth() + 1, d: from.getUTCDate() }, days, { style: diary.style })) {
      for (const l of agendaLines(e.text)) put(utc(e.y, e.m, e.d), { file: -1, line: e.line, diary: true, category: 'Diary', todo: null, priority: null, title: l.text, tags: [], itags: [], effort: null, text: l.text, done: false, kind: 'diary', label: '', clock: l.time ? timeLabel(l) : '', late: -1e6, time: l.time, quiet: e.quiet, birthday: isBirthday(l.text) });
    }
  }
  // Log mode: what was closed, clocked and changed state on each day (org-agenda-log-mode-items)
  if (log) for (const hd of headings(files, archived, skip?.lisp ? null : skip, () => true, plain).filter((x) => !asks.length || !logEntries(x.own, log).length || !left(x, 'log', x.line + 1))) for (const e of logEntries(hd.own, log)) byDay.get(key(e.date))?.push({ ...(e.note ? titled(hd, `${hd.h.title} - ${e.note}`) : base(hd)), ...e, ts: e.date, clock: e.time ? timeLabel(e) : '', late: 1e5 }); // a log entry with no time of day comes before the other untimed ones
  const lines = [];
  const weeks = (a, b) => `W${two(weekOf(a))}-W${two(weekOf(b))}`;
  const name = typeof span === 'number' ? ({ 1: 'Day', 7: 'Week', 14: 'Fortnight' }[span] ?? `${span} days`) : span[0].toUpperCase() + span.slice(1);
  const w1 = two(weekOf(from)), w2 = two(weekOf(to));
  lines.push(`${name}-agenda${span === 'year' ? '' : ` (${w1 === w2 ? `W${w1}` : weeks(from, to)})`}:`);
  const outDays = [];
  /** A habit's row: no label, and its graph over the line at the graph column. */
  const habitFields = (e) => {
    if (!hab || !e.habit || e.kind !== 'scheduled') return {};
    const spec = parseHabit(e.habitSpec());
    return { label: '', graph: habitGraph(spec, hab.today ?? today, hab), graphColumn: hab.column, habitAdj: habitAdjust(spec, today) };
  };
  for (let i = 0; i < days; i++) {
    const d = addDays(from, i);
    const custom = !usesDefault(sorting) && !!keysFor(sorting, 'agenda');
    const ranks = custom ? todoRanks(files) : null;
    // a habit shows on today only (unless org-habit-show-habits-only-for-today is nil), and not at all when org-habit-show-habits is nil
    const habitShown = (e) => !hab || !e.habit || e.kind !== 'scheduled' || (hab.show && e.todoRank !== -1 && (!hab.onlyToday || key(d) === key(today)) && (hab.pastDays === null || e.late <= hab.pastDays));
    const gathered = byDay.get(key(d)).filter((e) => keeps(e, filter) && habitShown(e));
    const customOrder = custom ? gatherOrder(gathered) : null;
    const entries = (customOrder ?? gathered).map((e, i2) => ({ ...e, order: i2, habit: !!hab && e.habit && e.kind === 'scheduled', ...habitFields(e), clock: e.clock?.endsWith('......') ? `${e.clock.slice(0, -6)}${gridSpec.fill}` : e.clock })).sort((a, b) => custom ? 0 :
      (a.habit ? 1 : 0) - (b.habit ? 1 : 0) || (a.time && !b.time ? -1 : !a.time && b.time ? 1 : a.time && b.time && a.time !== b.time ? (a.time < b.time ? -1 : 1) : 0)
      || (sorting ? a.file - b.file : 0) // a strategy with no agenda keys keeps the files apart
      || ((prioOf(b) - 1) * 1000 + (b.habitAdj ?? 0)) - ((prioOf(a) - 1) * 1000 + (a.habitAdj ?? 0)) || urgency(b) - urgency(a) || (KIND_RANK[a.kind] ?? 3) - (KIND_RANK[b.kind] ?? 3) || a.order - b.order);
    const head = dayHead(d, rules);
    // The time grid shows on every day of a day agenda, and on today only in longer ones, and only for a day that has an entry with a time.
    const isToday = key(d) === key(today);
    const fl = gridSpec.flags;
    const grid = timeGrid && ((fl.has('daily') && days === 1) || (fl.has('weekly') && days > 1) || (fl.has('today') && isToday)) && (!fl.has('require-timed') || entries.some((e) => e.time));
    const nowHere = isToday && nowShown ? now : null;
    let rows;
    if (custom) {
      const marks = grid ? gridMarks(nowHere, prefix, gridSpec, nowText, entries, rules).reverse() : []; // gathered with the now line first, then the grid from the evening back
      rows = sortItems([...entries, ...marks], keysFor(sorting, 'agenda'), { view: 'agenda', urgency, ranks, late: sorting.late, user: sorting.user, lineOf: (x) => (x.grid ? x.text : entryText(x, 'agenda', prefix, true)) }).map((x) => (x.grid ? x : { entry: x }));
      entries.splice(0, entries.length, ...rows.filter((r) => r.entry).map((r) => r.entry));
    } else rows = grid ? gridLines(entries, nowHere, prefix, gridSpec, nowText, !!sorting, rules) : entries.map((entry) => ({ entry }));
    const kept = limited(rows, 'agenda', rules, (r) => r.entry ?? null);
    if (kept.length !== rows.length) { rows = kept; entries.splice(0, entries.length, ...rows.filter((r) => r.entry).map((r) => r.entry)); }
    if (!rows.length && !rules['org-agenda-show-all-dates'] && !isToday) continue;
    lines.push(head, ...rows.map((r) => (r.entry ? entryText(r.entry, 'agenda', prefix) : r.text)));
    outDays.push({ date: d, head, today: isToday, entries, rows });
  }
  return { title: lines[0], days: outDays, text: `${lines.join('\n')}\n` };
}

/** The entries of a list view in the order of the strategy: Org's own keys give the order the views always had. */
const ordered = (list, sorting, view, ranks, prefix) => (usesDefault(sorting)
  ? (view === 'todo' ? sortByPriority(list) : list)
  : sortItems(list, keysFor(sorting, view), { view, urgency, ranks, late: sorting.late, user: sorting.user, lineOf: (x) => entryText(x, view, prefix, true) }));
const sortByPriority = (list) => list.map((e, i) => ({ e, i })).sort((a, b) => prioOf(b.e) - prioOf(a.e) || a.i - b.i).map((x) => x.e);

/** A heading's dates as days from today, for the org-agenda-todo-ignore-* options. */
const planDays = (hd, today, rules) => {
  const p = planDates(hd);
  const days = (d) => (d && today ? diffDays(d, today) : null);
  const n = rules['org-deadline-warning-days'];
  return { scheduled: days(p.sched), deadline: days(p.deadline), stamp: days(p.stampDate), warn: n <= 0 ? -n : p.warn ?? n };
};

/** The global list of TODO items: every open state, or only `keyword`. */
export function todoList(files, { keyword = null, filter = null, prefix = NO_PREFIX, sorting = null, rules = DEFAULT_RULES, today = null, archived = !rules['org-agenda-skip-archived-trees'], skip = null } = {}) {
  // the keywords as the files declare them, the last declared first (Emacs lists TODO NEXT | DONE as DONE NEXT TODO)
  const words = [...new Set(files.flatMap((f) => { const a = analyze(f.text); return [...a.todo.open, ...a.todo.done]; }))].reverse();
  const kinds = keyword ? keyword.split('|') : null;
  const wanted = (hd) => hd.h.todo && (kinds ? kinds.includes(hd.h.todo) : !done(hd));
  // org-agenda-todo-list-sublevels nil: below an entry that is listed no other is
  const covered = new Map();
  const listed = headings(files, archived, skip, wanted, rules).filter(wanted).filter((hd) => !ignored(planDays(hd, today, rules), rules)).filter((hd) => {
    if (rules['org-agenda-todo-list-sublevels']) return true;
    if (hd.line < (covered.get(hd.file) ?? 0)) return false;
    covered.set(hd.file, hd.h.end);
    return true;
  });
  const entries = limited(ordered(listed.map((hd) => base(hd)).filter((e) => keeps(e, filter)), sorting, 'todo', sorting ? todoRanks(files) : null, prefix), 'todo', rules, (e) => e);
  const lead = 'Press ‘N r’ (e.g. ‘0 r’) to search again:';
  const rows = [lead]; // filled to 80 columns, the lines after the first indented 22
  for (const item of ['(0)[ALL]', ...words.map((w, i) => `(${i + 1})${w}`)]) {
    const last = rows.length - 1;
    if (rows[last].length + 1 + item.length > 80) rows.push(`${' '.repeat(22)}${item}`); else rows[last] += ` ${item}`;
  }
  const head = [`Global list of TODO items of type: ${keyword ?? 'ALL'}`, ...rows];
  return { title: head[0], entries, text: `${[...head, ...entries.map((e) => entryText(e, 'todo', prefix))].join('\n')}\n` };
}

/** The headings whose tags (inherited from above), TODO state, level or properties fit a match such as work+urgent/TODO. */
export function tagsView(files, { match, todoOnly = false, filter = null, prefix = NO_PREFIX, sorting = null, rules = DEFAULT_RULES, today = null, archived = !rules['org-agenda-skip-archived-trees'], skip = null }) {
  const found = [];
  const fits = (hd) => !(todoOnly && (!hd.h.todo || done(hd) || (rules['org-agenda-tags-todo-honor-ignore-options'] && ignored(planDays(hd, today, rules), rules)))) && matcher(match, hd.a)(hd.h, files[hd.file].text, hd.category);
  const below = rules['org-tags-match-list-sublevels'];
  const covered = new Map();
  for (const hd of headings(files, archived, skip, fits, rules, true)) {
    if (!fits(hd)) continue;
    if (!below && hd.line < (covered.get(hd.file) ?? 0)) continue; // org-tags-match-list-sublevels nil: nothing below a heading that is listed
    covered.set(hd.file, Math.max(covered.get(hd.file) ?? 0, hd.h.end));
    const e = below === 'indented' ? { ...base(hd), dots: '.'.repeat(hd.h.level - 1) } : base(hd);
    if (keeps(e, filter)) found.push(e);
  }
  const head = [`Headlines with TAGS match: ${match}`, 'Press ‘C-u r’ to search again'];
  const entries = limited(ordered(found, sorting, 'tags', sorting ? todoRanks(files) : null, prefix), 'tags', rules, (e) => e);
  return { title: head[0], entries, text: `${[...head, ...entries.map((e) => entryText(e, 'tags', prefix))].join('\n')}\n` };
}

/** org-stuck-projects as Emacs ships it: level 2 headings that are not DONE, not stuck when they hold a TODO, NEXT or NEXTACTION. */
export const DEFAULT_STUCK = ['+LEVEL=2/-DONE', ['TODO', 'NEXT', 'NEXTACTION'], null, ''];

/**
 * The projects that are stuck (org-stuck-projects, `spec` = [match, keywords, tags, regexp]): the headings that fit `match` whose
 * subtree, the project's own line included, holds none of the keywords, none of the tags and no match of the regexp.
 */
export function stuckView(files, { spec = DEFAULT_STUCK, filter = null, prefix = NO_PREFIX, sorting = null, rules = DEFAULT_RULES, archived = !rules['org-agenda-skip-archived-trees'] }) {
  const [match, keywords, tags, regexp] = spec;
  if (typeof match !== 'string') throw new Error('Invalid match tag: ""');
  for (const list of [keywords, tags]) if (typeof list === 'string') throw new Error(`Wrong type argument: listp, ${JSON.stringify(list)}`);
  const words = keywords ?? [];
  const tagList = tags ?? [];
  if (!words.length && !tagList.length && !regexp) throw new Error('Missing information to identify unstuck projects');
  const rx = regexp ? emacsRegexp(regexp, false) : null;
  const found = [];
  for (const hd of headings(files, archived, null, () => true, rules, true)) {
    if (!matcher(match, hd.a)(hd.h, files[hd.file].text, hd.category)) continue;
    const inside = hd.a.heads.filter((x) => x.line >= hd.h.line && x.line < hd.h.end);
    // a keyword counts as the text it is, at the start of a heading: "*" stands for every open state of the file
    const names = words.includes('*') ? [...words.filter((w) => w !== '*'), ...hd.a.todo.open] : words;
    const kw = names.length ? new RegExp(`^\\*+ +(?:${names.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?= |$)`) : null;
    if (inside.some((x) => (kw && kw.test(hd.lines[x.line].text)) || (x.tags ?? []).some((t) => tagList.includes(t)))) continue;
    if (rx) { rx.lastIndex = 0; if (rx.test(hd.lines.slice(hd.h.line, hd.h.end).map((l) => l.text).join('\n'))) continue; }
    const e = base(hd);
    if (keeps(e, filter)) found.push(e);
  }
  const head = ['List of stuck projects: '];
  const entries = limited(ordered(found, sorting, 'tags', sorting ? todoRanks(files) : null, prefix), 'tags', rules, (e) => e);
  return { title: head[0], entries, text: `${[...head, ...entries.map((e) => entryText(e, 'tags', prefix))].join('\n')}\n` };
}

/** The body lines of an entry that hold a searched word, each with the [start, end) spans of the words in it (the optional context of the search view). */
function matchLines(lines, regexps) {
  const out = [];
  for (const text of lines) {
    const spans = [];
    for (const re of regexps) for (const m of text.matchAll(new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`))) if (m[0] !== '') spans.push([m.index, m.index + m[0].length]);
    if (!spans.length) continue;
    spans.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    const merged = [];
    for (const s of spans) { const last = merged.at(-1); if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]); else merged.push([...s]); }
    out.push({ text, spans: merged });
  }
  return out;
}

/**
 * The entries whose text (heading line, tags and body) fits `words`. A string that starts with +, - or { is a boolean search: each
 * word, "phrase" or {regexp} must be present (+, or no sign) or absent (-), as a substring in any case. Any other string is one phrase,
 * each space in it standing for any run of white space.
 */
export function searchView(files, { words: asked, todoOnly = false, filter = null, prefix = NO_PREFIX, sorting = null, rules = DEFAULT_RULES, context = false, skip = null }) {
  // A leading * limits the search to the headings: the rest of the string is read as usual.
  const headlines = asked.length > 1 && asked.startsWith('*');
  const words = headlines ? asked.slice(1) : asked;
  const fold = (re) => emacsRegexp(re, true);
  const phrase = (w) => new RegExp(w.trim().split(/\s+/).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'), 'i');
  const tests = /^[+\-{]/.test(words.trim())
    ? [...words.matchAll(/([+-]?)("[^"]*"|\{[^}]*\}|\S+)/g)].map(([, sign, w]) => ({
      not: sign === '-', re: w.startsWith('{') ? fold(w.slice(1, w.endsWith('}') ? -1 : undefined)) : phrase(w.replace(/^"|"$/g, '')) }))
    : words.trim() ? [{ not: false, re: phrase(words) }] : [];
  const found = [];
  const fits = (hd) => {
    if (todoOnly && (!hd.h.todo || done(hd))) return false;
    const text = (headlines ? [hd.lines[hd.line].text] : [hd.lines[hd.line].text, ...hd.own]).join('\n');
    return tests.length > 0 && tests.every((t) => { t.re.lastIndex = 0; return t.re.test(text) !== t.not; });
  };
  for (const hd of headings(files, !rules['org-agenda-skip-archived-trees'], skip, fits, rules)) {
    if (fits(hd)) {
      const e = base(hd);
      if (context && !headlines) e.context = matchLines(hd.own, tests.filter((t) => !t.not).map((t) => t.re));
      if (keeps(e, filter)) found.push(e);
    }
  }
  const entries = limited(ordered(found, sorting, 'search', sorting ? todoRanks(files) : null, prefix), 'search', rules, (e) => e);
  const head = [`Search words: ${asked}`, 'Press ‘[’, ‘]’ to add/sub word, ‘{’, ‘}’ to add/sub regexp, ‘C-u r’ for a fresh search'];
  return { title: head[0], entries, text: `${[...head, ...entries.map((e) => entryText(e, 'search', prefix))].join('\n')}\n` };
}

/** The line of a day, in the Agenda and in the Calendar: org-agenda-format-date, or the usual one. `d` is a UTC date. */
export function dayHead(d, rules) {
  return dateText(d, rules) ?? `${DAYS[d.getUTCDay()].padEnd(10)} ${String(d.getUTCDate()).padStart(2)} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}${d.getUTCDay() === 1 ? ` W${two(weekOf(d))}` : ''}`;
}
