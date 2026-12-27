// iCalendar to Org: each VEVENT and VTODO becomes a heading. Emacs has no importer for Org (its icalendar-import-file writes diary
// entries), so this is Serita's own design, the inverse of what core/export-ics.js writes; nothing here is checked against an oracle.

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const pad = (n) => String(n).padStart(2, '0');
const UNITS = { YEARLY: 'y', MONTHLY: 'm', WEEKLY: 'w', DAILY: 'd', HOURLY: 'h' };

/** The content lines of a calendar, unfolded: [{name, params, value}]. */
export function parseIcs(text) {
  const raw = text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n').filter(Boolean);
  return raw.map((l) => {
    const colon = l.search(/:(?=(?:[^"]*"[^"]*")*[^"]*$)/);
    if (colon < 0) return null;
    const [name, ...ps] = l.slice(0, colon).split(';');
    const params = {};
    for (const p of ps) { const [k, v = ''] = p.split('='); params[k.toUpperCase()] = v.replace(/"/g, ''); }
    return { name: name.toUpperCase(), params, value: l.slice(colon + 1) };
  }).filter(Boolean);
}
const unescape = (v) => v.replace(/\\([nN,;\\])/g, (_, c) => (c === 'n' || c === 'N' ? '\n' : c));

/** A date or date-time value as [y, m, d, hh, mm] (the time absent for a date). */
function when(v) {
  const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d))?/.exec(v);
  return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? null : +m[4], m[5] === undefined ? null : +m[5]] : null;
}
const day = (w) => DAYS[new Date(Date.UTC(w[0], w[1] - 1, w[2])).getUTCDay()];
const date = (w) => `${w[0]}-${pad(w[1])}-${pad(w[2])} ${day(w)}`;
const clock = (w) => (w[3] === null ? '' : ` ${pad(w[3])}:${pad(w[4])}`);
const repeater = (rule) => {
  if (!rule) return '';
  const p = Object.fromEntries(rule.split(';').map((x) => x.split('=')));
  const u = UNITS[p.FREQ];
  return u ? ` +${p.INTERVAL ?? 1}${u}` : '';
};
const nextDay = (w) => { const d = new Date(Date.UTC(w[0], w[1] - 1, w[2] + 1)); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), null, null]; };

/** The Org text of a calendar: one heading per event or task. */
export function importIcs(text) {
  const props = parseIcs(text);
  const out = [];
  let cur = null;
  for (const p of props) {
    if (p.name === 'BEGIN' && (p.value === 'VEVENT' || p.value === 'VTODO')) { cur = { kind: p.value, list: [] }; continue; }
    if (p.name === 'END' && cur && p.value === cur.kind) { out.push(heading(cur)); cur = null; continue; }
    if (cur && !(p.name === 'BEGIN' || p.name === 'END')) { if (!cur.alarm) cur.list.push(p); }
    if (cur && p.name === 'BEGIN' && p.value === 'VALARM') cur.alarm = true;
    if (cur && p.name === 'END' && p.value === 'VALARM') cur.alarm = false;
  }
  return out.join('');
}

/**
 * Text someone else wrote stays text: a zero width space, Org's escape character, goes before what would make a heading, a block or another keyword line, a drawer or a
 * Lisp expression the agenda runs.
 */
const guarded = (s) => s.replace(/^(\*+[ \t]|[ \t]*#\+|[ \t]*:[\w-]+:[ \t]*$|%%\()/gm, '\u200b$1').replace(/<%%\(/g, '<\u200b%%(');

function heading({ kind, list }) {
  const get = (n) => list.find((p) => p.name === n);
  const val = (n) => { const p = get(n); return p ? unescape(p.value) : ''; };
  const start = get('DTSTART') && when(get('DTSTART').value);
  const end = get('DTEND') && when(get('DTEND').value);
  const due = get('DUE') && when(get('DUE').value);
  const rep = repeater(get('RRULE')?.value);
  const stamp = (w, r = '') => `<${date(w)}${clock(w)}${r}>`;
  const cats = val('CATEGORIES').split(',').map((s) => s.trim().replace(/[^\w@#%]+/g, '_')).filter(Boolean);
  const tags = cats.length ? ` :${cats.join(':')}:` : '';
  let title = guarded(val('SUMMARY').replace(/\s*\n\s*/g, ' ')) || '(no title)';
  const props = [];
  if (val('LOCATION')) props.push(['LOCATION', val('LOCATION')]);
  if (val('UID') && !/^(?:TS\d+|TODO|DL|SC)-[0-9a-f-]{36}$/.test(val('UID'))) props.push(['ID', val('UID')]);
  const body = val('DESCRIPTION');
  let head = '';
  let lines = [];
  if (kind === 'VTODO') {
    const done = /^COMPLETED$/i.test(val('STATUS'));
    const pr = Number(val('PRIORITY'));
    const pri = pr >= 1 && pr <= 9 && pr !== 5 ? `[#${'ABC'[Math.min(2, Math.floor((pr - 1) / 4))]}] ` : '';
    head = `${done ? 'DONE' : 'TODO'} ${pri}`;
    const planning = [];
    if (start) planning.push(`SCHEDULED: ${stamp(start, rep)}`);
    if (due) planning.push(`DEADLINE: ${stamp(due)}`);
    if (planning.length) lines.push(planning.join(' '));
  } else if (start) {
    let s = stamp(start, rep);
    if (end) {
      const last = start[3] === null ? nextDay(start) : null;
      const same = start[3] === null ? end[0] === last[0] && end[1] === last[1] && end[2] === last[2] : false;
      if (!same) {
        const to = start[3] === null ? (() => { const d = new Date(Date.UTC(end[0], end[1] - 1, end[2] - 1)); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), null, null]; })() : end;
        const sameDay = start[3] !== null && start[0] === to[0] && start[1] === to[1] && start[2] === to[2];
        s = sameDay ? `<${date(start)} ${pad(start[3])}:${pad(start[4])}-${pad(to[3])}:${pad(to[4])}${rep}>` : `${stamp(start, rep)}--${stamp(to)}`;
      }
    }
    lines.push(s);
  }
  const block = [`* ${head}${title}${tags}`, ...lines];
  if (props.length) block.push(':PROPERTIES:', ...props.map(([k, v]) => `:${k}: ${v.replace(/\n/g, ' ')}`), ':END:');
  if (body) block.push(guarded(body));
  return `${block.join('\n')}\n`;
}
