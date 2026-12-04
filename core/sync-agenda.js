// The agenda as a calendar: every entry the Agenda shows for a span of days becomes one event, so what the agenda is set to show decides
// what is synced. Completed items and the overdue and warning entries are left out. Our own conversion; the agenda comes from core/agenda.js.

import { bodyOf } from './body.js';
import { propertiesOf } from './properties.js';
import { analyze } from './outline.js';
import { escape, fold } from './export-ics.js';
import { hash } from './sync.js';

const pad = (n, w = 2) => String(n).padStart(w, '0');
const ymd = (d) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
const LATE = /^(?:Sched\.|In\s+\d+ d\.:|\d+ d\. ago:)/;

/**
 * The iCalendar text of an agenda view, with CRLF line ends.
 * @param {{ days: { date: Date, entries: object[] }[] }} view from agenda()
 * @param {{ name: string, text: string }[]} files the files the agenda was made from
 * @param {{ now: Date, alarm?: number, includeBody?: boolean|number, excludeTags?: string[], name?: string }} o
 */
export function agendaIcs(view, files, { now, alarm = 0, includeBody = true, excludeTags = [], name = 'agenda' }) {
  const stamp = `${ymd(now)}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
  const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', `X-WR-CALNAME:${name}`, 'PRODID:-//Serita//Org mode//EN', 'CALSCALE:GREGORIAN'];
  const headings = new Map(); // file index: the lines of its headings; an entry on any other line (a sexp line, say) has no properties or body of its own
  const atHeading = (fi, line) => { if (!headings.has(fi)) headings.set(fi, new Set(analyze(files[fi].text).heads.map((h) => h.line))); return headings.get(fi).has(line); };
  for (const day of view.days) {
    for (const e of day.entries) {
      if (e.done || LATE.test((e.label ?? '').trim())) continue;
      if ([...(e.tags ?? []), ...(e.itags ?? [])].some((t) => excludeTags.includes(t))) continue;
      const file = e.file >= 0 ? files[e.file] : null;
      const summary = e.text || e.title;
      const uid = `${hash(`${file?.name ?? 'diary'}:${e.line}:${e.kind}:${ymd(day.date)}:${e.time ?? ''}:${summary}`)}@serita`;
      const until = /-(\d{1,2}):(\d\d)/.exec(e.clock ?? '');
      const at = (hhmm) => `${ymd(day.date)}T${hhmm.replace(':', '')}00`;
      const next = new Date(day.date.getTime() + 86400000);
      const lines = ['BEGIN:VEVENT', `DTSTAMP:${stamp}`, `UID:${uid}`];
      if (e.time) {
        lines.push(`DTSTART:${at(e.time)}`);
        if (until) lines.push(`DTEND:${at(`${pad(+until[1])}:${until[2]}`)}`);
      } else lines.push(`DTSTART;VALUE=DATE:${ymd(day.date)}`, `DTEND;VALUE=DATE:${ymd(next)}`);
      lines.push(`SUMMARY:${escape(summary)}`);
      const cats = [...(e.tags ?? []), ...(file && e.category ? [e.category] : [])];
      if (cats.length) lines.push(`CATEGORIES:${cats.map(escape).join(',')}`);
      if (file && atHeading(e.file, e.line)) {
        const loc = propertiesOf(file.text, e.line).find(([k]) => k.toUpperCase() === 'LOCATION')?.[1];
        if (loc) lines.push(`LOCATION:${escape(loc)}`);
        if (includeBody) {
          const body = bodyOf(file.text, e.line).split('\n').filter((l) => !/^\s*[<[]\d{4}-\d\d-\d\d[^>\]]*[>\]]\s*$/.test(l)).join('\n').trim(); // a line that is only a timestamp is the event itself
          const cut = typeof includeBody === 'number' ? body.slice(0, includeBody) : body;
          if (cut) lines.push(`DESCRIPTION:${escape(cut)}`);
        }
      }
      if (alarm > 0 && e.time) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escape(summary)}`, `TRIGGER:-PT${alarm}M`, 'END:VALARM');
      lines.push('END:VEVENT');
      out.push(...lines);
    }
  }
  out.push('END:VCALENDAR');
  return `${out.map(fold).join('\r\n')}\r\n`;
}
