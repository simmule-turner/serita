// Column view: the columnview dynamic block, which writes a table of properties for a tree, and the summaries that go with it.
// Written from the Org manual and results recorded from Emacs 30.1 (conformance 0.1.221); no Emacs or Org source was read.

import { splitLines } from './parse.js';
import { analyze } from './outline.js';
import { fileCategory as fileCategoryOf, firstSetting } from './setupfile.js';
import { propertiesOf } from './properties.js';
import { matcher } from './sparse.js';
import { alignLines } from './table.js';
import { effortMinutes } from './effort.js';
import { fromMinutes as fromMin, parseFormat as parseDuration } from './duration.js';
let durationFormat;
let ageNow = new Date();
const fromMinutes = (m) => fromMin(m, durationFormat);
import { tagsOf } from './inherit.js';

const sym = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v.sym : v);
const isNil = (v) => v === undefined || sym(v) === 'nil' || v === false;
const numOf = (v) => { const x = sym(v); const n = typeof x === 'number' ? x : (typeof x === 'string' && /^-?\d+(\.\d+)?$/.test(x) ? Number(x) : null); return n; };
const baseName = (n) => String(n ?? '').replace(/^.*\//, '').replace(/\.[^.]*$/, '');

// ---- the column format --------------------------------------------------------------------------------------------------------------

const COLUMN = /%(\d+)?([A-Za-z0-9_-]+)(?:\(([^)]*)\))?(?:\{([^}]*)\})?/g;

/** The columns of a format such as "%25ITEM(Task) %Cost{+;%.2f}": { property, width, title, summary, fmt }. */
export function parseFormat(text) {
  const cols = [];
  for (const m of String(text).matchAll(COLUMN)) {
    let summary = null; let fmt = null;
    if (m[4] !== undefined && m[4] !== '') { const i = m[4].indexOf(';'); summary = i < 0 ? m[4] : m[4].slice(0, i); fmt = i < 0 ? null : m[4].slice(i + 1); }
    cols.push({ property: m[2], width: m[1] === undefined ? null : Number(m[1]), title: m[3] !== undefined && m[3] !== '' ? m[3] : m[2], summary, fmt });
  }
  if (!cols.length) throw new Error('Args out of range: "", 0, -1');
  return cols;
}

// ---- numbers as Emacs prints and reads them ---------------------------------------------------------------------------------------

/** string-to-number: the number a text starts with, 0 when it starts with none; `float` is true when it was written with a point or an exponent. */
function toNumber(s) {
  const m = /^[ \t]*([-+]?(?:\d+\.?\d*(?:[eE][-+]?\d+)?|\.\d+(?:[eE][-+]?\d+)?))/.exec(s);
  if (!m) return { n: 0, float: false };
  return { n: Number(m[1]), float: /[.eE]/.test(m[1]) && !/^[-+]?\d+\.$/.test(m[1]) };
}
/** A number as `%s` writes it: a float with nothing after the point keeps ".0". */
function show(n, float) {
  if (Number.isInteger(n) && !float) return String(n);
  if (!Number.isFinite(n)) return Number.isNaN(n) ? '0.0e+NaN' : n < 0 ? '-1.0e+INF' : '1.0e+INF';
  // the shortest text that reads back as the same float, with 15 digits at least; an exponent when the number has more digits before the point
  let prec = 15;
  while (Number(n.toPrecision(prec)) !== n && prec < 17) prec++;
  const x = n === 0 ? 0 : Math.floor(Math.log10(Math.abs(n)));
  const e = n.toExponential(prec - 1);
  const exp = Number(e.slice(e.indexOf('e') + 1));
  if (n !== 0 && (exp < -4 || exp >= prec)) {
    const [m, ex] = e.split('e');
    const mant = m.includes('.') ? m.replace(/0+$/, '').replace(/\.$/, '') : m;
    return `${mant}e${ex[0]}${ex.slice(1).padStart(2, '0')}`;
  }
  void x;
  const t = n.toPrecision(prec);
  const plain = t.includes('e') ? n.toFixed(0) : t;
  const trimmed = plain.includes('.') ? plain.replace(/0+$/, '').replace(/\.$/, '') : plain;
  return trimmed.includes('.') ? trimmed : `${trimmed}.0`;
}
/** C-style %e and %g. */
function expForm(n, p, upper) {
  const t = n.toExponential(p);
  const [m, ex] = t.split('e');
  const r = `${m}e${ex[0]}${ex.slice(1).padStart(2, '0')}`;
  return upper ? r.toUpperCase() : r;
}
function general(n, p, alt, upper) {
  const P = p === 0 ? 1 : p;
  if (n === 0) return alt ? (0).toFixed(P - 1) : '0';
  const X = Number(n.toExponential(P - 1).split('e')[1]);
  let r;
  if (X < -4 || X >= P) { r = expForm(n, P - 1, upper); if (!alt) r = r.replace(/\.?0+(?=e)/i, '').replace(/(\.\d*?)0+(?=e)/i, '$1'); } else { r = fixed(n, P - 1 - X); if (!alt && r.includes('.')) r = r.replace(/0+$/, '').replace(/\.$/, ''); }
  return r;
}
/** format with one number, as Emacs does: %s %S %d %i %o %x %X %c %e %E %f %g %G with flags, width and precision. */
function printf(fmt, n, float) {
  let out = '';
  for (let i = 0; i < fmt.length; i++) {
    if (fmt[i] !== '%') { out += fmt[i]; continue; }
    const m = /^%([-+ 0#]*)(\d*)(?:\.(\d*))?([a-zA-Z%])?/.exec(fmt.slice(i));
    if (!m[4]) throw new Error('Format string ends in middle of format specifier');
    i += m[0].length - 1;
    const [, flags, w, pr, c] = m;
    if (c === '%') { out += '%'; continue; }
    const prec = pr === undefined ? undefined : Number(pr || 0);
    let v;
    let numeric = true;
    if (c === 's' || c === 'S') { v = show(n, float); if (prec !== undefined) v = v.slice(0, prec); numeric = false; } else if (c === 'c') {
      if (float) throw new Error('Format specifier doesn’t match argument type');
      v = String.fromCodePoint(n); numeric = false;
    } else if (c === 'd' || c === 'i') { const t = Math.trunc(n); v = String(Math.abs(t)); if (prec !== undefined) v = v.padStart(prec, '0'); v = (t < 0 ? '-' : flags.includes('+') ? '+' : flags.includes(' ') ? ' ' : '') + v; } else if (c === 'o' || c === 'x' || c === 'X') {
      const t = Math.trunc(n); v = Math.abs(t).toString(c === 'o' ? 8 : 16); if (c === 'X') v = v.toUpperCase();
      if (prec !== undefined) v = v.padStart(prec, '0');
      if (flags.includes('#') && t) v = (c === 'o' ? '0' : c === 'x' ? '0x' : '0X') + v;
      v = (t < 0 ? '-' : '') + v;
    } else if ('feEgG'.includes(c)) {
      const p = prec ?? 6; const a = Math.abs(n);
      v = c === 'f' ? fixed(a, p) : c === 'e' || c === 'E' ? expForm(a, p, c === 'E') : general(a, p, flags.includes('#'), c === 'G');
      v = (n < 0 || Object.is(n, -0) ? '-' : flags.includes('+') ? '+' : flags.includes(' ') ? ' ' : '') + v;
    } else throw new Error(`Invalid format operation %${c}`);
    const width = Number(w || 0);
    if (flags.includes('-')) v = v.padEnd(width);
    else if (flags.includes('0') && numeric && prec === undefined || flags.includes('0') && numeric && 'feEgG'.includes(c)) { const sign = /^[-+ ]/.test(v) ? v[0] : ''; v = sign + v.slice(sign.length).padStart(width - sign.length, '0'); } else v = v.padStart(width);
    out += v;
  }
  return out;
}

/** n with p decimals as printf writes it: an exact tie goes to the even digit. */
function fixed(n, p) {
  const s = n.toFixed(Math.min(100, p + 30));
  const dot = s.indexOf('.');
  const tail = s.slice(dot + 1 + p);
  const tie = /^50*$/.test(tail);
  if (!tie) return n.toFixed(p);
  const down = s.slice(0, dot + 1 + p).replace(/\.$/, '');
  const last = Number(down.replace('.', '').slice(-1));
  return last % 2 === 0 ? down : n.toFixed(p);
}

/** Rounds a half to the even number, as printf does. */
const roundEven = (x) => { const f = Math.floor(x); const d = x - f; return d < 0.5 ? f : d > 0.5 ? f + 1 : (f % 2 === 0 ? f : f + 1); };

/** The minutes in an age: a duration such as 1d 2h, 0:30 or 1.5h, or an active timestamp (the time since it); anything else is an error. */
function ageMinutes(v) {
  const bad = () => new Error(`Invalid age: ${JSON.stringify(v)}`);
  const ts = /^<(\d{4})-(\d\d)-(\d\d)(?: [^\s\d>]+)?(?: (\d{1,2}):(\d\d))?[^>]*>/.exec(v.trim());
  if (ts) return (ageNow - new Date(+ts[1], +ts[2] - 1, +ts[3], +(ts[4] ?? 0), +(ts[5] ?? 0))) / 60000;
  const hm = /^\s*(\d+):(\d\d)\s*$/.exec(v);
  if (hm) return +hm[1] * 60 + +hm[2];
  const UNIT = { min: 1, h: 60, d: 1440 };
  const m = /^\s*((?:\d+(?:\.\d+)?\s*[a-z]+\s*)+)$/.exec(v);
  if (!m) throw bad();
  let t = 0;
  for (const u of m[1].matchAll(/(\d+(?:\.\d+)?)\s*([a-z]+)/g)) {
    if (['w', 'm', 'y'].includes(u[2])) throw new Error(`Unknown unit: ${JSON.stringify(u[2])}`);
    if (!UNIT[u[2]]) throw bad();
    t += Number(u[1]) * UNIT[u[2]];
  }
  return t;
}
function ageOut(mins, f) {
  const t0 = Math.trunc(f(...mins));
  const t = Math.abs(t0);
  const d = Math.floor(t / 1440); const h = Math.floor((t % 1440) / 60); const mi = t % 60;
  const parts = [d && `${d}d`, h && `${h}h`, mi && `${mi}min`].filter(Boolean);
  return (t0 < 0 ? '-' : '') + (parts.join(' ') || '0min');
}

// ---- summaries ----------------------------------------------------------------------------------------------------------------------

/** Hours and minutes, with seconds when a value has them. */
const hmm = (mins, vals) => { const days = vals.some((v) => /\d\s*(?:[dwy]|m(?!in))\b/.test(v)); const t = Math.floor(Math.abs(mins) * 60 + 1e-6); const hh = Math.floor(t / 3600); const h = days && hh >= 24 ? hh % 24 : hh; const dd = days && hh >= 24 ? `${Math.floor(hh / 24)}d ` : ''; const mi = Math.floor((t % 3600) / 60); const sec = t % 60; const two = (x) => String(x).padStart(2, '0'); return `${mins < 0 ? '-' : ''}${dd}${h}:${two(mi)}${vals.some((v) => /^\s*\d+:\d+:\d+/.test(v)) ? `:${two(sec)}` : ''}`; };
const minutesOf = (v) => { const m = effortMinutes(v); if (m === null) throw new Error(`Invalid duration format: ${JSON.stringify(v)}`); return m; };

/** The summary types: each takes the non-empty values of the children and the format after the semicolon. */
const TYPES = {
  '+': (vals, fmt) => sum(vals, fmt),
  $: (vals, fmt) => sum(vals, fmt ?? '%.2f'),
  min: (vals, fmt) => pick(vals, fmt, Math.min),
  max: (vals, fmt) => pick(vals, fmt, Math.max),
  mean: (vals, fmt) => { const n = vals.map(toNumber); const t = n.reduce((s, x) => s + x.n, 0) / n.length; return printf(fmt ?? '%s', t, true); },
  '@min': (vals) => ageOut(vals.map(ageMinutes), Math.min),
  '@max': (vals) => ageOut(vals.map(ageMinutes), Math.max),
  '@mean': (vals) => ageOut(vals.map(ageMinutes), (...n) => n.reduce((a, b) => a + b, 0) / n.length),
  ':': (vals) => hmm(vals.map(minutesOf).reduce((s, x) => s + x, 0), vals),
  ':min': (vals) => hmm(Math.min(...vals.map(minutesOf)), vals),
  ':max': (vals) => hmm(Math.max(...vals.map(minutesOf)), vals),
  ':mean': (vals) => { const m = vals.map(minutesOf); return hmm(m.reduce((s, x) => s + x, 0) / m.length, vals); },
  X: (vals) => { const c = vals.filter((v) => v === '[X]').length; return c === 0 ? '[ ]' : c === vals.length ? '[X]' : '[-]'; },
  'X/': (vals) => `[${vals.filter((v) => v === '[X]').length}/${vals.length}]`,
  'X%': (vals) => `[${roundEven((100 * vals.filter((v) => v === '[X]').length) / vals.length)}%]`,
  'est+': (vals) => {
    let mid = 0; let sq = 0;
    for (const v of vals) {
      const parts = v.split('-');
      let lo = 0; let hi = 0;
      if (parts.length === 1) { lo = hi = toNumber(v).n; } else if (parts.length === 2) { lo = toNumber(parts[0]).n; hi = toNumber(parts[1]).n; if (lo > hi) [lo, hi] = [hi, lo]; }
      mid += (lo + hi) / 2; sq += ((hi - lo) / 2) ** 2;
    }
    const w = Math.sqrt(sq);
    return `${fixed(mid - w, 0)}-${fixed(mid + w, 0)}`;
  },
};
function sum(vals, fmt) {
  const n = vals.map(toNumber);
  return printf(fmt ?? '%s', n.reduce((s, x) => s + x.n, 0), n.some((x) => x.float));
}
function pick(vals, fmt, f) {
  const n = vals.map(toNumber);
  const best = n.find((x) => x.n === f(...n.map((y) => y.n)));
  return printf(fmt ?? '%s', best.n, best.float);
}
/** The summary of a column's values; an unknown type is an error. */
export function summarize(type, vals, fmt) {
  const f = TYPES[type];
  if (!f) throw new Error(`Unknown ${JSON.stringify(type)} operator`);
  return f(vals, fmt);
}

// ---- the values of a column ---------------------------------------------------------------------------------------------------------

const COOKIE = /[ \t]*\[(?:\d*\/\d*|\d*%)\]/g;
const bracket = (s) => s.replace(/<([^>]*)>/g, '[$1]');

/** What the block needs of a document, per heading. */
/** The properties of a heading; a drawer with a dynamic block inside it is no property drawer. */
function propsOf(text, line, lines) {
  let i = line + 1;
  if (/^[ \t]*(?:SCHEDULED|DEADLINE|CLOSED):/.test(lines[i]?.text ?? '')) i++;
  if (/^[ \t]*:PROPERTIES:[ \t]*$/i.test(lines[i]?.text ?? '')) {
    for (let j = i + 1; j < lines.length && !/^[ \t]*:END:[ \t]*$/i.test(lines[j].text); j++) if (/^[ \t]*#\+BEGIN:/i.test(lines[j].text)) return [];
  }
  return propertiesOf(text, line, lines);
}

function entries(text, ctx) {
  const a = analyze(text);
  const lines = splitLines(text);
  const fileCategory = fileCategoryOf(text) ?? baseName(ctx.fileName);
  const clock = ctx.clockSums ?? null;
  const out = new Map();
  for (const h of a.heads) {
    const props = propsOf(text, h.line, lines);
    const own = new Map(props.filter(([n]) => !n.endsWith('+')).map(([n, v]) => [n.toUpperCase(), v]));
    const plus = new Map();
    for (const [n, v] of props) if (n.endsWith('+')) { const k = n.slice(0, -1).toUpperCase(); plus.set(k, [...(plus.get(k) ?? []), v.trim()]); }
    const planning = {};
    for (let i = h.line + 1; i < h.bodyEnd && i <= h.line + 1; i++) for (const m of lines[i].text.matchAll(/(SCHEDULED|DEADLINE|CLOSED):[ \t]*([<[][^>\]]*[>\]])/g)) planning[m[1]] = m[2];
    let src = false; let drawer = false; let active = ''; let inactive = '';
    for (let i = h.line; i < h.bodyEnd; i++) {
      const t = lines[i].text;
      if (/^[ \t]*#\+BEGIN_SRC\b/i.test(t)) src = true;
      const inSrc = src;
      if (/^[ \t]*#\+END_SRC\b/i.test(t)) src = false;
      if (inSrc) continue;
      if (/^[ \t]*#(?:[ \t]|$)/.test(t)) continue;
      let skipActive = false;
      let skipBoth = false;
      if (i > h.line) {
        if (/^[ \t]*:[^\s:]+:[ \t]*$/.test(t)) { drawer = !/^[ \t]*:END:/i.test(t); continue; }
        skipActive = drawer || /^[ \t]*(?:CLOCK:|SCHEDULED:|DEADLINE:|CLOSED:)/.test(t);
        skipBoth = /^[ \t]*(?:CLOCK:|SCHEDULED:|DEADLINE:|CLOSED:)/.test(t);
      }
      if (!active && !skipActive) { const m = /<(\d{4}-\d\d-\d\d[^>]*)>(--<\d{4}-\d\d-\d\d[^>]*>)?/.exec(t); if (m) active = m[0]; }
      if (!inactive && !skipBoth) { const m = /\[(\d{4}-\d\d-\d\d[^\]]*)\](--\[\d{4}-\d\d-\d\d[^\]]*\])?/.exec(t); if (m) inactive = m[0]; }
    }
    let category = fileCategory;
    for (let x = h; x; x = x.parent) { const q = propsOf(text, x.line, lines).find(([n]) => n.toUpperCase() === 'CATEGORY'); if (q) { category = q[1]; break; } }
    const allTags = tagsOf(h);
    out.set(h, { h, own, plus, planning, active, inactive, category, allTags, item: h.title.replace(COOKIE, '').trim(), raw: h.title, clock: clock?.sub.get(h.line) ?? 0 });
  }
  return { a, lines, out };
}

function valueOf(col, e, ctx) {
  const key = col.property.toUpperCase();
  const h = e.h;
  switch (key) {
    case 'ITEM': {
      const t = (col.first ? e.item : e.raw).replace(/^(.*)$/, (s) => s.split('\t').reduce((acc, part, i) => (i === 0 ? part : `${acc}${' '.repeat(8 - (acc.length % 8))}${part}`), ''));
      if (!col.first) return t;
      const s = t.replace(/\|/g, '\\vert');
      if (!ctx.link) return s;
      const desc = s.replace(/\]\]/g, ']\u200b]');
      return `[[file:${ctx.fileName}::*${e.item.replace(/\t/g, ' ').replace(/[[\]]/g, '\\$&')}]${desc === '' ? '' : `[${desc.endsWith(']') ? `${desc}\u200b` : desc}]`}]`;
    }
    case 'TODO': return h.todo ?? '';
    case 'PRIORITY': return h.priority ?? 'B';
    case 'TAGS': return h.tags.length ? `:${h.tags.join(':')}:` : '';
    case 'ALLTAGS': return e.allTags.length ? `:${e.allTags.join(':')}:` : '';
    case 'CLOCKSUM': return e.clock > 0 ? fromMinutes(e.clock) : '';
    case 'CLOCKSUM_T': return e.clockToday > 0 ? fromMinutes(e.clockToday) : '';
    case 'DEADLINE': case 'SCHEDULED': case 'CLOSED': return e.planning[key] ? bracket(e.planning[key]) : '';
    case 'TIMESTAMP': return e.active ? bracket(e.active) : '';
    case 'TIMESTAMP_IA': return e.inactive;
    case 'FILE': return ctx.fileName ?? '';
    case 'CATEGORY': return e.category;
    case 'BLOCKED': return '';
    default: return [(e.own.get(key) ?? '').trim(), ...(e.plus.get(key) ?? [])].filter((x) => x !== '').join(' ');
  }
}

// ---- the block --------------------------------------------------------------------------------------------------------------------------

/** The format of the document: the first #+COLUMNS line (the text after it), else the COLUMNS property on the heading or above it, else the default. */
function formatFor(text, lines, a, scope, ctx) {
  for (let x = scope; x; x = x.parent) {
    const p = propsOf(text, x.line, lines).find(([n]) => n.toUpperCase() === 'COLUMNS');
    if (p) return p[1];
  }
  return firstSetting(text, 'COLUMNS') ?? (ctx.defaultFormat ?? '%25ITEM %TODO %3PRIORITY %TAGS');
}

/**
 * The table a columnview block shows for the block at `block.line`, and the text with the summaries written into the properties.
 * Returns { text, body } where `body` are the lines between #+BEGIN and #+END.
 */
export function columnViewBody(text, block, ctx) {
  ageNow = ctx.now ?? new Date();
  ctx = { ...ctx, link: block.params.has('link') && !isNil(block.params.get('link')) };
  durationFormat = typeof ctx.durationFormat === 'string' ? parseDuration(ctx.durationFormat) : ctx.durationFormat;
  const p = block.params;
  const info = entries(text, ctx);
  const { a, lines } = info;
  // where the table starts: the whole file, or the heading the block is in
  const idv = p.get('id');
  const id = typeof idv === 'string' ? idv : sym(idv);
  const stringLevel = typeof p.get('maxlevel') === 'string'; // a string level lists no rows
  let scope = null;
  let noHeading = false;
  let here = [...a.heads].reverse().find((h) => h.line < block.line && h.end > block.line) ?? null;
  for (let x = here; x; x = x.parent) if (info.out.get(x).own.has('COLUMNS')) { here = x; break; }
  if (ctx.scope !== undefined) { scope = a.heads.find((x) => x.line === ctx.scope) ?? null; noHeading = scope === null; } // the interactive view: the heading whose COLUMNS property rules
  else if (id === 'global') scope = null;
  else if (id === undefined || id === true || id === 'local') { scope = here; noHeading = here === null; }
  else if (/^file:/.test(id)) throw new Error(`No such file: ${JSON.stringify(id)}`);
  else {
    const target = a.heads.find((h) => info.out.get(h).own.get('ID')?.trim() === id);
    if (!target) throw new Error(`Cannot find entry with :ID: ${id}`);
    scope = target;
  }
  const fmtv = p.get('format');
  const formatText = typeof fmtv === 'string' ? fmtv : formatFor(text, lines, a, id === 'global' ? (a.heads[0]?.line === 0 ? a.heads[0] : null) : scope, ctx);
  const cols = parseFormat(formatText);
  const firstItem = cols.findIndex((x) => x.property.toUpperCase() === 'ITEM');
  if (firstItem >= 0) cols[firstItem].first = true;
  const PLAIN = new Set(['ITEM', 'TODO', 'PRIORITY', 'TAGS', 'ALLTAGS', 'FILE', 'CATEGORY', 'BLOCKED', 'CLOCKSUM', 'DEADLINE', 'SCHEDULED', 'CLOSED', 'TIMESTAMP', 'TIMESTAMP_IA', 'CLOCKSUM_T']);
  // validate the summary types before anything is computed
  for (const c of cols) if (c.summary !== null && !PLAIN.has(c.property.toUpperCase()) && !TYPES[c.summary]) throw new Error(`Unknown ${JSON.stringify(c.summary)} operator`);
  const heads = a.heads.filter((h) => (scope ? h.line >= scope.line && h.end <= scope.end : true));
  // archived trees and commented headings are left out
  const skipped = (h) => { for (let x = h; x; x = x.parent) if (x.comment || (ctx.skipArchived !== false && x.tags.includes(ctx.archiveTag ?? 'ARCHIVE'))) return true; return false; };
  const live = heads.filter((h) => !skipped(h));
  // the values, with the summaries of every heading that has children, deepest first
  const vals = new Map();
  const raw = new Map();
  const summed = new Set();
  const NUMERIC = new Set(['+', 'min', 'max', 'mean']);
  for (const h of live) { const r = cols.map((c) => valueOf(c, info.out.get(h), ctx)); raw.set(h, r); vals.set(h, [...r]); }
  const written = new Map();
  for (const h of [...live].reverse()) {
    const kids = h.children.filter((k) => vals.has(k));
    if (!kids.length || (info.out.get(h).own.has('COLUMNS') && h !== scope)) continue;
    cols.forEach((c, j) => {
      if (c.summary === null || PLAIN.has(c.property.toUpperCase())) return;
      const v = kids.map((k) => raw.get(k)[j]).filter((s) => s !== '');
      if (!v.length) return;
      const s = summarize(c.summary, v, c.fmt);
      vals.get(h)[j] = s; raw.get(h)[j] = s; summed.add(`${h.line}:${j}`);
      if (cols.findIndex((x) => x.property.toUpperCase() === c.property.toUpperCase()) === j && info.out.get(h).own.has(c.property.toUpperCase())) written.set(`${h.line}:${c.property.toUpperCase()}`, [h, c.property.toUpperCase(), s]);
    });
  }
  // a type given its own format also writes the values of the headings it did not summarize
  for (const h of live) cols.forEach((c, j) => { if (c.fmt !== null && NUMERIC.has(c.summary) && !PLAIN.has(c.property.toUpperCase()) && !summed.has(`${h.line}:${j}`)) { const n = toNumber(vals.get(h)[j]); vals.get(h)[j] = printf(c.fmt, n.n, n.float); } });
  // the summaries go into the properties that were there
  let t = text;
  const lns = splitLines(text);
  const props = [...written.values()].sort((x, y) => y[0].line - x[0].line);
  for (const [h, key, s] of props) {
    const l = splitLines(t);
    for (let i = h.line + 1; i < h.bodyEnd; i++) {
      const m = /^([ \t]*):([^\s:]+):([ \t].*)?$/.exec(l[i].text);
      if (m && m[2].toUpperCase() === key) { l[i] = { ...l[i], text: `${m[1]}${`:${key}:`.padEnd(10)} ${s}` }; break; }
    }
    t = l.map((x) => x.text + x.eol).join('');
  }
  // which headings are listed
  const maxv = p.get('maxlevel');
  const maxlevel = maxv === undefined || isNil(maxv) ? Infinity : (numOf(maxv) ?? Infinity);
  const matchv = p.get('match');
  const a2 = t === text ? a : analyze(t);
  const byLine = new Map(a2.heads.map((x) => [x.line, x]));
  const test = typeof matchv === 'string' ? matcher(matchv, a2) : null;
  const skipEmpty = !isNil(p.get('skip-empty-rows')) && p.has('skip-empty-rows');
  const listed = live.filter((h) => h.level <= maxlevel && (!test || test(byLine.get(h.line), t, info.out.get(h).category)) && (!skipEmpty || vals.get(h).slice(1).some((s) => s !== '')));
  // the table
  const cell = (s) => String(s);
  const vl = !isNil(p.get('vlines')) && p.has('vlines');
  const indent = !isNil(p.get('indent')) && p.has('indent');
  const hv = p.get('hlines');
  const hl = hv === undefined || isNil(hv) ? null : (numOf(hv) ?? Infinity);
  const row = (cells, lead = vl ? [''] : []) => `| ${[...lead, ...cells].map(cell).join(' | ')} |`;
  const out = [];
  if (cols.some((c) => c.width !== null)) out.push(row(cols.map((c) => (c.width === null ? '' : `<${c.width}>`)), []));
  out.push(row(cols.map((c) => c.title)));
  out.push('|-');
  listed.forEach((h, i) => {
    if (i > 0 && hl !== null && h.level <= hl) out.push('|-');
    const v = [...vals.get(h)];
    if (indent && h.level > 1 && firstItem >= 0) v[firstItem] = `\\_${' '.repeat(2 * (h.level - 1))}${v[firstItem]}`;
    out.push(row(v));
  });
  if (vl) out.push(`| / | ${cols.map(() => '<>').join(' | ')} |`);
  let result = alignLines(out);
  if (noHeading || stringLevel) result = [''];
  return { text: t, body: result, cols, rows: noHeading || stringLevel ? [] : listed.map((h) => ({ line: h.line, level: h.level, values: vals.get(h), summed: cols.map((c, j) => summed.has(`${h.line}:${j}`)) })) };
}
