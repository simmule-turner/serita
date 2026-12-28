// Clocking, as Emacs writes it: C-c C-x C-i puts "CLOCK: [start]" in a :LOGBOOK: drawer under the heading (after its planning line and
// properties drawer, newest first), C-c C-x C-o closes it with "--[end] =>  H:MM", and C-c C-x C-q cancels it.
// Each function takes the text and a heading's line and returns { text, line, remap, ... }, or null when there is nothing to do.

import { splitLines } from './parse.js';
import { analyze } from './outline.js';
import { formatStamp } from './timestamp.js';
import { headOf, drawerOf } from './properties.js';

const join = (lines) => lines.map((l) => l.text + l.eol).join('');
const OPEN = /^[ \t]*CLOCK: \[(\d{4})-(\d\d)-(\d\d) [^\]\d]+ (\d\d):(\d\d)\][ \t]*$/;
const stamp = (now) => formatStamp(now, { time: true, active: false });
const utc = (y, mo, d, h, mi) => new Date(Date.UTC(y, mo - 1, d, h, mi));
const duration = (minutes) => { const m = Math.max(0, Math.round(minutes)); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };

/** When the clock of a line began, for a line that starts a clock and does not stop it; else null. */
export function startOfClock(line) { const m = OPEN.exec(line); return m ? utc(+m[1], +m[2], +m[3], +m[4], +m[5]) : null; }

/** The first running clock in the text: the line of its CLOCK entry, the heading it is under, and when it started. */
/* `bodyEnd`: a clock belongs to the heading it is right under, not to a parent. */
export function openClock(text) {
  const lines = splitLines(text);
  for (const h of analyze(text).heads) {
    for (let i = h.line + 1; i < h.bodyEnd; i++) {
      const start = startOfClock(lines[i].text);
      if (start) return { clockLine: i, headLine: h.line, title: h.title, start };
    }
  }
  return null;
}

const DRAWER_OPEN = /^[ \t]*:([^:\s]+):[ \t]*$/;
const END = /^[ \t]*:END:[ \t]*$/i;
const CLOCK_ANY = /^[ \t]*CLOCK:/;

/** org-clock-into-drawer as a setting holds it: '' (t, the LOGBOOK drawer), 'nil' (none), a drawer name, or an integer. */
export function parseIntoDrawer(value) {
  const v = String(value ?? '').trim();
  if (v === '' || v === 't') return 'LOGBOOK';
  if (v === 'nil') return null;
  if (/^\d+$/.test(v)) return Number(v);
  return v;
}

/** Starts a clock under the heading at `line`. `drawer` is org-clock-into-drawer: a name (LOGBOOK), null for none, or a count N
 *  (the drawer is made once the entry holds N clock lines, which then move into it). */
export function clockIn(text, line, now, drawer = 'LOGBOOK') {
  const { h } = headOf(text, line);
  const lines = splitLines(text);
  const d = drawerOf(lines, h);
  const at = d.begin === null ? d.at : d.end + 1;
  // a new drawer or clock line lines up with the planning line or drawer above it (conformance 0.1.259 clock)
  const above = at - 1 > h.line ? /^[ \t]*/.exec(lines[at - 1].text)[0] : '';
  const entry = { text: `${above}CLOCK: ${stamp(now)}`, eol: '\n' };
  const last = lines.length - 1;
  const endEol = (idx) => (idx >= 0 && idx <= last ? lines[idx].eol : '\n');
  const started = stamp(now);
  let name = typeof drawer === 'string' ? drawer : 'LOGBOOK';
  // an existing drawer of that name anywhere in the entry takes the new clock line, at its top
  const find = (nm) => { for (let i = at; i < h.bodyEnd; i++) { const m = DRAWER_OPEN.exec(lines[i].text); if (m && m[1].toUpperCase() === nm.toUpperCase() && !END.test(lines[i].text)) return i; } return -1; };
  const holdsClock = (from) => { for (let i = from + 1; i < h.bodyEnd && !END.test(lines[i].text); i++) if (CLOCK_ANY.test(lines[i].text)) return true; return false; }; // a drawer of notes alone takes no clock then (conformance 0.1.259)
  const existing = at < h.end ? DRAWER_OPEN.exec(lines[at].text) : null;
  // a new drawer takes in every clock line of the entry, which come before the new one
  const create = (nm) => {
    const moved = [];
    for (let i = at; i < lines.length; i++) { if (i > h.line && /^\*+[ \t]/.test(lines[i].text)) break; if (CLOCK_ANY.test(lines[i].text)) moved.push(i); }
    const olds = moved.map((i) => ({ text: lines[i].text, eol: '\n' }));
    const lastMoved = moved.includes(last) && lines[last].eol === '';
    const tail = lastMoved ? '' : at <= last ? '\n' : endEol(at - 1);
    for (let k = moved.length - 1; k >= 0; k--) lines.splice(moved[k], 1);
    if (at - 1 >= 0 && lines[at - 1].eol === '') lines[at - 1] = { ...lines[at - 1], eol: '\n' };
    lines.splice(at, 0, { text: `${above}:${nm}:`, eol: '\n' }, ...olds.map((o) => ({ ...o, text: above + o.text.trimStart() })), entry, { text: `${above}:END:`, eol: tail });
    return { text: join(lines), line, remap: (n) => (n >= at ? n + 3 + olds.length - moved.filter((i) => i < n).length : n), started };
  };
  if (drawer === null || typeof drawer === 'number') {
    let n = 0;
    while (at + n < h.end && CLOCK_ANY.test(lines[at + n].text)) n++;
    const open = find('LOGBOOK') >= 0;
    if (drawer === null && existing && existing[1].toUpperCase() === 'LOGBOOK' && holdsClock(at)) {
      // with no drawer asked for, a clock goes into the logbook the entry starts with, after the notes and before its clocks
      let k = at + 1;
      while (k < h.end && !CLOCK_ANY.test(lines[k].text) && !END.test(lines[k].text)) k++;
      lines.splice(k, 0, entry);
      return { text: join(lines), line, remap: (x) => (x >= k ? x + 1 : x), started };
    }
    if (drawer === null || (n + 1 < drawer && !open)) {
      if (at - 1 >= 0 && lines[at - 1].eol === '') lines[at - 1] = { ...lines[at - 1], eol: '\n' };
      lines.splice(at, 0, entry);
      return { text: join(lines), line, remap: (x) => (x >= at ? x + 1 : x), started };
    }
    if (!open) return create('LOGBOOK');
    name = 'LOGBOOK';
  }
  const found = find(name);
  if (found >= 0) {
    lines.splice(found + 1, 0, { ...entry, text: /^[ \t]*/.exec(lines[found].text)[0] + entry.text.trimStart() });
    return { text: join(lines), line, remap: (n) => (n > found ? n + 1 : n), started };
  }
  return create(name);
}

/** Closes the running clock at `clockLine`. With `removeZero` (org-clock-out-remove-zero-time-clocks) a clock of no time is removed instead. */
export function clockOut(text, clockLine, start, now, removeZero = false) {
  const minutes = Math.floor(now.getTime() / 60000) - Math.floor(start.getTime() / 60000); // the time between the two stamps, which have no seconds
  if (removeZero && Math.round(minutes) === 0) return { text: cancelClock(text, clockLine).text, stopped: stamp(now), duration: duration(minutes), removed: true };
  const lines = splitLines(text);
  lines[clockLine] = { ...lines[clockLine], text: `${lines[clockLine].text.replace(/[ \t]+$/, '')}--${stamp(now)} => ${duration(minutes).padStart(5)}` };
  return { text: join(lines), stopped: stamp(now), duration: duration(minutes) };
}

/** Cancels the running clock at `clockLine`: its entry goes, and the drawer with it when that leaves it empty. */
export function cancelClock(text, clockLine) {
  const lines = splitLines(text);
  lines.splice(clockLine, 1);
  const before = lines[clockLine - 1]?.text ?? '';
  const m = DRAWER_OPEN.exec(before);
  if (m && m[1].toUpperCase() !== 'PROPERTIES' && !END.test(before) && END.test(lines[clockLine]?.text ?? '')) {
    const hadEnd = lines[clockLine].eol;
    lines.splice(clockLine - 1, 2);
    if (hadEnd === '' && lines[clockLine - 2]) lines[clockLine - 2] = { ...lines[clockLine - 2], eol: '' };
  }
  return { text: join(lines) };
}

/** Whether the heading at `line` is the clocked heading or inside its subtree: clocking in there changes nothing. */
export function inClockedEntry(text, clockedLine, line) {
  const heads = analyze(text).heads;
  const top = heads.find((x) => x.line === clockedLine);
  if (!top) return false;
  const next = heads.find((x) => x.line > top.line && x.level <= top.level);
  return line >= top.line && (!next || line < next.line);
}

/** A capture with :clock-in: the clock starts at `started` on the heading at `line` and, unless `keep`, stops at `now` (when the capture is filed). */
export function clockCapture(text, line, started, now, keep, drawer = 'LOGBOOK', removeZero = false) {
  const r = clockIn(text, line, started, drawer);
  if (keep) return { text: r.text };
  const o = openClock(r.text);
  return { text: clockOut(r.text, o.clockLine, started, now, removeZero).text };
}

const CLOSED = /^([ \t]*clock: \[(\d{4})-(\d\d)-(\d\d)[^\]\d]* (\d\d):(\d\d)\]--\[(\d{4})-(\d\d)-(\d\d)[^\]\d]* (\d\d):(\d\d))(?::\d\d)?\](?:[ \t]*=>.*)?[ \t]*$/i;
const OPEN_LINE = /^[ \t]*clock: \[[^\]]*\][ \t]*$/i;

/** C-c C-c on a CLOCK line: a closed one gets its time (H:MM, right-aligned in 5 columns, negative allowed) rewritten after it; an open one is left alone. Null when the line is not a clock line. */
export function updateClockLine(text, line) {
  const lines = splitLines(text);
  const t = lines[line]?.text ?? '';
  if (OPEN_LINE.test(t)) return { text, line };
  const m = CLOSED.exec(t);
  if (!m) return null;
  const minutes = (utc(+m[7], +m[8], +m[9], +m[10], +m[11]) - utc(+m[2], +m[3], +m[4], +m[5], +m[6])) / 60000;
  const d = (minutes < 0 ? '-' : '') + duration(Math.abs(minutes));
  lines[line] = { ...lines[line], text: `${m[1]}] =>${' '.repeat(Math.max(1, 6 - d.length))}${d}` };
  return { text: join(lines), line };
}

// The clock string Emacs keeps in the mode line while a clock runs: "[total/effort] (heading) ". Times are the wall-clock fields read as UTC, as everywhere here.
const ANY_CLOCK = /^[ \t]*CLOCK: \[(\d{4})-(\d\d)-(\d\d) [^\]\d]+ (\d\d):(\d\d)\](?:--\[(\d{4})-(\d\d)-(\d\d) [^\]\d]+ (\d\d):(\d\d)\])?/;
const REPEATER = /<[^>]*\s(?:\+\+|\.\+|\+)\d+[hdwmy][^>]*>/;

/**
 * Minutes clocked under the heading at `line` (its whole subtree), up to `now`, for org-clock-mode-line-total: 'all' (and 'nil'), 'current' (the running clock
 * only), 'today' (the clocks cut at today's midnights) or 'repeat' (clocks since :LAST_REPEAT:). 'auto' is 'repeat' on a repeating task, else 'all'.
 */
export function clockMinutes(text, line, now, kind = 'auto') {
  const lines = splitLines(text);
  const heads = analyze(text).heads;
  const top = heads.find((x) => x.line === line);
  if (!top) return 0;
  const next = heads.find((x) => x.line > top.line && x.level <= top.level);
  const end = next ? next.line : lines.length;
  const own = lines.slice(top.line, Math.min(end, top.line + 8)).map((l) => l.text);
  if (kind === 'auto') kind = own.some((t) => /^\s*(SCHEDULED|DEADLINE):/.test(t) && REPEATER.test(t)) ? 'repeat' : 'all';
  const last = /^\s*:LAST_REPEAT:\s*\[(\d{4})-(\d\d)-(\d\d) [^\]\d]*(\d\d):(\d\d)\]/m.exec(own.join('\n'));
  let from = -Infinity;
  let to = Infinity;
  if (kind === 'today') { from = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()); to = from + 86400000; }
  if (kind === 'repeat' && last) from = Date.UTC(+last[1], +last[2] - 1, +last[3], +last[4], +last[5]);
  let total = 0;
  for (let i = top.line; i < end; i++) {
    const m = ANY_CLOCK.exec(lines[i].text);
    if (!m) continue;
    const a = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    const b = m[6] ? Date.UTC(+m[6], +m[7] - 1, +m[8], +m[9], +m[10]) : now.getTime();
    if (kind === 'current' && m[6]) continue;
    total += Math.max(0, Math.min(b, to) - Math.max(a, from)) / 60000;
  }
  return total;
}

/** A heading's title as the clock string shows it: no statistics cookie, and links as their descriptions (the keyword, priority and tags are not in a title). */
export function clockHeading(title) {
  return title
    .replace(/\[\[[^\]]*\]\[([^\]]*)\]\]/g, '$1').replace(/\[\[([^\]]*)\]\]/g, '$1')
    .replace(/\[(?:\d+%|\d*\/\d*)\]/g, '')
    .replace(/\s+:[\w@#%:]+:\s*$/, '')
    .replace(/\s+/g, ' ').trim();
}

/** "[0:15/2:00] (Heading) ", cut to `limit` characters when that is above 0. `fmt` writes a duration from minutes. */
export function clockString(minutes, effort, title, limit, fmt) {
  const s = `[${fmt(minutes)}${effort === null ? '' : `/${fmt(effort)}`}] (${title}) `;
  return limit > 0 ? s.slice(0, limit) : s;
}
