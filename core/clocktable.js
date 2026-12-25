// Clock sums and the clocktable dynamic block: the minutes clocked under every heading, a table of them, and updating
// "#+BEGIN: clocktable ..." blocks. Written from the Org manual and results recorded from Emacs 30.1
// (oracle v0.1.111 x3-ct-*, x3-sum-*); no Emacs or Org source was read.

import { splitLines } from './parse.js';
import { analyze } from './outline.js';
import { fileCategory as fileCategoryOf } from './setupfile.js';
import { alignLines, sortRows } from './table.js';
import { recalc } from './tblfm.js';
import { formatStamp, parseDate } from './timestamp.js';
import { propertiesOf } from './properties.js';
import { matcher } from './sparse.js';
import { tagsOf } from './inherit.js';
import { isoWeek } from './datetree.js';
import { fromMinutes } from './duration.js';
import { columnViewBody } from './columns.js';

const CLOCK = /^[ \t]*CLOCK:[ \t]*\[(\d{4})-(\d\d)-(\d\d)(?: [^\]\d]*)? (\d\d):(\d\d)\]--\[(\d{4})-(\d\d)-(\d\d)(?: [^\]\d]*)? (\d\d):(\d\d)\]/;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const two = (n) => String(n).padStart(2, '0');
const utc = (y, mo, d, h = 0, mi = 0) => new Date(Date.UTC(y, mo, d, h, mi));
const day = (d) => utc(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
const addDays = (d, n) => new Date(d.getTime() + n * 86400000);
const addMonths = (d, n) => utc(d.getUTCFullYear(), d.getUTCMonth() + n, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes());

/** The minutes each heading's subtree has clocked inside [from, to): a Map from the heading's line to the minutes (headings with none are left out). Open clocks do not count. */
export function clockSum(text, { from = null, to = null, heads = null } = {}) {
  const a = analyze(text);
  const lines = splitLines(text);
  const list = heads ?? a.heads;
  const own = new Map();
  for (const h of a.heads) {
    let m = 0;
    for (let i = h.line + 1; i < h.bodyEnd; i++) {
      const c = CLOCK.exec(lines[i].text);
      if (!c) continue;
      let s = utc(+c[1], +c[2] - 1, +c[3], +c[4], +c[5]).getTime();
      let e = utc(+c[6], +c[7] - 1, +c[8], +c[9], +c[10]).getTime();
      if (from) s = Math.max(s, from.getTime());
      if (to) e = Math.min(e, to.getTime());
      if (e > s) m += (e - s) / 60000;
    }
    if (m > 0) own.set(h.line, m);
  }
  const sub = new Map();
  for (const h of list) {
    let m = 0;
    for (const [line, v] of own) if (line >= h.line && line < h.end) m += v;
    if (m > 0) sub.set(h.line, m);
  }
  return { own, sub };
}

// ---- the parameters of a block ----------------------------------------------------------------------------------------------------

/** Reads `#+BEGIN: name :key value ...` into { name, params: Map(key -> value) }; a value is a string, the symbol text, or a list of strings. */
export function readBegin(line) {
  const m = /^[ \t]*#\+BEGIN:[ \t]*(\S+)[ \t]*(.*)$/i.exec(line);
  if (!m) return null;
  const params = new Map();
  const src = m[2];
  const re = /:(\S+)|"((?:[^"\\]|\\.)*)"|(\((?:[^()"]|"(?:[^"\\]|\\.)*")*\))|([^\s:"()][^\s"()]*)/g;
  let key = null;
  for (let t = re.exec(src); t; t = re.exec(src)) {
    if (t[1] !== undefined) { if (params.has(t[1]) && !/^clocktable$/i.test(m[1])) { key = null; continue; } key = t[1]; params.set(key, true); continue; } // a key given twice keeps its first value, except in a clock table, where the last one counts (conformance 0.1.236)
    if (key === null) continue;
    if (params.get(key) !== true) continue;
    if (t[2] !== undefined) params.set(key, JSON.parse(`"${t[2]}"`));
    else if (t[3] !== undefined) params.set(key, [...t[3].matchAll(/"((?:[^"\\]|\\.)*)"|([^\s()"]+)/g)].map((x) => x[1] ?? { sym: x[2] }));
    else params.set(key, { sym: t[4] });
  }
  return { name: m[1], params };
}
const sym = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v.sym : v);
const isNil = (v) => v === undefined || sym(v) === 'nil' || v === false;
const truthy = (v) => !isNil(v);
const strList = (v) => (Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? x : x.sym)) : []);
/** :maxlevel as Org reads it: 2 when absent, 3 when nil, a number, anything else is a type error. */
function maxLevelOf(p) {
  if (!p.has('maxlevel')) return 2;
  const v = p.get('maxlevel');
  if (typeof v === 'string' || Array.isArray(v)) throw new Error(`Wrong type argument: number-or-marker-p, ${JSON.stringify(v)}`);
  if (isNil(v) || v === true) return 3;
  return num(v, 3);
}
const num = (v, d) => { const s = sym(v); const n = typeof s === 'number' ? s : Number(s); return s === undefined || Number.isNaN(n) ? d : n; };

// ---- ranges ---------------------------------------------------------------------------------------------------------------------

const stamp = (d, dow = true) => `[${d.getUTCFullYear()}-${two(d.getUTCMonth() + 1)}-${two(d.getUTCDate())}${dow ? ` ${DAYS[d.getUTCDay()].slice(0, 3)}` : ''}]`;

function weekStart(d, wstart) { const back = (d.getUTCDay() - wstart + 7) % 7; return addDays(day(d), -back); }
function monthStart(d, mstart) { return utc(d.getUTCFullYear(), d.getUTCMonth(), mstart); }

/** The text of :tstart / :tend: a date and optionally a time, in <>, [] or bare, or a relative date such as -1w. */
function readTime(v, now) {
  if (v instanceof Date) return v;
  const raw = String(sym(v));
  const s = raw.replace(/^[<[]|[>\]]$/g, '').trim();
  const m = /^(\d{4})-(\d\d)-(\d\d)(?:\s+[A-Za-z.]+)?(?:\s+(\d{1,2}):(\d\d))?$/.exec(s);
  if (m) return utc(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0));
  if (!/^[<[]/.test(raw)) return null; // a bare text that is not a date leaves the range open
  try { const p = parseDate(s, day(now), day(now)); return p.date; } catch { throw new Error(`Invalid time: ${s}`); }
}

/** :block as a range: { from, to, text } (the text goes in the caption), or null for none. */
export function blockRange(spec, now, wstart = 1, mstart = 1) {
  const b = String(sym(spec));
  const today = day(now);
  const dayText = (d) => `${DAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${two(d.getUTCDate())}, ${d.getUTCFullYear()}`;
  const weekText = (d) => { const [y, w] = isoWeek(d); return `week ${y}-W${two(w)}`; };
  const monthText = (d) => `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  const ordinal = (n) => ['1st', '2nd', '3rd', '4th'][n - 1];
  const dayR = (d) => ({ from: d, to: addDays(d, 1), text: dayText(d) });
  const weekR = (d) => ({ from: d, to: addDays(d, 7), text: weekText(d) });
  const monthR = (d) => ({ from: d, to: addMonths(d, 1), text: monthText(d) });
  const quarterR = (y, q) => ({ from: utc(y, 3 * (q - 1), 1), to: utc(y, 3 * q, 1), text: `${ordinal(q)} quarter of ${y}` });
  const yearR = (y) => ({ from: utc(y, 0, 1), to: utc(y + 1, 0, 1), text: `the year ${y}` });
  let m = /^(today|thisweek|thismonth|thisyear)([-+]\d+)?$/.exec(b);
  if (m) {
    const n = Number(m[2] ?? 0);
    if (m[1] === 'today') return dayR(addDays(today, n));
    if (m[1] === 'thisweek') return weekR(addDays(weekStart(today, wstart), 7 * n));
    if (m[1] === 'thismonth') return monthR(addMonths(monthStart(today, mstart), n));
    return yearR(today.getUTCFullYear() + n);
  }
  switch (b) {
    case 'yesterday': return dayR(addDays(today, -1));
    case 'lastweek': return weekR(addDays(weekStart(today, wstart), -7));
    case 'lastmonth': return monthR(addMonths(monthStart(today, mstart), -1));
    case 'lastyear': return yearR(today.getUTCFullYear() - 1);
    case 'untilnow': return { from: null, to: null, text: 'now' };
    default: break;
  }
  if ((m = /^(\d{4})$/.exec(b))) return yearR(+m[1]);
  if ((m = /^(\d{4})-[Qq]([1-4])$/.exec(b))) return quarterR(+m[1], +m[2]);
  if ((m = /^(\d{4})-(\d\d)$/.exec(b))) return monthR(utc(+m[1], +m[2] - 1, mstart));
  if ((m = /^(\d{4})-W(\d\d?)$/i.exec(b))) {
    const jan4 = utc(+m[1], 0, 4);
    const monday = addDays(jan4, -((jan4.getUTCDay() + 6) % 7) + (+m[2] - 1) * 7);
    return weekR(weekStart(monday, wstart));
  }
  if ((m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(b))) return dayR(utc(+m[1], +m[2] - 1, +m[3]));
  throw new Error(`No such time block ${b}`);
}

const STEPS = { day: 'Daily report: ', week: 'Weekly report starting on: ', month: 'Monthly report starting on: ', quarter: 'Quarterly report starting on: ', year: 'Annual report starting on: ' };

function steps(unit, from, to, wstart, mstart) {
  const out = [];
  let cur = unit === 'week' ? weekStart(from, wstart) : unit === 'month' ? monthStart(from, mstart) : unit === 'quarter' ? utc(from.getUTCFullYear(), 3 * Math.floor(from.getUTCMonth() / 3), 1) : unit === 'year' ? utc(from.getUTCFullYear(), 0, 1) : day(from);
  while (cur < to) {
    const next = unit === 'week' ? addDays(cur, 7) : unit === 'month' ? addMonths(cur, 1) : unit === 'quarter' ? addMonths(cur, 3) : unit === 'year' ? addMonths(cur, 12) : addDays(cur, 1);
    out.push({ from: cur < from ? from : cur, to: next > to ? to : next, label: `${STEPS[unit]}${stamp(cur < from ? from : cur)}` });
    cur = next;
  }
  return out;
}

// ---- the words of the table -----------------------------------------------------------------------------------------------------

// The English words are what Emacs writes and what a later update looks for; the others are our own translations.
const WORDS = {
  en: { file: 'File', level: 'L', timestamp: 'Timestamp', headline: 'Headline', time: 'Time', all: 'ALL', total: 'Total time', fileTime: 'File time', caption: 'Clock summary at' },
  de: { file: 'Datei', timestamp: 'Zeitstempel', headline: 'Überschrift', time: 'Zeit', all: 'ALLE', total: 'Gesamtzeit', fileTime: 'Zeit der Datei', caption: 'Zeitübersicht vom' },
  fr: { file: 'Fichier', timestamp: 'Date et heure', headline: 'Titre', time: 'Temps', all: 'TOUS', total: 'Temps total', fileTime: 'Temps du fichier', caption: 'Relevé des temps du' },
  es: { file: 'Archivo', timestamp: 'Fecha y hora', headline: 'Título', time: 'Tiempo', all: 'TODOS', total: 'Tiempo total', fileTime: 'Tiempo del archivo', caption: 'Resumen de tiempos del' },
  nl: { file: 'Bestand', timestamp: 'Tijdstempel', headline: 'Kop', time: 'Tijd', all: 'ALLE', total: 'Totale tijd', fileTime: 'Tijd van bestand', caption: 'Tijdoverzicht van' },
};
const wordsFor = (lang) => ({ ...WORDS.en, ...(WORDS[lang] ?? {}) });

// ---- one table --------------------------------------------------------------------------------------------------------------------

const linkText = (s) => s.replace(/\[\[([^\]]*)\](?:\[([^\]]*)\])?\]/g, (_, t, d) => d ?? t);
const esc = (s) => s.replace(/[[\]]/g, (c) => `\\${c}`);
const baseName = (n) => n.replace(/^.*[:/]/, '').replace(/\.[^.]*$/, '');

function entriesOf(file, range, p, scopeHeads) {
  const { name, text } = file;
  const a = analyze(text);
  const lines = splitLines(text);
  const { own: own0, sub: sub0 } = clockSum(text, range);
  const maxlevel = maxLevelOf(p);
  let test = () => true;
  if (truthy(p.get('match')) && typeof p.get('match') === 'string') test = matcher(p.get('match'), a);
  // with a match only the clocks of the matching headings count; a heading shows the sum of those in its subtree
  let own = own0;
  let sub = sub0;
  if (truthy(p.get('match')) && typeof p.get('match') === 'string') {
    own = new Map();
    for (const h of a.heads) if (own0.has(h.line) && test(h, text)) own.set(h.line, own0.get(h.line));
    sub = new Map();
    for (const h of a.heads) { let m = 0; for (const [line, v] of own) if (line >= h.line && line < h.end) m += v; if (m > 0) sub.set(h.line, m); }
  }
  const fileCategory = fileCategoryOf(text) ?? baseName(name);
  const propsWanted = strList(p.get('properties'));
  const propText = (h, prop) => {
    if (prop.toUpperCase() === 'ITEM') return h.title;
    if (prop.toUpperCase() === 'TODO') return h.todo ?? '';
    if (prop.toUpperCase() === 'TAGS') return h.tags.length ? `:${h.tags.join(':')}:` : '';
    if (prop.toUpperCase() === 'PRIORITY') return h.priority ?? '';
    if (prop.toUpperCase() === 'CATEGORY') {
      for (let x = h; x; x = x.parent) { const q = propertiesOf(text, x.line, lines).find(([n]) => n.toUpperCase() === 'CATEGORY'); if (q) return q[1]; }
      return fileCategory;
    }
    return propertiesOf(text, h.line, lines).find(([n]) => n.toUpperCase() === prop.toUpperCase())?.[1] ?? '';
  };
  const stampOf = (h) => {
    let drawer = false;
    for (let i = h.line + 1; i < h.bodyEnd; i++) {
      const t = lines[i].text;
      if (/^[ \t]*:[^\s:]+:[ \t]*$/.test(t)) { drawer = !/^[ \t]*:END:/i.test(t); continue; }
      if (drawer || /^[ \t]*(?:CLOCK:|SCHEDULED:|DEADLINE:|CLOSED:)/.test(t)) continue;
      const m = /<(\d{4}-\d\d-\d\d[^>]*)>/.exec(t);
      if (m) return `<${m[1]}>`;
    }
    return '';
  };
  const heads = scopeHeads ?? a.heads;
  const rows = [];
  let total = 0;
  for (const h of heads) {
    total += own.get(h.line) ?? 0;
    const minutes = sub.get(h.line);
    if (!minutes || h.level > maxlevel) continue;
    rows.push({
      level: h.level, minutes, title: h.title, tags: [...tagsOf(h)],
      props: propsWanted.map((q) => propText(h, q)), stamp: truthy(p.get('timestamp')) ? stampOf(h) : '', name,
    });
  }
  return { name, rows, total };
}

function table(files, range, p, ctx, w, multi) {
  const maxlevel = maxLevelOf(p);
  const hideFiles = truthy(p.get('hidefiles'));
  const tags = truthy(p.get('tags'));
  const compact = truthy(p.get('compact'));
  const showLevel = truthy(p.get('level')) && !compact;
  const stampOn = truthy(p.get('timestamp'));
  const props = strList(p.get('properties'));
  const emph = truthy(p.get('emphasize'));
  const indent = isNil(p.get('indent')) && p.has('indent') ? false : true;
  const link = truthy(p.get('link'));
  const narrow = p.has('narrow') ? String(sym(p.get('narrow'))) : '';
  const percent = sym(p.get('formula')) === '%';
  const formulaText = typeof p.get('formula') === 'string' ? p.get('formula') : null;
  const sets = files.map((f) => entriesOf(f, range, p, f.heads));
  const kept = truthy(p.get('fileskip0')) ? sets.filter((s) => s.total > 0) : sets;
  const all = kept.flatMap((s) => s.rows);
  const grand = kept.reduce((m, s) => m + s.total, 0);
  const deepest = all.reduce((m, r) => Math.max(m, r.level), 0);
  const cap = compact ? 1 : Math.min(maxlevel, p.has('tcolumns') ? num(p.get('tcolumns'), 100) : 100);
  const ntcol = Math.max(1, Math.min(cap, deepest));
  const dur = (m) => fromMinutes(m, ctx.durationFormat);
  const wrap = (level, s) => (emph && s !== '' ? ({ 1: `*${s}*`, 2: `/${s}/` }[level] ?? s) : s);
  const showFile = multi && !hideFiles;
  const lead = [showFile ? 1 : 0, showLevel ? 1 : 0, stampOn ? 1 : 0, tags ? 1 : 0, props.length];
  const nLead = lead.reduce((m, x) => m + x, 0);
  const pad = (n) => Array(n).fill('');
  const row = (file, level, stamp, tg, pv, headline, times, pct) => [
    ...(showFile ? [file] : []), ...(showLevel ? [level] : []), ...(stampOn ? [stamp] : []), ...(tags ? [tg] : []), ...pv, headline, ...times, ...(percent ? [pct] : [])];
  const header = row(w.file, w.level, w.timestamp, 'Tags', props, w.headline, [w.time, ...pad(ntcol - 1)], '%');
  const out = [];
  if (narrow && !narrow.endsWith('!')) {
    const cookie = pad(header.length); cookie[nLead] = `<${narrow}>`; out.push(cookie);
  }
  out.push(header, 'hline');
  const timeCells = (level, text) => { const t = pad(ntcol); t[Math.min(level, ntcol) - 1] = text; return t; };
  const pc = (m) => (grand > 0 ? (m / grand * 100).toFixed(1) : '0.0');
  // "ALL" marks the total of several files: in the first column after the file's, else ahead of the heading
  const allCell = multi && !hideFiles;
  const first = [showLevel, stampOn, tags, props.length > 0].findIndex(Boolean);
  const totalRow = row('', allCell && first === 0 ? w.all : '', allCell && first === 1 ? w.all : '', allCell && first === 2 ? w.all : '', props.map((_, i) => (allCell && first === 3 && i === 0 ? w.all : '')), `${allCell && first < 0 ? `${w.all} ` : ''}*${w.total}*`, [`*${dur(grand)}*`, ...pad(ntcol - 1)], percent ? '100.0' : '');
  out.push(totalRow);
  const limit = narrow.endsWith('!') ? Number.parseInt(narrow, 10) : null;
  if (grand > 0) out.push('hline');
  let firstFile = true;
  for (const s of kept) {
    if (!(grand > 0)) break;
    if (multi) { if (!firstFile) out.push('hline'); firstFile = false; }
    if (multi && !hideFiles) out.push(row(s.name.replace(/^.*\//, ''), '', '', '', props.map(() => ''), `*${w.fileTime}*`, [`*${dur(s.total)}*`, ...pad(ntcol - 1)], percent ? pc(s.total) : ''));
    for (const r of s.rows) {
      let title = r.title;
      if (limit !== null && linkText(title).length > limit) title = `${linkText(title).slice(0, Math.max(limit - 3, 0))}...`;
      const shown = link ? `[[file:${r.name}::*${esc(r.title)}][${linkText(title)}]]` : title;
      const head = `${indent && r.level > 1 ? `\\_${' '.repeat(2 * (r.level - 1))}` : ''}${link ? shown : wrap(r.level, shown)}`;
      out.push(row('', String(r.level), r.stamp, r.tags.join(', '), r.props, head, timeCells(r.level, wrap(r.level, dur(r.minutes))), percent ? pc(r.minutes) : ''));
    }
  }
  return { lines: out.map((r) => (r === 'hline' ? '|-' : `| ${r.join(' | ')} |`)), formula: formulaText, grand };
}

/** :sort (COLUMN . ?TYPE): the rows below the total are sorted by that column the way C-c ^ would sort them. */
const sortSpec = (v) => (Array.isArray(v) && v.length >= 3 && /^\d+$/.test(String(sym(v[0]))) && /^\?[a-zA-Z]$/.test(String(sym(v[2]))) ? { col: Number(sym(v[0])), kind: String(sym(v[2])).slice(1) } : null);
function sortTable(lines, spec) {
  const rules = lines.map((l, i) => (/^\|-/.test(l) ? i : -1)).filter((i) => i >= 0);
  if (rules.length < 2 || rules[1] + 1 >= lines.length) return lines;
  const row = lines[rules[1] + 1];
  const bars = [...row].map((c, i) => (c === '|' ? i : -1)).filter((i) => i >= 0);
  if (spec.col < 1 || spec.col >= bars.length) return lines;
  return sortRows(lines.join('\n'), rules[1] + 1, bars[spec.col - 1] + 2, spec.kind).text.split('\n');
}

const tableText = (t, sort = null) => {
  const aligned = sort ? sortTable(alignLines(t.lines), sort) : alignLines(t.lines);
  if (!t.formula) return aligned;
  // :formula is applied to the table as a #+TBLFM line would be; a formula that cannot be applied leaves the table as it is
  const lines = [...aligned, `#+TBLFM: ${t.formula}`];
  const r = recalc(lines.join('\n'), lines.length - 1);
  return r.error ? lines : r.text.split('\n');
};

// ---- the block --------------------------------------------------------------------------------------------------------------------

/**
 * The lines the clocktable block puts between its #+BEGIN and #+END lines.
 * @param {{ params: Map<string, any> }} block
 * @param {{ text: string, fileName: string, line: number, now: Date, files?: Map<string, string>, agenda?: string[], durationFormat?: any }} ctx
 */
export function clockTableBody(block, ctx) {
  const p = block.params;
  const wstart = num(p.get('wstart'), 1);
  const mstart = num(p.get('mstart'), 1);
  maxLevelOf(p);
  const w = wordsFor(typeof p.get('lang') === 'string' ? p.get('lang') : sym(p.get('lang')) ?? 'en');
  // the scope: which files, and for a tree scope which headings
  const scope = p.has('scope') ? p.get('scope') : { sym: 'file' };
  const here = { name: ctx.fileName, text: ctx.text };
  const fileOf = (n) => {
    if (typeof n !== 'string') throw new Error(`Wrong type argument: stringp, ${n.sym}`);
    if (ctx.files?.has(n)) return { name: n, text: ctx.files.get(n) };
    if (n === ctx.fileName) return { name: n, text: ctx.text };
    throw new Error('Abort');
  };
  let multi = false;
  const a = analyze(ctx.text);
  const above = (n) => { let h = null; for (const x of a.heads) { if (x.line < ctx.line) h = x; else break; } for (; h && n !== undefined && h.level > n && h.parent; h = h.parent); return h; };
  let files;
  const s = sym(scope);
  if (Array.isArray(scope)) { files = scope.map(fileOf); multi = true; }
  else if (s === 'file' || s === 'file-with-archives') files = [here];
  else if (s === 'agenda') { files = (ctx.agenda ?? []).map(fileOf); multi = true; }
  else if (s === 'subtree' || s === 'tree' || /^tree\d+$/.test(s)) {
    const n = s === 'subtree' ? undefined : s === 'tree' ? 1 : Number(s.slice(4));
    const h = above(n);
    files = [{ ...here, heads: h ? a.heads.filter((x) => x.line >= h.line && x.line < h.end) : [] }];
  } else if (typeof scope === 'string') throw new Error(`Unknown scope: ${JSON.stringify(scope)}`);
  else throw new Error(`Unknown scope: ${s}`);
  // the time range
  let range = { from: null, to: null };
  let caption = '';
  if (p.has('block')) { const r = blockRange(p.get('block'), ctx.now, wstart, mstart); range = r; caption = `, for ${r.text}.`; }
  else { if (p.has('tstart') && truthy(p.get('tstart'))) range.from = readTime(p.get('tstart'), ctx.now); if (p.has('tend') && truthy(p.get('tend'))) range.to = readTime(p.get('tend'), ctx.now); }
  const step = p.has('step') ? sym(p.get('step')) : null;
  const when = formatStamp(ctx.now, { time: true, active: false });
  if (!isNil(step) && step !== null) {
    if (!STEPS[step]) throw new Error(`Unknown step: ${step}`);
    if (!range.from || !range.to) throw new Error('Clocktable ‘:step’ can only be used with ‘:block’ or ‘:tstart’, ‘:tend’');
    const body = [];
    for (const st of steps(step, range.from, range.to, wstart, mstart)) {
      const t = table(files, st, p, ctx, w, multi);
      const lines = tableText(t, sortSpec(p.get('sort')));
      if (truthy(p.get('stepskip0')) && t.grand === 0) { body.push(''); continue; }
      body.push('', st.label, ...lines);
    }
    return collapseBlanks(body.length ? body : ['']);
  }
  const t = table(files, range, p, ctx, w, multi);
  const rows = tableText(t, sortSpec(p.get('sort')));
  const head = p.get('header');
  // a header that ends in a newline is a line of its own; without one it runs into the first row, which is then not a row of the table: its cells are left as they are
  if (typeof head === 'string') {
    const raw = `|${rows[0].split('|').slice(1, -1).map((c) => c.trim()).join('|')}|`;
    return head.endsWith('\n') ? [...head.slice(0, -1).split('\n'), ...rows] : [...head.split('\n').slice(0, -1), head.split('\n').pop() + raw, ...rows.slice(1)];
  }
  return [`#+CAPTION: ${w.caption} ${when}${caption}`, ...rows];
}

/**
 * The clock report of an agenda: the table of its files for the days [from, to), with the parameters of org-agenda-clockreport-parameter-plist.
 * @param {{ name: string, text: string }[]} files
 */
export function agendaClockReport(files, from, to, plist, now, durationFormat) {
  const { params } = readBegin(`#+BEGIN: clocktable ${plist.replace(/^\(|\)$/g, '')}`);
  params.set('scope', files.map((f) => f.name));
  params.set('tstart', from);
  params.set('tend', to);
  return clockTableBody({ params }, { text: '', fileName: '', line: 0, now, files: new Map(files.map((f) => [f.name, f.text])), durationFormat }).filter((l) => l.startsWith('|'));
}

const collapseBlanks = (lines) => lines.filter((l, i) => !(l === '' && lines[i - 1] === ''));

const BLOCK_END = /^[ \t]*#\+END:?[ \t]*$/i;

/** The blocks of the text: { line (of #+BEGIN), end (of #+END), name, params }. */
export function dynamicBlocks(text) {
  const lines = splitLines(text);
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const b = readBegin(lines[i].text);
    if (!b) continue;
    let j = i + 1;
    while (j < lines.length && !BLOCK_END.test(lines[j].text)) j++;
    if (j < lines.length) out.push({ line: i, end: j, ...b });
  }
  return out;
}

/** The block the line is in (from its #+BEGIN line to its #+END line), or null. */
export const blockAt = (text, line) => dynamicBlocks(text).find((b) => line >= b.line && line <= b.end) ?? null;

/** What the blocks of the text need from other files: their names, and whether the agenda files are wanted. */
export function neededFiles(text) {
  const names = new Set();
  let agenda = false;
  for (const b of dynamicBlocks(text)) {
    if (b.name.toLowerCase() !== 'clocktable') continue;
    const s = b.params.get('scope');
    if (Array.isArray(s)) s.forEach((n) => names.add(n));
    else if (typeof s === 'string') names.add(s);
    else if (sym(s) === 'agenda') agenda = true;
  }
  return { names: [...names], agenda };
}

/** Updates the block that starts at `line` (its #+BEGIN line); returns { text, line, said } or throws. */
export function updateBlock(text, line, ctx) {
  const b = dynamicBlocks(text).find((x) => x.line === line);
  if (!b) throw new Error('Not at a dynamic block');
  const kind = b.name.toLowerCase();
  if (kind !== 'clocktable' && kind !== 'columnview') throw new Error(`Symbol’s function definition is void: org-dblock-write:${b.name}`);
  let doc = text;
  let bodyLines;
  if (kind === 'columnview') ({ text: doc, body: bodyLines } = columnViewBody(text, b, { ...ctx, text, line, fileName: ctx.fileName, clockSums: clockSum(text) }));
  else bodyLines = clockTableBody(b, { ...ctx, text, line });
  const lines = splitLines(doc);
  const eol = lines[line].eol || '\n';
  const indent = /^[ \t]*/.exec(lines[line].text)[0];
  const body = bodyLines.map((l) => (l === '' ? l : indent + l));
  const next = [...lines.slice(0, line + 1).map((l) => l.text + l.eol), ...body.map((l) => l + eol), ...lines.slice(b.end).map((l) => l.text + l.eol)];
  return { text: next.join(''), line, said: `Updating dynamic block ‘${b.name}’ at line ${line + 1}...done` };
}

/** Updates every block of the text, last first so the lines stay put. */
export function updateAllBlocks(text, ctx) {
  let t = text;
  let n = 0;
  for (const b of dynamicBlocks(text).reverse()) {
    if (!['clocktable', 'columnview'].includes(b.name.toLowerCase())) continue;
    t = updateBlock(t, b.line, ctx).text;
    n++;
  }
  return { text: t, count: n };
}

/**
 * org-clock-report: a clocktable block goes in after the line at `line` (a blank line follows it), scoped to the file before the first heading
 * and to the subtree after it, and is filled. Inside a clocktable block, or with a prefix argument anywhere when the file has one, that block is updated instead. On an empty line the block takes that line's place. (Emacs 30.1 results, x9-cr-*.)
 */
export function clockReport(text, line, ctx) {
  // inside a clocktable block the report updates it; with a prefix argument it updates the first one in the file
  const tables = dynamicBlocks(text).filter((b) => b.name.toLowerCase() === 'clocktable');
  const existing = ctx.prefix ? tables[0] : tables.find((b) => line >= b.line && line <= b.end);
  if (existing) return updateBlock(text, existing.line, ctx);
  const lines = splitLines(text);
  const a = analyze(text);
  const first = a.heads.length ? a.heads[0].line : Infinity;
  const eol = lines.find((l) => l.eol)?.eol || '\n';
  const end = line >= lines.length && lines.length > 0 && lines[lines.length - 1].eol !== ''; // the empty line after the last newline: the block goes on it
  const at = end ? lines.length : Math.min(line, Math.max(0, lines.length - 1));
  const cur = lines[at] ?? { text: '', eol: '' };
  const scope = at < first ? 'file' : 'subtree';
  const block = `#+BEGIN: clocktable :scope ${scope} :maxlevel 2${eol}#+END:${eol}`;
  let before = lines.slice(0, at).map((l) => l.text + l.eol).join('');
  let t;
  let blockLine;
  if (cur.text === '' && !lines.length) { t = block; blockLine = 0; }
  else if (end) { t = before + block; blockLine = at; }
  else if (cur.text === '') { t = before + block + lines.slice(at).map((l) => l.text + l.eol).join(''); blockLine = at; }
  else { t = before + cur.text + eol + block + cur.eol + lines.slice(at + 1).map((l) => l.text + l.eol).join(''); blockLine = at + 1; }
  return updateBlock(t, blockLine, ctx);
}
