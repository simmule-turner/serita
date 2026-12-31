// Timestamps: shifting a part of one with S-up and S-down, scheduling and deadlines, inserting one, typed dates, and repeating tasks.
// Written from the Org manual's description and from observed Emacs results (recorded as fixtures); no Emacs or Org source was read.
// Dates are plain calendar dates computed in UTC, so no time zone or daylight saving time can move a day.

import { dataIndent } from './editsettings.js';
import { splitLines } from './parse.js';
import { setProperty } from './properties.js';
import { analyze } from './outline.js';

const MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const REPEAT_UNITS = ['d', 'w', 'm', 'y'];
const two = (n) => String(n).padStart(2, '0');
const STAMP = /([<[])(\d{4})-(\d\d)-(\d\d)(?: ([^\s\d>\]+.-][^\s>\]]*))?(?: (\d{1,2}):(\d\d)(?:-\d{1,2}:\d\d)?)?((?: (?:\+\+|\.\+|\+|--|-)\d+[hdwmy](?:\/\d+[hdwmy])?)*)([>\]])/g;

/** @returns {Date} a UTC date for the parts, normalized as a calendar does (month 12 is January of the next year). */
const utc = (y, m, d, h = 0, mi = 0) => new Date(Date.UTC(y, m - 1, d, h, mi));
const parts = (d) => ({ y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes() });

/** The text of a timestamp for a date, with an optional time and repeater. */
export function formatStamp(date, { time = false, until = null, repeater = '', active = true, weekday = true } = {}) {
  const p = parts(date);
  return `${active ? '<' : '['}${p.y}-${two(p.m)}-${two(p.d)}${weekday ? ` ${DAYS[date.getUTCDay()]}` : ''}${time ? ` ${two(p.h)}:${two(p.mi)}${until ? `-${until}` : ''}` : ''}${repeater}${active ? '>' : ']'}`;
}

/** The timestamp on the line that the offset is in or at the end of: { start, end, ... } with the parsed parts, or null. */
export function stampAt(text, offset, lax = false) {
  const ls = text.lastIndexOf('\n', offset - 1) + 1;
  const le = text.indexOf('\n', offset) < 0 ? text.length : text.indexOf('\n', offset);
  const line = text.slice(ls, le);
  for (const m of line.matchAll(STAMP)) {
    const start = ls + m.index;
    const end = start + m[0].length;
    if (offset < start || offset > end || (offset === end && !lax)) continue;
    const until = / \d{1,2}:\d\d-(\d{1,2}:\d\d)/.exec(m[0])?.[1] ?? null;
    return { start, end, until, weekday: m[5] !== undefined, active: m[1] === '<', y: +m[2], m: +m[3], d: +m[4], hasTime: m[6] !== undefined, h: +(m[6] ?? 0), mi: +(m[7] ?? 0), repeater: m[8], raw: m[0], rel: offset - start,
      timeAt: m[6] !== undefined ? m[0].indexOf(`${m[6]}:${m[7]}`) : -1, closeAt: m[0].length - 1, repeaterAt: m[8] ? m[0].length - 1 - m[8].length : -1 };
  }
  return null;
}

/**
 * S-up (dir 1) and S-down (dir -1) with the cursor on a timestamp: the year, month, day (or the weekday name), hour or minute under it
 * goes up or down by one; on the closing bracket the stamp becomes inactive or active; on the repeater the number changes.
 * @returns {{ text: string, pos: number, said: string | null } | null} null when the cursor is not on a timestamp
 */
export function shiftStamp(text, offset, dir, { sideways = false, step = 5, count = 1 } = {}) {
  const amt = dir * count;
  const s = stampAt(text, offset, sideways);
  if (!s) return stampAt(text, offset, true) ? changeStamp(text, offset, 0, 'none') : null; // just after the closing bracket the date is written out again, nothing else changes
  const r = s.rel;
  let date = utc(s.y, s.m, s.d, s.h, s.mi);
  let repeater = s.repeater;
  let active = s.active;
  let said = null;
  let until = s.until; // the end time of a range like 09:30-11:45, in minutes of the day
  let untilMin = until ? Number(until.slice(0, until.indexOf(':'))) * 60 + Number(until.slice(until.indexOf(':') + 1)) : null;
  const dayMin = (d) => d.getUTCHours() * 60 + d.getUTCMinutes();
  let endMoved = false;
  const endHourAt = s.timeAt + 6;
  const endMinAt = s.timeAt + 9;
  if (sideways) date = utc(s.y, s.m, s.d + amt, s.h, s.mi);
  else if (r === s.closeAt || r === 0) { active = !active; endMoved = true; said = `Timestamp is now ${active ? 'active' : 'inactive'}`; }
  else if (s.repeaterAt >= 0 && r > s.repeaterAt) {
    // in a repeater or warning the number of a plain +N repeater or of a warning counts, and the unit letter steps through d, w, m, y;
    // a ++ or .+ repeater, a --N delay and any hour unit leave everything after the date alone
    endMoved = true;
    const rel = r - s.repeaterAt;
    const item = [...repeater.matchAll(/ (\+\+|\.\+|\+|--|-)(\d+)([hdwmy])(\/\d+[hdwmy])?/g)].find((m) => rel > m.index && rel <= m.index + m[0].length);
    if (item && !/ (\+\+|\.\+)\d/.test(repeater) && item[3] !== 'h' && (item[1] === '+' || item[1] === '-')) {
      const at = rel - item.index;
      const numAt = 1 + item[1].length;
      const tail = item[4] ?? '';
      const pos = REPEAT_UNITS.indexOf(item[3]) + amt;
      let repl = null;
      if (at === numAt + item[2].length || at === numAt + item[2].length + 1) repl = ` ${item[1]}${item[2]}${pos < -1 || pos > REPEAT_UNITS.length ? '' : REPEAT_UNITS[Math.min(REPEAT_UNITS.length - 1, Math.max(0, pos))]}${tail}`;
      else if (at >= numAt && at < numAt + item[2].length) repl = ` ${item[1]}${Math.max(item[1] === '+' ? 1 : 0, +item[2] + amt)}${item[3]}${tail}`;
      if (repl !== null) repeater = repeater.slice(0, item.index) + repl + repeater.slice(item.index + item[0].length);
    }
  } else if (until && r >= endMinAt) { untilMin += amt; endMoved = true; }
  else if (until && r >= endHourAt) { untilMin += amt * 60; endMoved = true; }
  else if (s.hasTime && r >= s.timeAt + 3) { const m = s.mi; date = utc(s.y, s.m, s.d, s.h, step <= 1 ? m + amt : (dir > 0 ? Math.floor(m / step) * step + step : Math.ceil(m / step) * step - step)); }
  else if (s.hasTime && r >= s.timeAt) date = utc(s.y, s.m, s.d, s.h + amt, s.mi);
  else if (r < 6) date = utc(s.y + amt, s.m, s.d, s.h, s.mi);
  else if (r < 9) date = utc(s.y, s.m + amt, s.d, s.h, s.mi);
  else date = utc(s.y, s.m, s.d + amt, s.h, s.mi);
  if (until && !endMoved) untilMin += count > 1 && step > 1 && r >= s.timeAt + 3 ? amt * step : dayMin(date) - (s.h * 60 + s.mi); // the end time moves with the start time (by a step for each count)
  if (until) { const t = ((untilMin % 1440) + 1440) % 1440; until = `${two(Math.floor(t / 60))}:${two(t % 60)}`; }
  const next = formatStamp(date, { time: s.hasTime, until, repeater, active, weekday: s.weekday || date.getTime() !== utc(s.y, s.m, s.d, s.h, s.mi).getTime() }); // a date that moves gets its weekday
  return { text: text.slice(0, s.start) + next + text.slice(s.end), pos: offset, said };
}


/**
 * org-timestamp-change: the timestamp the offset is in (or just after) changes by `n` of a unit, whatever part the cursor is on.
 * @param {'year' | 'month' | 'day' | 'hour' | 'minute'} unit a time unit leaves a date without a time alone; a range's end time moves with its start
 * @returns {{ text: string, pos: number, said: null } | null} null when the cursor is not on a timestamp
 */
export function changeStamp(text, offset, n, unit) {
  const s = stampAt(text, offset, true);
  if (!s) return null;
  const d = { year: [n, 0, 0, 0, 0], month: [0, n, 0, 0, 0], day: [0, 0, n, 0, 0], hour: [0, 0, 0, n, 0], minute: [0, 0, 0, 0, n] }[unit] ?? [0, 0, 0, 0, 0];
  const date = utc(s.y + d[0], s.m + d[1], s.d + d[2], s.h + d[3], s.mi + d[4]); // a date alone counts as 00:00, so minutes can carry into the day
  const moved = date.getUTCHours() * 60 + date.getUTCMinutes() - (s.h * 60 + s.mi);
  let until = s.until;
  if (until) { const t = ((Number(until.slice(0, until.indexOf(':'))) * 60 + Number(until.slice(until.indexOf(':') + 1)) + moved) % 1440 + 1440) % 1440; until = `${two(Math.floor(t / 60))}:${two(t % 60)}`; }
  const next = formatStamp(date, { time: s.hasTime, until, repeater: s.repeater, active: s.active });
  return { text: text.slice(0, s.start) + next + text.slice(s.end), pos: offset === s.end ? s.start + next.length : offset, said: null };
}

/**
 * org-evaluate-time-range: the time between the two timestamps of a range (the one the cursor is in, or the first on the line) as Org says it.
 * @returns {{ said: string } | null} null when the line has no range
 */
export function evaluateRange(text, offset) {
  const ls = text.lastIndexOf('\n', offset - 1) + 1;
  const le = text.indexOf('\n', offset) < 0 ? text.length : text.indexOf('\n', offset);
  const line = text.slice(ls, le);
  const m = /[<[](\d{4})-(\d\d)-(\d\d)(?: [^\s\d>\]+.-][^\s>\]]*)?(?: (\d{1,2}):(\d\d))?[^>\]]*[>\]]--[<[](\d{4})-(\d\d)-(\d\d)(?: [^\s\d>\]+.-][^\s>\]]*)?(?: (\d{1,2}):(\d\d))?[^>\]]*[>\]]/.exec(line);
  if (!m) return null;
  const a = utc(+m[1], +m[2], +m[3], +(m[4] ?? 0), +(m[5] ?? 0));
  const b = utc(+m[6], +m[7], +m[8], +(m[9] ?? 0), +(m[10] ?? 0));
  let minutes = Math.round((b - a) / 60000);
  const days = Math.floor(minutes / 1440);
  minutes -= days * 1440;
  const y = Math.floor(days / 365);
  const parts = [[y, 'year'], [days - y * 365, 'day'], [Math.floor(minutes / 60), 'hour'], [minutes % 60, 'minute']];
  return { said: parts.filter(([n]) => n > 0).map(([n, u]) => `${n} ${u}${n === 1 ? '' : 's'} `).join('') };
}

/** org-toggle-timestamp-type: the timestamp at the cursor becomes inactive if it is active, and active if it is not. */
export function toggleStampType(text, offset) {
  const s = stampAt(text, offset, true);
  if (!s) return null;
  const open = s.active ? '[' : '<';
  const close = s.active ? ']' : '>';
  return { text: text.slice(0, s.start) + open + text.slice(s.start + 1, s.end - 1) + close + text.slice(s.end), pos: offset, said: null };
}

/**
 * Turns what was typed at a Date prompt into a date, as Org reads it (Emacs 30.1 results): 2026-12-01, 27-1-3, 12-5, 12/5, 3.1.2027, dec 5,
 * 5 dec, dec, a day number, a weekday (the next one), +3d, -1w, +2m, +1y, +fri, -fri, and a time (14:30, 2pm, 10:00-11:30). A date that has gone
 * by this year means next year; words Org does not know are skipped. Empty keeps the default.
 * @param {string} input
 * @param {Date} base the default date (a UTC date); `+3d` counts from `today`, `++3d` from the default (observed, dq-*)
 * @param {Date} [today] the current date, a UTC date
 * @param {{ future?: string, now?: number[], chosen?: boolean }} [o] org-read-date-prefer-future (t, nil or time), the time of day now ([hours, minutes]), and whether
 *   `base` was chosen in the prompt's calendar: a day number alone does not move it then (conformance 0.1.273)
 * @returns {{ date: Date, time: boolean }}
 */
export function parseDate(input, base, today = base, { future = 't', now = null, chosen = false } = {}) {
  const realToday = today;
  let rest = input.trim().toLowerCase();
  if (!chosen) rest = rest.replace(/^\d{1,2}:\d\d(?=\d{1,2}\/\d|\d{4}-\d)/, ''); // a date typed right after the time that was shown
  let time = null;
  let until = null;
  // 14:30, 2pm, 9:05pm, and a range 10:00-11:30
  const hm = (h, m, ap) => [ap ? (+h % 12) + (ap === 'pm' ? 12 : 0) : +h, +(m ?? 0)];
  let t = /(?:^|\s)(\d{1,2}):(\d\d)(am|pm)?-(\d{1,2}):(\d\d)(am|pm)?(?=\s|$)/.exec(rest);
  // the time may stand anywhere among the words ("10:30 +1d" as well as "+1d 10:30")
  let timeFirst = false;
  const cut = () => { timeFirst = rest.slice(t.index + t[0].length).trim() !== '' && rest.slice(0, t.index).trim() === ''; rest = `${rest.slice(0, t.index)} ${rest.slice(t.index + t[0].length)}`.trim(); };
  // 10:30+1 and 10:30+1:25: a start and how long it lasts (a single digit of hours, as Emacs reads it)
  const dur = /(?:^|\s)(\d{1,2}):(\d\d)(am|pm)?\+(\d)(?::(\d\d)(?=\s|$))?(?![\ddwmy:])/.exec(rest) ?? (/(?:^|\s)(\d{1,2})()(am|pm)\+(\d)(?::(\d\d))?(?![\ddwmy])/.exec(rest));
  let durationUsed = false;
  if (!t && dur) {
    t = dur; durationUsed = true;
    time = hm(dur[1], dur[2] || undefined, dur[3]);
    const end = (time[0] * 60 + time[1] + +dur[4] * 60 + +(dur[5] ?? 0)) % 1440;
    until = `${two(Math.floor(end / 60))}:${two(end % 60)}`;
    cut();
  } else if (t) { time = hm(t[1], t[2], t[3]); until = `${two(hm(t[4], t[5], t[6])[0])}:${two(+t[5])}`; cut(); }
  else if ((t = /(?:^|\s)(\d{1,2})(?::(\d\d))?(am|pm)(?=\s|$)/.exec(rest)) || (t = /(?:^|\s)(\d{1,2}):(\d\d)()(?=\s|$)/.exec(rest))) { time = hm(t[1], t[2], t[3] || undefined); cut(); }
  const b = parts(base);
  const month = (w) => (w.length >= 3 ? MONTH_NAMES.findIndex((x) => x.startsWith(w)) + 1 : 0);
  const weekday = (w) => (w.length >= 3 ? WEEKDAYS.findIndex((x) => x.startsWith(w)) : -1);
  const year2 = (y) => (y.length <= 2 ? 2000 + +y : +y);
  let date = null;
  let y = null;
  let mo = null;
  let d = null;
  let wd = -1;
  let week = null;
  let iso = false;
  let m;
  // Words Org does not know (tomorrow, next, now) are skipped, so a prompt with only those keeps the default date.
  for (const [i, w] of rest.split(/\s+/).filter(Boolean).entries()) {
    if (w === '.') { if (i === 0 && !timeFirst) date = utc(parts(realToday).y, parts(realToday).m, parts(realToday).d); continue; }
    if (w === 'today') continue;
    // a relative date has to come first: after a leading time ("10:30 +1d") or a date ("2026-12-28 +1w") Emacs ignores it
    if ((timeFirst || i > 0) && /^[-+]/.test(w)) continue;
    if ((m = /^\+{1,2}(\d*)([dwmy]|[a-z]{3,})?$/.exec(w)) || (m = /^(-)(\d*)([dwmy]|[a-z]{3,})?$/.exec(w))) {
      const minus = w[0] === '-';
      const from = !minus && w.startsWith('++') ? base : today;
      const [num, unit] = m.length === 3 ? [m[1], m[2]] : [m[2], m[3]];
      const n = (num === '' ? 1 : +num) * (minus ? -1 : 1);
      const u = unit && unit.length === 1 ? unit : unit ? null : 'd';
      const f = parts(from);
      if (u === 'd') date = utc(f.y, f.m, f.d + n);
      else if (u === 'w') date = utc(f.y, f.m, f.d + 7 * n);
      else if (u === 'm') date = utc(f.y, f.m + n, f.d);
      else if (u === 'y') date = utc(f.y + n, f.m, f.d);
      else if (weekday(unit) >= 0) {
        // +fri is the next Friday after the default date, -fri the last one before it; a number counts them.
        const step = minus ? -1 : 1;
        let left = Math.abs(n);
        date = utc(b.y, b.m, b.d);
        while (left > 0) { date = utc(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate() + step); if (date.getUTCDay() === weekday(unit)) left--; }
      }
    } else if ((m = /^w(\d{1,2})$/.exec(w))) week = +m[1];
    else if ((m = /^(\d{2,4})-(\d{1,2})-(\d{1,2})$/.exec(w))) { y = year2(m[1]); mo = +m[2]; d = +m[3]; iso = true; }
    else if ((m = /^(\d{1,2})[-/](\d{1,2})$/.exec(w))) { mo = +m[1]; d = +m[2]; }
    else if ((m = /^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/.exec(w))) { d = +m[1]; mo = +m[2]; y = year2(m[3]); }
    else if ((m = /^(\d{1,2})\.(\d{1,2})$/.exec(w))) { d = +m[1]; mo = +m[2]; }
    else if (/^\d{4}$/.test(w)) y = +w;
    else if (/^\d{1,2}$/.test(w)) { if (!iso) d = +w; }
    else if (durationUsed && (m = /^[.,](\d{1,2})$/.exec(w))) { if (!iso) d = +m[1]; } // what is left of 10:30+1.5 once +1 is the length: the 5 is a day
    else if (month(w)) mo = month(w);
    else if (weekday(w) >= 0) wd = weekday(w);
  }
  if (date === null && week !== null) {
    // ISO week: the Monday of week n of the year (the default year when none is typed)
    const year = y ?? b.y;
    const jan4 = utc(year, 1, 4);
    date = utc(year, 1, 4 - ((jan4.getUTCDay() + 6) % 7) + 7 * (week - 1));
  }
  if (date === null) {
    const today = utc(b.y, b.m, b.d);
    // a weekday is the next one after the real today, whatever date the prompt started from
    if (wd >= 0) { const t0 = parts(realToday); const ahead = ((wd - utc(t0.y, t0.m, t0.d).getUTCDay() + 6) % 7) + 1; date = utc(t0.y, t0.m, t0.d + ahead); }
    else if (y === null && mo === null && d !== null) date = chosen ? today : utc(b.y, b.m + (d < b.d && future !== 'nil' ? 1 : 0), d);
    else if (y !== null || mo !== null || d !== null) {
      // Without a year, a date that has gone by this year means the next one.
      date = utc(y ?? b.y, mo ?? b.m, d ?? b.d);
      if (y === null && date < today && future !== 'nil') date = utc(b.y + 1, mo ?? b.m, d ?? b.d);
    } else date = today;
    // org-read-date-prefer-future `time`: a time alone that has gone by today means tomorrow
    if (future === 'time' && time && now && rest.trim() === '' && +today === +utc(parts(realToday).y, parts(realToday).m, parts(realToday).d) && time[0] * 60 + time[1] < now[0] * 60 + now[1]) date = utc(b.y, b.m, b.d + 1);
  }
  if (time) date = utc(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate(), time[0], time[1]);
  return { date, time: time !== null, until };
}

const planningOf = (line) => [...line.matchAll(/(CLOSED|DEADLINE|SCHEDULED):\s*([<[][^>\]]*[>\]])/g)].map((m) => [m[1], m[2]]);

/** Sets SCHEDULED or DEADLINE on the heading at `line`, on the planning line under it (made if it is missing). */
export function setPlanning(text, line, keyword, stamp) {
  const lines = splitLines(text);
  const own = lines[line + 1] && /^\s*(?:CLOSED|DEADLINE|SCHEDULED):/.test(lines[line + 1].text);
  const have = own ? planningOf(lines[line + 1].text) : [];
  const all = [[keyword, stamp], ...have.filter(([k]) => k !== keyword)]; // the one just set goes first (conformance 0.1.258 schedule, deadline)
  const out = all.map(([k, v]) => `${k}: ${v}`).join(' ');
  const stars = /^\*+/.exec(lines[line].text)?.[0].length ?? 0;
  if (own) lines[line + 1] = { ...lines[line + 1], text: /^[ \t]*/.exec(lines[line + 1].text)[0] + out };
  else {
    if (lines[line].eol === '') lines[line] = { ...lines[line], eol: '\n' };
    lines.splice(line + 1, 0, { text: dataIndent(stars) + out, eol: '\n' }); // org-adapt-indentation puts it under the heading's text
  }
  return { text: lines.map((l) => l.text + l.eol).join(''), line };
}

/** Puts `stamp` in place of the entry's own one for `keyword`, where it stands. */
export function replacePlanning(text, line, keyword, stamp) {
  const lines = splitLines(text);
  lines[line + 1] = { ...lines[line + 1], text: lines[line + 1].text.replace(new RegExp(`(${keyword}:\\s*)[<[][^>\\]]*[>\\]]`), (_, k) => k + stamp) };
  return { text: lines.map((l) => l.text + l.eol).join(''), line };
}

/** The date SCHEDULED or DEADLINE gives the heading at `line` (a Date at midnight), or null when it has none. */
export function planningDate(text, line, keyword) {
  const lines = splitLines(text);
  const l = lines[line + 1];
  if (!l || !/^\s*(?:CLOSED|DEADLINE|SCHEDULED):/.test(l.text)) return null;
  const st = planningOf(l.text).find(([k]) => k === keyword)?.[1];
  const m = st && /(\d{4})-(\d\d)-(\d\d)/.exec(st);
  return m ? utc(+m[1], +m[2], +m[3]) : null;
}

/** The entry's planning line without `keyword`; the line goes when nothing else is on it. */
export function removePlanning(text, line, keyword) {
  const lines = splitLines(text);
  if (!lines[line + 1] || !/^\s*(?:CLOSED|DEADLINE|SCHEDULED):/.test(lines[line + 1].text)) return { text, line };
  const kept = planningOf(lines[line + 1].text).filter(([k]) => k !== keyword);
  if (kept.length === 0) lines.splice(line + 1, 1);
  else lines[line + 1] = { ...lines[line + 1], text: kept.map(([k, v]) => `${k}: ${v}`).join(' ') };
  return { text: lines.map((l) => l.text + l.eol).join(''), line };
}

/** Inserts a timestamp at the offset. */
export function insertStamp(text, offset, stamp) {
  return { text: text.slice(0, offset) + stamp + text.slice(offset), pos: offset + stamp.length };
}

const REPEAT = /^(\+\+|\.\+|\+)(\d+)([hdwmy])$/;

const addUnit = (d, n, unit) => {
  const p = parts(d);
  return unit === 'h' ? utc(p.y, p.m, p.d, p.h + n, p.mi) : unit === 'd' ? utc(p.y, p.m, p.d + n, p.h, p.mi) : unit === 'w' ? utc(p.y, p.m, p.d + 7 * n, p.h, p.mi)
    : unit === 'm' ? utc(p.y, p.m + n, p.d, p.h, p.mi) : utc(p.y + n, p.m, p.d, p.h, p.mi);
};

/** The next date of a repeating stamp: + adds one interval, ++ adds until it is after now, .+ adds one interval to now (the time of day is kept). */
export function nextRepeat(date, spec, now) {
  const m = REPEAT.exec(spec.trim());
  if (!m) return date;
  const [, kind, n, unit] = m;
  const p = parts(date);
  if (kind === '+') return addUnit(date, +n, unit);
  const n0 = parts(now);
  if (kind === '.+') return unit === 'h' ? addUnit(now, +n, unit) : utc(...Object.values(parts(addUnit(utc(n0.y, n0.m, n0.d), +n, unit))).slice(0, 3), p.h, p.mi);
  let d = addUnit(date, +n, unit);
  const today = utc(n0.y, n0.m, n0.d, 23, 59);
  while (d <= (unit === 'h' ? now : today)) d = addUnit(d, +n, unit);
  return d;
}

const quote = (s) => `"${s}"`;

/** The headings of log lines by kind: org-log-note-headings as Emacs ships it. */
export const HEADINGS = {
  done: 'CLOSING NOTE %t', state: 'State %-12s from %-12S %t', note: 'Note taken on %t', reschedule: 'Rescheduled from %S on %t',
  delschedule: 'Not scheduled, was %S on %t', redeadline: 'New deadline from %S on %t', deldeadline: 'Removed deadline, was %S on %t',
  refile: 'Refiled on %t', 'clock-out': '',
};

/**
 * The text of a log heading: %t and %T the time as an inactive or active stamp, %d and %D the date only, %s the new value and %S the old one
 * (quoted, empty when there is none), %u and %U the user's name (user-login-name and user-full-name); a width as in %-12s pads. `custom` replaces entries of HEADINGS.
 */
/** The names %u and %U stand for (user-login-name and user-full-name); the app points these at the init file's values. */
export const user = { login: '', full: '' };

export function formatHeading(kind, { state = '', old = '', now }, custom = {}) {
  const template = custom[kind] ?? HEADINGS[kind] ?? '';
  const q = (v) => (v === '' ? '' : quote(v));
  return template.replace(/%(-?)(\d*)([sStTdDuU])/g, (all, left, width, c) => {
    const v = { s: q(state), S: q(old), t: formatStamp(now, { time: true, active: false }), T: formatStamp(now, { time: true, active: true }), d: formatStamp(now, { active: false }), D: formatStamp(now, { active: true }), u: user.login, U: user.full }[c];
    return width ? (left ? v.padEnd(+width) : v.padStart(+width)) : v;
  });
}

export const logLine = (to, from, now, custom = {}) => `- ${formatHeading('state', { state: to, old: from, now }, custom)}`;

/**
 * Finishing a repeating task: every active timestamp with a repeater in the entry (up to the next heading) moves to its next date, the state
 * goes back to `reopen`, :LAST_REPEAT: gets the time, and a "State ... from ..." line is added after the properties drawer.
 * A CLOSED stamp is dropped. Returns null when the entry has nothing that repeats.
 * @param {{ text: string, line: number, from: string, to: string, reopen: string, now: Date }} o `from` is the state before, `to` the done state
 */
export function completeRepeat({ text, line, from, to, reopen, now, drawer = null, log = true, note, closing = false, headings = {}, append = false }) {
  const lines = splitLines(text);
  let any = false;
  const REPEATING = /<(\d{4})-(\d\d)-(\d\d)(?: [^\s\d>\]+.-][^\s>\]]*)?(?: (\d{1,2}):(\d\d))?((?: (?:\+\+|\.\+|\+)\d+[hdwmy](?:\/\d+[hdwmy])?)+)((?: -{1,2}\d+[hdwmy])*)>/g;
  const end = lines.findIndex((l, i) => i > line && /^\*+ /.test(l.text));
  const last = end < 0 ? lines.length : end;
  for (let i = line + 1; i < last; i++) {
    lines[i] = { ...lines[i], text: lines[i].text.replace(REPEATING, (all, y, mo, d, h, mi, rep, warn) => {
      any = true;
      const next = nextRepeat(utc(+y, +mo, +d, +(h ?? 0), +(mi ?? 0)), rep.trim().split(/\s+/)[0].replace(/\/.*/, ''), now);
      return formatStamp(next, { time: h !== undefined, repeater: rep + warn });
    }) };
  }
  if (!any) return null;
  // a SCHEDULED date that does not repeat goes when the entry's other dates do (conformance 0.1.258 todo)
  if (/^\s*(?:CLOSED|DEADLINE|SCHEDULED):/.test(lines[line + 1]?.text ?? '')) {
    const plan = lines[line + 1].text;
    const rest = plan.replace(/SCHEDULED: *<(?![^>]*\s(?:\+\+|\.\+|\+)\d+[hdwmy])[^>]*>(?:--<[^>]*>)?[ \t]*/, '').trimEnd();
    if (rest !== plan.trimEnd()) { if (rest.trim() === '') lines.splice(line + 1, 1); else lines[line + 1] = { ...lines[line + 1], text: rest }; }
  }
  const closed = /^\s*CLOSED:/.test(lines[line + 1]?.text ?? '');
  if (closed) {
    const rest = lines[line + 1].text.replace(/CLOSED: *\[[^\]]*\] */, '').trimEnd();
    if (rest.trim() === '') lines.splice(line + 1, 1); else lines[line + 1] = { ...lines[line + 1], text: rest };
  }
  const head = lines[line];
  lines[line] = { ...head, text: head.text.replace(new RegExp(`^(\\*+ +)${to}(?=\\s|$)`), `$1${reopen}`) };
  let out = lines.map((l) => l.text + l.eol).join('');
  // With org-log-repeat nil nothing is recorded: no :LAST_REPEAT: and no log line.
  // With org-log-done set to note, the closing note takes the place of the log line, whatever org-log-repeat says (which still decides :LAST_REPEAT:).
  if (!log && !closing) return { text: out, line };
  if (log) out = setProperty(out, line, 'LAST_REPEAT', formatStamp(now, { time: true, active: false })).text;
  // The log line goes after the properties drawer, or inside the log drawer (org-log-into-drawer) that follows it.
  if (note === null) return { text: out, line };
  const heading = closing ? formatHeading('done', { state: to, old: from, now }, headings) : logLine(to, from, now, headings).slice(2);
  return { text: addLogEntry(out, line, { heading, note, drawer, bare: note !== undefined, append }), line };
}

/**
 * Adds a log entry `- heading` (with the note under it) to the entry at `line`: after the planning line and the properties drawer, or in the
 * drawer `drawer` (made when it is missing; the newest entry first). An empty note adds the heading alone. `pastBlank` puts it below the blank lines of an entry that has nothing else. `bare` leaves the end of the
 * text without a line end when the entry is its last line.
 */
export function addLogEntry(text, line, { heading, note, drawer = null, bare = false, append = false, pastBlank = false }) {
  const after = splitLines(text);
  let at = line + 1;
  if (/^\s*(?:CLOSED|DEADLINE|SCHEDULED):/.test(after[at]?.text ?? '')) at++;
  if (/^\s*:PROPERTIES:/i.test(after[at]?.text ?? '')) while (!/^\s*:END:/i.test(after[at].text)) at++;
  let insertAt = /^\s*:END:/i.test(after[at]?.text ?? '') ? at + 1 : at;
  if (pastBlank) { let e = insertAt; while (e < after.length && after[e].text.trim() === '') e++; if (e > insertAt && (e === after.length || /^\*+ /.test(after[e].text))) insertAt = e; }
  if (after[insertAt - 1] && after[insertAt - 1].eol === '') after[insertAt - 1] = { ...after[insertAt - 1], eol: '\n' };
  const noteLines = typeof note === 'string' && note.trim() !== '' ? ` \\\\\n${note.replace(/\n+$/, '').split('\n').map((l) => (l === '' ? '' : `  ${l}`)).join('\n')}` : '';
  const entry = { text: heading === '' && noteLines !== '' ? `- ${note.replace(/\n+$/, '').split('\n').map((l, i) => (i === 0 || l === '' ? l : `  ${l}`)).join('\n')}` : `- ${heading}${noteLines}`, eol: bare && drawer === null && insertAt >= after.length ? '' : '\n' };
  const open = drawer === null ? -1 : after.findIndex((l, i) => i >= insertAt && l.text.trim().toUpperCase() === `:${drawer.toUpperCase()}:`);
  if (drawer === null) after.splice(insertAt, 0, entry);
  else if (open >= 0 && open === insertAt) { // the newest entry goes first, or last with org-log-states-order-reversed nil
    let at = open + 1;
    if (append) while (at < after.length && !/^\s*:END:/i.test(after[at].text)) at++;
    after.splice(append ? at : open + 1, 0, entry);
  }
  else after.splice(insertAt, 0, { text: `:${drawer}:`, eol: '\n' }, entry, { text: ':END:', eol: '\n' });
  return after.map((l) => l.text + l.eol).join('');
}

/** The entry's CLOSED stamp removed (and the planning line with it when nothing else is on it). */
export function dropClosed(text, line) {
  const lines = splitLines(text);
  if (!/^\s*CLOSED:/.test(lines[line + 1]?.text ?? '')) return text;
  const rest = lines[line + 1].text.replace(/CLOSED: *\[[^\]]*\] */, '').trimEnd();
  if (rest.trim() === '') lines.splice(line + 1, 1); else lines[line + 1] = { ...lines[line + 1], text: rest };
  return lines.map((l) => l.text + l.eol).join('');
}

/** The entry's CLOSED stamp set to `now`. */
export const setClosed = (text, line, now, time = true) => setPlanning(text, line, 'CLOSED', formatStamp(now, { time, active: false })).text;

/** The date an entry's planning stamp has (its text, as an inactive stamp with its weekday and time), or null. */
export function planningStamp(text, line, keyword) {
  const l = splitLines(text)[line + 1]?.text ?? '';
  const m = new RegExp(`${keyword}:\\s*[<[]([^>\\]]*)[>\\]]`).exec(/^\s*(?:CLOSED|DEADLINE|SCHEDULED):/.test(l) ? l : '');
  return m ? `[${m[1]}]` : null;
}

/** What Emacs puts in the date prompt for a stamp that has a time: "10:30", or for a range the start and its length, "10:30+1" or "10:30+1:25". */
export function timePrefill(stamp) {
  const m = /\s(\d\d):(\d\d)(?:-(\d\d):(\d\d))?/.exec(stamp ?? '');
  if (!m) return '';
  if (m[3] === undefined) return `${m[1]}:${m[2]}`;
  const diff = (+m[3] * 60 + +m[4]) - (+m[1] * 60 + +m[2]);
  const h = Math.trunc(diff / 60);
  const min = Math.abs(diff % 60);
  return `${m[1]}:${m[2]}+${min === 0 ? h : `${h}:${String(min).padStart(2, '0')}`}`;
}
