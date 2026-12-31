// Pieces of the agenda's less common keys: the text of an entry, a line moved up or down, the subtree the agenda is limited to, and a new
// diary entry. Written from the Org and Emacs manuals' descriptions; no Emacs or Org source was read.

import { analyze } from './outline.js';

const PLANNING = /^[ \t]*(?:SCHEDULED|DEADLINE|CLOSED):/;
const DRAWER = /^[ \t]*:[\w-]+:[ \t]*$/;
const DRAWER_END = /^[ \t]*:END:[ \t]*$/i;

/** The first `max` lines of an entry's own text, without its planning line, clocks and drawers, and without blank lines at either end. */
export function entryTextLines(text, line, max) {
  const h = analyze(text).heads.find((x) => x.line === line);
  if (!h) return [];
  const own = text.split('\n').slice(h.line + 1, h.bodyEnd);
  const out = [];
  for (let i = 0; i < own.length; i++) {
    if (i === 0 && PLANNING.test(own[i])) continue;
    if (/^[ \t]*CLOCK:/.test(own[i])) continue;
    if (DRAWER.test(own[i]) && !DRAWER_END.test(own[i])) { const end = own.findIndex((l, k) => k > i && DRAWER_END.test(l)); if (end > 0) { i = end; continue; } }
    out.push(own[i]);
  }
  while (out.length && !out[0].trim()) out.shift();
  while (out.length && !out.at(-1).trim()) out.pop();
  const lines = out.slice(0, max);
  const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => /^[ \t]*/.exec(l)[0].length));
  return lines.map((l) => l.slice(Math.min(indent, /^[ \t]*/.exec(l)[0].length)).trimEnd());
}

/** Moves the line of an entry `n` places down (up when negative) among the lines of its day or list; false when there is no such place. */
export function dragEntry(view, entry, n) {
  const swap = (list, is) => {
    const places = list.map((x, i) => (is(x) ? i : -1)).filter((i) => i >= 0);
    const from = places.findIndex((i) => entryIn(list[i]) === entry);
    if (from < 0) return null;
    const to = from + n;
    if (to < 0 || to >= places.length) return false;
    const moved = list[places[from]];
    const step = n > 0 ? 1 : -1;
    for (let k = from; k !== to; k += step) list[places[k]] = list[places[k + step]];
    list[places[to]] = moved;
    return true;
  };
  const entryIn = (x) => (x && 'entry' in x ? x.entry : x);
  for (const v of view.blocks?.map((b) => b.view) ?? [view]) {
    if (v.days) {
      const d = v.days.find((x) => x.entries.includes(entry));
      if (!d) continue;
      if (!swap(d.rows, (r) => !!r.entry)) return false;
      d.entries = d.rows.filter((r) => r.entry).map((r) => r.entry);
      return true;
    }
    if (v.entries.includes(entry)) return swap(v.entries, () => true);
  }
  return false;
}

/** The first and last line of the subtree the agenda is limited to: the heading `at` ({ line, title }) as the text now has it, or null when it is gone. */
export function limitRange(text, at) {
  const same = analyze(text).heads.filter((h) => h.title === at.title);
  const h = same.sort((a, b) => Math.abs(a.line - at.line) - Math.abs(b.line - at.line))[0];
  return h ? { from: h.line, to: h.end } : null;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * A diary line for a date ({ y, m, d }): kind day, weekly, monthly, yearly, anniversary, block (to `end`) or cyclic (every `every` days).
 * `style` is calendar-date-style: american, european or iso, which also orders the numbers of a sexp.
 */
export function diaryLine(kind, date, text, { style = 'american', end = null, every = 1 } = {}) {
  const month = MONTHS[date.m - 1].slice(0, 3);
  const two = (n) => String(n).padStart(2, '0');
  const args = (x) => (style === 'european' ? `${x.d} ${x.m} ${x.y}` : style === 'iso' ? `${x.y} ${two(x.m)} ${two(x.d)}` : `${x.m} ${x.d} ${x.y}`);
  const written = {
    day: { american: `${month} ${date.d}, ${date.y}`, european: `${date.d} ${month} ${date.y}`, iso: `${date.y}-${two(date.m)}-${two(date.d)}` },
    monthly: { american: `* ${date.d}`, european: `${date.d} * `, iso: `*-*-${two(date.d)}` },
    yearly: { american: `${month} ${date.d}`, european: `${date.d} ${month}`, iso: `*-${two(date.m)}-${two(date.d)}` },
  };
  const head = {
    weekly: () => DAYS[new Date(Date.UTC(date.y, date.m - 1, date.d)).getUTCDay()],
    anniversary: () => `%%(diary-anniversary ${args(date)})`,
    block: () => `%%(diary-block ${args(date)} ${args(end)})`,
    cyclic: () => `%%(diary-cyclic ${every} ${args(date)})`,
  }[kind]?.() ?? written[kind][style] ?? written[kind].american;
  return `${head} ${text}`;
}
