// iCalendar export (RFC 5545) of an Org text: events from timestamps, deadlines and scheduled dates, tasks from TODO headings.
// Written from the behavior Org 9.7.11's ox-icalendar showed in Emacs 30.1 (conformance rounds 103 and 105); no code from it.
// Where it differs on purpose: the PRODID names Serita; UID and DTSTAMP are stable and come from the heading and the export time; sexp entries other
// than diary-anniversary, diary-cyclic and diary-block are not exported.
import { calendarStyle } from './diary.js';
import { exportAscii } from './export-ascii.js';
import { expandDocument, exportSettings, prepare } from './export-common.js';

export const ICS_DEFAULTS = {
  includeTodo: null, // null, true (open tasks), 'all', 'unblocked', or a list in parentheses of the keywords to include
  useDeadline: ['event-if-not-todo', 'todo-due'],
  useScheduled: ['todo-start'],
  withTimestamps: 'active', // false, 'active', 'inactive' (only those) or true (both, and sexps)
  categories: ['local-tags', 'category'], // also 'all-tags' and 'todo-state'
  alarmTime: 0, // minutes before a timed event; 0 means none
  includeBody: true, // false, true or a number of characters
  includeSexps: true, // false leaves out diary sexp entries
  excludeTags: [], // headings with one of these tags are left out, with their subtrees
  archived: 'headline', // true exports archived trees in full, false and 'headline' leave them out
};

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const pad = (n, w = 2) => String(n).padStart(w, '0');
const ymd = (d) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
const dayName = (y, m, d) => DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
const addDays = (d, n) => new Date(d.getTime() + n * 86400000);

/** A timestamp's text without the delimiters, as { y, m, d, time: [h, min] | null, end: [h, min] | null, rep: { n, unit } | null }. */
function parseStamp(body) {
  const m = /^(\d{4})-(\d\d)-(\d\d)(?: [^\s\d][^\s]*)?(?: (\d\d?):(\d\d)(?:-(\d\d?):(\d\d))?)?/.exec(body);
  if (!m) return null;
  const r = /[.+]?\+(\d+)([hdwmy])/.exec(body.slice(m[0].length));
  return { y: +m[1], m: +m[2], d: +m[3], time: m[4] ? [+m[4], +m[5]] : null, end: m[6] ? [+m[6], +m[7]] : null, rep: r ? { n: +r[1], unit: r[2] } : null };
}
const UNIT = { h: 'HOURLY', d: 'DAILY', w: 'WEEKLY', m: 'MONTHLY', y: 'YEARLY' };

/** Local date-time of a stamp as a UTC Date (the value is not converted to any zone: iCalendar floating time). */
const stampDate = (s, t = s.time) => new Date(Date.UTC(s.y, s.m - 1, s.d, t?.[0] ?? 0, t?.[1] ?? 0));
const dtValue = (date, allDay) => (allDay ? `;VALUE=DATE:${ymd(date)}` : `:${ymd(date)}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}00`);

export const escape = (s) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Lines of more than 75 octets continue on the next line after a space. */
export function fold(s) {
  const enc = new TextEncoder();
  if (enc.encode(s).length <= 75) return s;
  const out = [];
  let cur = '';
  let limit = 75;
  for (const ch of s) {
    if (enc.encode(cur + ch).length > limit) { out.push(cur); cur = ''; limit = 74; }
    cur += ch;
  }
  out.push(cur);
  return out.join('\r\n ');
}

/** A stable identifier in the shape of a UUID, from a text. */
function uuidOf(seed) {
  let h = [0x811c9dc5, 0x01000193, 0x9747b28c, 0x85ebca6b];
  for (let i = 0; i < seed.length; i++) for (let k = 0; k < 4; k++) h[k] = Math.imul(h[k] ^ (seed.charCodeAt(i) + k), 0x01000193 + 2 * k) >>> 0;
  const hex = h.map((x) => x.toString(16).padStart(8, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** The lines of a heading's text that can hold timestamps: not comments, blocks of code or examples, fixed-width lines, drawers or keywords. */
function scannable(lines) {
  const out = [];
  let block = null;
  let drawer = false;
  for (const l of lines) {
    let m;
    if (block) { if (new RegExp(`^[ \\t]*#\\+end_${block}\\b`, 'i').test(l)) block = null; continue; }
    if (drawer) { if (/^[ \t]*:END:[ \t]*$/i.test(l)) drawer = false; continue; }
    if ((m = /^[ \t]*#\+begin_(\S+)/i.exec(l))) { if (/^(comment|src|example|export)$/i.test(m[1])) block = m[1]; continue; }
    if (/^[ \t]*#(\s|$)/.test(l) || /^[ \t]*#\+/.test(l) || /^[ \t]*:( |$)/.test(l)) continue;
    if (/^[ \t]*:[^\s:]+:[ \t]*$/.test(l) && !/^[ \t]*:END:/i.test(l)) { drawer = true; continue; }
    out.push(l);
  }
  return out;
}

const SEXP_ARGS = (s) => (/\(([^)]*)\)/.exec(s)?.[1] ?? '').trim().split(/\s+/).slice(1);
/** The dates of a diary sexp in either calendar style: [year, month, day] from three numbers. */
const ymdOf = (a, b, c) => (a > 31 ? [a, b, c] : calendarStyle.of() === 'european' ? [c, b, a] : [c, a, b]);

/** The events of one timestamp item: { start, end, allDay, rrule } or null. */
function stampEvent(item, today) {
  if (item.sexp) {
    const [name] = /^%%\((\S+)/.exec(item.sexp)?.slice(1) ?? [];
    const a = SEXP_ARGS(item.sexp).map(Number);
    if (name === 'diary-anniversary') {
      const [y, m, d] = ymdOf(a[0], a[1], a[2]);
      const start = new Date(Date.UTC(y + 1, m - 1, d));
      return { start, end: addDays(start, 1), allDay: true, rrule: `FREQ=YEARLY;INTERVAL=1;BYMONTH=${m};BYMONTHDAY=${String(d).padStart(2, '0')}`, sexp: true };
    }
    if (name === 'diary-cyclic') {
      const [y, m, d] = ymdOf(a[1], a[2], a[3]);
      const start = new Date(Date.UTC(y, m - 1, d));
      return { start, end: addDays(start, 1), allDay: true, rrule: `FREQ=DAILY;INTERVAL=${a[0]}`, sexp: true };
    }
    if (name === 'diary-block') {
      const [y1, m1, d1] = ymdOf(a[0], a[1], a[2]);
      const [y2, m2, d2] = a[0] > 31 ? ymdOf(a[3], a[4], a[5]) : ymdOf(a[3], a[4], a[5]);
      return { start: new Date(Date.UTC(y1, m1 - 1, d1)), end: addDays(new Date(Date.UTC(y2, m2 - 1, d2)), 1), allDay: true, rrule: null, sexp: true };
    }
    if (name === 'diary-float') {
      const [m, dow, n] = a;
      return { start: today, end: null, allDay: true, exdate: true, rrule: `FREQ=YEARLY;BYMONTH=${m};BYDAY=${n}${['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][dow]}`, sexp: true };
    }
    return null;
  }
  const a = parseStamp(item.from);
  if (!a) return null;
  const b = item.to ? parseStamp(item.to) : null;
  const allDay = !a.time;
  const start = stampDate(a);
  let end;
  if (b) end = allDay ? addDays(stampDate(b), 1) : stampDate(b);
  else if (allDay) end = addDays(start, 1);
  else if (a.end) end = stampDate(a, a.end);
  else end = new Date(start.getTime() + 2 * 3600000);
  const rep = a.rep;
  return { start, end, allDay, rrule: rep ? `FREQ=${UNIT[rep.unit]};INTERVAL=${rep.n}` : null };
}

/** The timestamps of some lines, in order: ranges as one item, inactive ones only when asked for, sexps only when all are asked for. */
function stampsOf(lines, withTimestamps, includeSexps = true) {
  const out = [];
  const re = /<%%\(([^>]*)\)>|(<|\[)(\d{4}-\d\d-\d\d[^>\]]*)(>|\])(?:--(<|\[)(\d{4}-\d\d-\d\d[^>\]]*)(>|\]))?/g;
  for (const l of lines) {
    for (const m of l.matchAll(re)) {
      if (m[1] !== undefined) { if (withTimestamps === true && includeSexps) out.push({ sexp: `%%(${m[1]})` }); continue; }
      const active = m[2] === '<';
      if (withTimestamps === 'inactive' ? active : !active && withTimestamps !== true) continue; // 'inactive takes only the inactive ones (conformance 0.1.239)
      out.push({ from: m[3], to: m[6] });
    }
  }
  return out;
}

/** The text of Org lines as the ASCII exporter prints it, without a trailing newline. */
/** Plain text for a title or a body; `head` carries the document's #+TITLE, #+MACRO and similar lines, so {{{macros}}} in it expand as in the whole document. */
const asText = (lines, width, head, title = 'X') => {
  // links to a heading or a target need the entry's own section, which is numbered 1; its title and the indent are taken off again (conformance 0.1.240)
  const wrap = lines.some((l) => /<<|\[\[[*#]|\[\[[^\]:]*\]/.test(l));
  const src = ['#+OPTIONS: f:nil', ...head, ...(wrap ? [`* ${title}`] : []), ...lines].join('\n'); // footnotes are left out
  let out = exportAscii(src, { body: true, width, charset: 'utf-8', linksToNotes: false });
  if (wrap) out = out.split('\n').slice(3).map((l) => l.replace(/^ {2}/, '')).join('\n');
  return out.replace(/\n+$/, '').replace(/[ \t]+$/gm, '');
};
/** Day names in the text come from the date, as the exporter prints timestamps. */
const fixDays = (s) => s.replace(/([<[])(\d{4})-(\d\d)-(\d\d)(?:(\s)[^\s\d>\]]+)?/g, (all, o, y, m, d, sep) => `${o}${y}-${m}-${d}${sep ?? ' '}${dayName(+y, +m, +d)}`);

const isoStamp = (date) => `${ymd(date)}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;

/**
 * The calendar for an Org text, as a string with CRLF line ends.
 * @param {string} text
 * @param {Partial<typeof ICS_DEFAULTS> & { name?: string, user?: string, timezone?: string, now?: Date }} [opts]
 */
export function exportIcs(text, opts = {}) {
  const c = { ...ICS_DEFAULTS, ...opts };
  text = expandDocument(text, opts);
  const o = exportSettings(text);
  const head = text.split('\n').filter((l) => /^#\+(?:TITLE|AUTHOR|EMAIL|DATE|MACRO|LINK):/i.test(l));
  const explicit = [...text.matchAll(/^[ \t]*#\+EXCLUDE_TAGS:[ \t]*(.*)$/gim)].flatMap((m) => m[1].trim().split(/\s+/).filter(Boolean));
  o.excludeTags = [...explicit, ...c.excludeTags]; // ox-icalendar leaves noexport alone (Org 9.7.11)
  if (c.archived === true || o.arch === true) o.arch = true;
  const { heads } = prepare(text.split('\n'), o, {});
  const now = c.now ?? new Date(0);
  const stamp = isoStamp(now);
  const category = (/^[ \t]*#\+CATEGORY:[ \t]*(.*?)[ \t]*$/im.exec(text)?.[1]) || c.name || 'org';
  const keepArchived = o.arch === true;
  const out = [];
  const add = (...ls) => out.push(...ls.map(fold));

  const calendarName = c.name ?? category;
  // an explicit nil timezone prints the abbreviation of the local zone, as Emacs does
  const zoneAbbr = (zone) => new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'short' }).formatToParts(now).find((p) => p.type === 'timeZoneName').value;
  const tz = c.timezone === null ? zoneAbbr(c.localZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone) : (c.timezone ?? 'UTC');
  const title = o.title ?? '';
  out.push('BEGIN:VCALENDAR', 'VERSION:2.0', `X-WR-CALNAME:${calendarName}`, 'PRODID:-//Serita//Org mode//EN', `X-WR-TIMEZONE:${tz}`, `X-WR-CALDESC:${title}`, 'CALSCALE:GREGORIAN');

  const open = (h) => h.todo && !o.doneKw.includes(h.todo);
  const blocked = (h) => h.children.some((k) => !k.dropped && (open(k) || blocked(k)));
  for (const h of heads) {
    if (h.dropped || (!keepArchived && h.tags.includes('ARCHIVE')) || (!keepArchived && h.parent && ancestorArchived(h))) continue;
    const lines = [...h.lines];
    let planning = '';
    const props = {};
    if (/^[ \t]*(?:SCHEDULED|DEADLINE|CLOSED):/.test(lines[0] ?? '')) planning = lines.shift();
    if (/^[ \t]*:PROPERTIES:[ \t]*$/i.test(lines[0] ?? '')) {
      const e = lines.findIndex((l) => /^[ \t]*:END:/i.test(l));
      for (const l of lines.slice(1, e)) { const p = /^[ \t]*:([^:\s]+):[ \t]*(.*)$/.exec(l); if (p) props[p[1].toUpperCase()] = p[2].trim(); }
      lines.splice(0, e + 1);
    }
    const deadline = /DEADLINE:[ \t]*<([^>]*)>/.exec(planning)?.[1];
    const scheduled = /SCHEDULED:[ \t]*<([^>]*)>/.exec(planning)?.[1];
    const isTodo = Boolean(h.todo);
    const isDone = isTodo && o.doneKw.includes(h.todo);
    const id = props.ID;
    const uuid = id ?? uuidOf(`${h.index}:${h.level}:${h.title}`);

    // the heading's categories
    const own = props.CATEGORY ?? category;
    const inherited = [];
    for (let p = h.parent; p; p = p.parent) inherited.unshift(...p.tags);
    const cats = [];
    for (const k of c.categories) {
      if (k === 'local-tags') cats.push(...h.tags);
      else if (k === 'all-tags') cats.push(...inherited, ...h.tags);
      else if (k === 'category') cats.push(own);
      else if (k === 'todo-state' && h.todo) cats.push(h.todo);
    }
    const catsLine = `CATEGORIES:${cats.join(',')}`;

    const summaryOf = () => props.SUMMARY ?? asText([h.title], 100000, head).split('\n')[0].replace(/(<\d{4}-[^>]+>|\[\d{4}-[^\]]+\]) /g, '$1  ');
    const body = (() => {
      if (props.DESCRIPTION !== undefined) return props.DESCRIPTION;
      if (c.includeBody === false || c.includeBody === 0) return '';
      let t = lines.length ? fixDays(asText(lines, 70, head, h.title)) : '';
      if (typeof c.includeBody === 'number') t = t.slice(0, c.includeBody);
      return t;
    })();
    const common = (summary, sexpEv) => {
      const r = [`SUMMARY:${escape(summary)}`];
      if (props.LOCATION) r.push(`LOCATION:${escape(props.LOCATION)}`);
      if (props.CLASS) r.push(`CLASS:${escape(props.CLASS)}`);
      if (body && !sexpEv) r.push(`DESCRIPTION:${escape(body)}`);
      if (!sexpEv) r.push(catsLine);
      return r;
    };
    const dtz = (d, allDay) => (props.TIMEZONE && !allDay ? `;TZID=${props.TIMEZONE}${dtValue(d, allDay)}` : dtValue(d, allDay)); // a TIMEZONE property names the zone of the entry's times (conformance 0.1.236)
    const alarm = (summary, allDay) => (c.alarmTime > 0 && !allDay ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escape(summary)}`, `TRIGGER:-P0DT${Math.floor(c.alarmTime / 60)}H${c.alarmTime % 60}M0S`, 'END:VALARM'] : []);

    const planned = (stampText, prefix, uid) => {
      const a = parseStamp(stampText);
      if (!a) return;
      const ev = stampEvent({ from: stampText });
      const sum = `${prefix}${summaryOf()}`;
      add('BEGIN:VEVENT', `DTSTAMP:${stamp}`, `UID:${uid}-${uuid}`, `DTSTART${dtz(ev.start, ev.allDay)}`, `DTEND${dtz(ev.end, ev.allDay)}`, ...(ev.rrule ? [`RRULE:${ev.rrule}`] : []), ...common(sum), ...alarm(sum, ev.allDay), 'END:VEVENT');
    };
    const kws = typeof c.includeTodo === 'string' && /^'?\(/.test(c.includeTodo) ? [...c.includeTodo.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]) : null; // a list of keywords in double quotes: the entries in those states; a bare symbol names none (conformance 0.1.238)
    const wants = kws ? kws.includes(h.todo) : c.includeTodo === 'all' ? isTodo : c.includeTodo === 'unblocked' ? isTodo && !blocked(h) : c.includeTodo ? isTodo && !isDone : false;
    const use = (list, key) => list.includes(key);
    const evFor = (list) => (use(list, 'event-if-todo') && isTodo) || (use(list, 'event-if-todo-not-done') && isTodo && !isDone) || (use(list, 'event-if-not-todo') && !isTodo);
    if (deadline && !(wants && use(c.useDeadline, 'todo-due')) && evFor(c.useDeadline)) planned(deadline, 'DL: ', 'DL');
    if (scheduled && !(wants && use(c.useScheduled, 'todo-start')) && evFor(c.useScheduled)) planned(scheduled, 'S: ', 'SC');

    // timestamps in the title and the text
    if (c.withTimestamps) {
      const items = stampsOf([h.title, ...scannable(lines)], c.withTimestamps, c.includeSexps);
      items.forEach((item, n) => {
        const ev = stampEvent(item, new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())));
        if (!ev) return;
        const sum = summaryOf();
        add('BEGIN:VEVENT', `DTSTAMP:${stamp}`, `UID:TS${n + 1}-${uuid}`, `DTSTART${dtz(ev.start, ev.allDay)}`, ...(ev.end ? [`DTEND${dtz(ev.end, ev.allDay)}`] : []), ...(ev.exdate ? [`EXDATE${dtValue(ev.start, ev.allDay)}`] : []), ...(ev.rrule ? [`RRULE:${ev.rrule}`] : []), ...common(sum, ev.sexp), ...alarm(sum, ev.allDay), 'END:VEVENT');
      });
    }

    // the task
    if (wants) {
      const r = ['BEGIN:VTODO', `UID:TODO-${uuid}`, `DTSTAMP:${stamp}`];
      let rrule = null;
      if (scheduled && use(c.useScheduled, 'todo-start')) { const ev = stampEvent({ from: scheduled }); r.push(`DTSTART${dtz(ev.start, ev.allDay)}`); rrule = ev.rrule ?? null; }
      if (deadline && use(c.useDeadline, 'todo-due')) {
        const ev = stampEvent({ from: deadline });
        // a repeating deadline with no start begins 14 days (the deadline warning) before the due date (conformance 0.1.239)
        if (ev.rrule && !r.some((l) => l.startsWith('DTSTART'))) r.push(`DTSTART${dtz(addDays(ev.start, -14), ev.allDay)}`);
        r.push(`DUE${dtz(ev.start, ev.allDay)}`); rrule ??= ev.rrule ?? null;
      }
      if (rrule) r.push(`RRULE:${rrule}`);
      r.push(...common(summaryOf()));
      const pri = h.priority ? 1 + 4 * (h.priority.toUpperCase().charCodeAt(0) - 65) : 5;
      r.push('SEQUENCE:1', `PRIORITY:${pri}`, `STATUS:${isDone ? 'COMPLETED' : 'NEEDS-ACTION'}`, 'END:VTODO');
      add(...r);
    }
  }
  out.push('END:VCALENDAR');
  return `${out.join('\r\n')}\r\n`;
}

function ancestorArchived(h) {
  for (let p = h.parent; p; p = p.parent) if (p.tags.includes('ARCHIVE')) return true;
  return false;
}
