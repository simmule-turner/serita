// Capture: templates as init.el writes them, their escapes, and where the captured text goes (checked against Emacs 30.1 results).
// Written from the Org manual's description and observed Emacs results; no Emacs or Org source was read.

import { ensureDay } from './datetree.js';
import { emacsRegexp, hasUpper } from './regexp.js';
import { splitLines } from './parse.js';
import { analyze } from './outline.js';
import { alignLines } from './table.js';
import { readForms, isSym } from './lisp-read.js';
import { formatStamp, user } from './timestamp.js';
import { makeLisp } from './elisp.js';
import { DEFAULT_TAGS_COLUMN, recountAbove, recountHeadingCookie, setTags, updateStatisticsAt } from './outline-edit.js';
import { recalc } from './tblfm.js';
import { setProperty } from './properties.js';

const two = (n) => String(n).padStart(2, '0');
const join = (lines) => lines.map((l) => l.text + l.eol).join('');
const name = (x) => (isSym(x) ? x.sym : null);

/**
 * The templates in the text of an init file: the forms that set `org-capture-templates` with setq or add-to-list.
 * @returns {{ key: string, description: string, type: string, target: { kind: string, file?: string, path?: string[] }, template: string, opts: Record<string, any> }[]}
 */
export function parseTemplates(text, { now } = {}) {
  let list = [];
  const forms = readForms(text);
  const lisp = makeLisp(forms, now ? { now } : {});
  for (const form of forms) {
    const head = name(form[0]);
    if (head === 'defun') continue;
    if (head === 'setq') for (let i = 1; i < form.length; i += 2) { if (name(form[i]) === 'org-capture-templates') list = quoted(form[i + 1]); }
    else if (head === 'add-to-list' && name(unquote(form[1])) === 'org-capture-templates') list = form[3] ? [...list, quoted(form[2])] : [quoted(form[2]), ...list]; // as Emacs: the new template goes first unless APPEND
    else if (Array.isArray(form) && typeof form[0] === 'string') list = [...list, form];
    else if (form && form.quote) list = [...list, ...form.quote];
    else throw new Error('Expected setq or add-to-list for org-capture-templates');
  }
  return list.map((t) => ({ ...template(t), lisp }));
}
const unquote = (x) => (x && x.quote !== undefined ? x.quote : x);
const quoted = (x) => { const v = unquote(x); if (!Array.isArray(v)) throw new Error('Expected a list of templates'); return v; };

/** A function given by name or as a lambda. */
const callable = (x) => { const v = unquote(x); return name(v) ?? (Array.isArray(v) && name(v[0]) === 'lambda' ? v : null); };
function template(t) {
  if (!Array.isArray(t) || typeof t[0] !== 'string' || typeof t[1] !== 'string') throw new Error('A template starts with a key and a description');
  if (t.length === 2) return { key: t[0], description: t[1], group: true };
  const [key, description, type, target, text, ...rest] = t;
  const kind = name(type);
  if (!['entry', 'item', 'checkitem', 'table-line', 'plain'].includes(kind)) throw new Error(`Template ${key}: unknown type ${kind ?? type}`);
  const tk = name(target?.[0]);
  const tree = /^file\+(olp\+)?(date|week)tree(\+prompt)?$/.exec(tk ?? '');
  if (tree?.[1] && tree[3]) tree.length = 0; // there is no file+olp+datetree+prompt

  // the targets with no file of their own: where they are is known only when the capture runs (`line` or `pos` of place)
  const live = { here: { kind: 'here' }, clock: { kind: 'line', via: 'clock' }, id: { kind: 'line', via: 'id', id: target?.[1] }, function: { kind: 'line', via: 'function', fn: callable(target?.[1]) } }[tk];
  if ((live?.via === 'id' && typeof live.id !== 'string') || (live?.via === 'function' && !live.fn)) throw new Error(`Template ${key}: ${tk} needs ${tk === 'id' ? 'an ID' : 'a function'}`);
  const spec = live ?? (tree?.length ? { kind: 'datetree', file: target?.[1], path: tree[1] ? target.slice(2) : [], week: tree[2] === 'week', prompt: !!tree[3] } : { file: { kind: 'file', file: target?.[1] }, 'file+regexp': { kind: 'regexp', file: target?.[1], regexp: target?.[2] }, 'file+headline': { kind: 'headline', file: target?.[1], path: [target?.[2]] }, 'file+olp': { kind: 'olp', file: target?.[1], path: target?.slice(2) }, 'file+function': { kind: 'function', file: target?.[1], fn: callable(target?.[2]) } }[tk]);
  if (tk === 'file+function' && !spec.fn) throw new Error(`Template ${key}: file+function needs a function`);
  if (spec?.kind === 'regexp' && typeof spec.regexp !== 'string') throw new Error(`Template ${key}: file+regexp needs a regexp`);
  if (!spec || (!live && typeof spec.file !== 'string')) throw new Error(`Template ${key}: invalid capture target specification (${tk ?? 'none'})`);
  if (typeof text !== 'string') throw new Error(`Template ${key}: the template text is missing`);
  const opts = {};
  for (let i = 0; i < rest.length; i += 2) {
    const k = name(rest[i]);
    if (k === ':prepend') opts.prepend = rest[i + 1] === true;
    else if (k === ':empty-lines') { opts.before = opts.after = rest[i + 1]; }
    else if (k === ':empty-lines-before') opts.before = rest[i + 1];
    else if (k === ':empty-lines-after') opts.after = rest[i + 1];
    else if (k === ':immediate-finish') opts.immediate = rest[i + 1] === true;
    else if (k === ':clock-in') opts.clockIn = rest[i + 1] === true;
    else if (k === ':clock-keep') opts.clockKeep = rest[i + 1] === true;
    else if (k === ':clock-resume') opts.clockResume = rest[i + 1] === true;
    else if (k === ':tree-type') { const v = name(unquote(rest[i + 1])); if (v !== 'week' && v !== 'month' && v !== 'day') throw new Error(`Template ${key}: :tree-type ${v} is not supported`); if (spec.kind === 'datetree') { spec.week = v === 'week'; spec.month = v === 'month'; } }
    else if (k === ':unnarrowed') { /* how the capture buffer looks in Emacs; the sheet shows only the new text */ }
    else if (k === ':jump-to-captured') opts.jump = rest[i + 1] !== null && rest[i + 1] !== false && name(rest[i + 1]) !== 'nil';
    else if (k === ':time-prompt') opts.timePrompt = rest[i + 1] === true;
    else if (k === ':prepare-finalize') { opts.prepare = name(unquote(rest[i + 1])); if (!opts.prepare) throw new Error(`Template ${key}: :prepare-finalize needs the name of a function`); }
    else throw new Error(`Template ${key}: the option ${k} is not supported yet`);
  }
  return { key, description, type: kind, target: spec, template: text, opts };
}

// ---- Escapes ------------------------------------------------------------------------------------------------------------

/**
 * The entries of the capture menu after the keys typed so far (`prefix`), in the order written: a template or group whose key is one
 * character longer than the prefix. A template "wm" without an entry "w" is not shown anywhere.
 * @returns {{ key: string, description: string, group: boolean, template?: object }[]}
 */
export function menuAt(templates, prefix = '') {
  const out = [];
  for (const t of templates) {
    if (!t.key.startsWith(prefix) || t.key.length <= prefix.length) continue;
    const key = t.key.slice(0, prefix.length + 1);
    const direct = t.key.length === prefix.length + 1;
    // Only a key that has its own entry is shown; longer keys without a group entry are not reachable, as in Emacs
    if (direct && !out.some((x) => x.key === key)) out.push({ key, description: t.description, group: !!t.group, ...(t.group ? {} : { template: t }) });
  }
  return out;
}

/** The template with exactly this key, or undefined (a group is not one). */
export const templateByKey = (templates, key) => templates.find((t) => t.key === key && !t.group);

/** The questions a template asks, in order: { prompt, default, choices }. */
export function promptsOf(tpl) {
  return [...tpl.matchAll(/\\%|%\^\{([^}]*)\}([gGp]?)|%\^([TtUugGCL])|%A/g)].filter((m) => m[0] !== '\\%').map((m) => {
    if (m[0] === '%A') return { prompt: 'Description for link', default: '', choices: [], link: true };
    if (m[2] === 'g' || m[2] === 'G') return { prompt: m[1], default: '', choices: [], tags: true };
    if (m[3] === 'g' || m[3] === 'G') return { prompt: 'Tags', default: '', choices: [], tags: true };
    if (m[3] === 'C') return { prompt: 'Clipboard', default: '', choices: [] };
    if (m[3] === 'L') return { prompt: 'Link', default: '', choices: [], wrap: true };
    if (m[3]) return { prompt: 'Date', default: '', choices: [], date: { active: m[3] === 'T' || m[3] === 't', time: m[3] === 'T' || m[3] === 'U' } };
    const [prompt, def, ...more] = m[1].split('|'); return { prompt, default: more.length ? '' : def ?? '', choices: more.length ? [def, ...more] : [], ...(m[2] === 'p' ? { property: prompt } : {}) };
  });
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const now_ms = (d) => d.getTime() + new Date(d.getTime()).getTimezoneOffset() * 60000; // the UTC-field Date back to a real instant
function strftime(fmt, d) {
  const f = { Y: d.getUTCFullYear(), y: two(d.getUTCFullYear() % 100), m: two(d.getUTCMonth() + 1), d: two(d.getUTCDate()), e: String(d.getUTCDate()).padStart(2), H: two(d.getUTCHours()), M: two(d.getUTCMinutes()), S: two(d.getUTCSeconds()),
    a: DAYS[d.getUTCDay()].slice(0, 3), A: DAYS[d.getUTCDay()], b: MONTHS[d.getUTCMonth()].slice(0, 3), B: MONTHS[d.getUTCMonth()], '%': '%' };
  f.s = Math.floor((now_ms(d)) / 1000); f.F = `${f.Y}-${f.m}-${f.d}`; f.T = `${f.H}:${f.M}:${f.S}`;
  return fmt.replace(/%(.)/g, (all, c) => (c in f ? String(f[c]) : all));
}

/**
 * The text of a template with its escapes filled in, and where the caret goes (the index of %?, or the end).
 * @param {string} tpl
 * @param {{ answers: string[], now: Date, link?: string, selection?: string }} ctx now is a UTC-field Date
 */
export function expand(tpl, { answers, now, link = '', selection = '', clipboard = '', file = '', clocked = null, lisp = null, files = new Map() }) {
  const asked = promptsOf(tpl);
  const named = asked.flatMap((p, k) => (p.date ? [] : [k])); // %\\1 counts the %^{} questions only
  const target = /^\[\[([^\]]*)\](?:\[([^\]]*)\])?\]$/.exec(link);
  const linkTarget = target ? target[1] : '';
  const linkText = target ? target[2] ?? '' : '';
  const tagList = (a) => { const t = a.split(/[:\s,]+/).filter(Boolean); return t.length ? `:${t.join(':')}:` : ''; };
  const fill = (q, a) => { const v = a === '' ? q.default : a; return q.tags ? tagList(v) : q.wrap ? (v === '' || v.startsWith('[[') ? v : `[[${v}]]`) : q.link ? `[[${linkTarget}][${v === '' ? linkText || linkTarget : v}]]` : v; };
  let n = 0;
  let caret = -1;
  let out = '';
  const props = []; // %^{NAME}p: the answer goes in the drawer of the entry
  for (let i = 0; i < tpl.length; i++) {
    const rest = tpl.slice(i);
    let m;
    if (rest.startsWith('\\%')) { out += '%'; i++; } // \% is a percent sign, and what follows it stays (conformance 0.1.261)
    else if ((m = /^%\^\{([^}]*)\}p/.exec(rest))) { props.push([asked[n].property, fill(asked[n], answers[n] ?? '')]); n++; i += m[0].length - 1; }
    else if ((m = /^%\^(?:\{([^}]*)\}[gG]?|([TtUugGCL]))/.exec(rest))) { out += fill(asked[n], answers[n] ?? ''); n++; i += m[0].length - 1; }
    else if (rest.startsWith('%A')) { out += fill(asked[n], answers[n] ?? ''); n++; i++; }
    else if ((m = /^%\\([1-9])/.exec(rest))) { const k = named[+m[1] - 1]; const a = answers[k] ?? ''; out += a === '' ? asked[k]?.default ?? '' : a; i += m[0].length - 1; }
    else if ((m = /^%<([^>]+)>/.exec(rest))) { out += strftime(m[1], now); i += m[0].length - 1; }
    else if (rest.startsWith('%(')) {
      let depth = 0; let j = 1; let inStr = false;
      for (; j < rest.length; j++) { const c = rest[j]; if (inStr) { if (c === '\\') j++; else if (c === '"') inStr = false; } else if (c === '"') inStr = true; else if (c === '(') depth++; else if (c === ')' && --depth === 0) break; }
      if (depth !== 0) { out += tpl[i]; continue; }
      const sexp = rest.slice(1, j + 1);
      const v = (lisp ?? makeLisp([])).evaluate(readForms(sexp)[0]);
      if (v !== null && v !== false && typeof v !== 'string') throw new Error(`Capture template sexp ‘${sexp}’ must evaluate to string or nil`);
      out += typeof v === 'string' ? v : '';
      i += j;
    } else if ((m = /^%\[([^\]]*)\]/.exec(rest))) {
      const t = files.get(m[1]);
      out += t === undefined || t === null ? `%![could not insert ${m[1]}: (file-missing Opening input file No such file or directory ${m[1]})]` : t.replace(/\n$/, '');
      i += m[0].length - 1;
    } else if ((m = /^%:(annotation|link|description|initial)/.exec(rest))) {
      out += m[1] === 'annotation' ? link : m[1] === 'link' ? linkTarget : m[1] === 'description' ? linkText : selection;
      i += m[0].length - 1;
    } else if ((m = /^%:[-A-Za-z]+/.exec(rest))) i += m[0].length - 1; // a keyword the link does not have
    else if (/^%[UTtuanilLcxfFkK?]/.test(rest)) {
      const c = rest[1];
      if (c === 'U') out += formatStamp(now, { time: true, active: false });
      else if (c === 'T') out += formatStamp(now, { time: true });
      else if (c === 't') out += formatStamp(now);
      else if (c === 'u') out += formatStamp(now, { active: false });
      else if (c === 'n') out += user.full;
      else if (c === 'a') out += link;
      else if (c === 'l') out += linkTarget ? `[[${linkTarget}]]` : '';
      else if (c === 'L') out += linkTarget;
      else if (c === 'i') out += selection;
      else if (c === 'c') out += clipboard;
      else if (c === 'f') out += file.split('/').pop();
      else if (c === 'F') out += file;
      else if (c === 'k') out += clocked?.title ?? '';
      else if (c === 'K') out += clocked?.link ?? '';
      else if (c === 'x') out += '';
      else caret = out.length;
      i++;
    } else out += tpl[i];
  }
  if (props.length && analyze(out).heads[0]?.line === 0) {
    const whole = out; const nl = out.indexOf('\n') < 0 ? out.length : out.indexOf('\n');
    if (nl === out.length) out += '\n';
    for (const [name, value] of props) out = setProperty(out, 0, name, value).text;
    if (nl === whole.length) out = out.replace(/\n$/, '');
    if (caret > nl) caret += out.length - whole.length;
  }
  if (caret >= 0 && caret === out.length) out += '\n'; // a caret at the very end sits on a line of its own
  return { text: out, caret: Math.max(0, caret) }; // with no %? the cursor is at the start
}

// ---- Filing ---------------------------------------------------------------------------------------------------------------

const blank = (n) => Array.from({ length: n ?? 0 }, () => ({ text: '', eol: '\n' }));
const asLines = (text) => splitLines(text.replace(/\n*$/, '\n'));

function insertAt(lines, at, add) {
  if (at > 0 && at <= lines.length && lines[at - 1].eol === '') lines[at - 1] = { ...lines[at - 1], eol: '\n' };
  lines.splice(at, 0, ...add);
}
const isBlank = (l) => l !== undefined && l.text.trim() === '';
/** The blank lines around a place go, so that a template's own count of them is what is there (conformance 0.1.260); at the very top of a file one of several stays. Returns the place. */
function clearBlanks(lines, at) {
  let from = at;
  while (from > 0 && isBlank(lines[from - 1])) from--;
  const keep = from === 0 && at > 1 ? 1 : 0;
  lines.splice(from + keep, at - from - keep);
  while (isBlank(lines[from + keep])) lines.splice(from + keep, 1);
  return from + keep;
}
/** A captured item without a bullet of its own gets one. */
const ITEM_BULLET = /^(?:[ \t]*(?:[-+]|\d+[.)])|[ \t]+\*)[ \t]/;
/** The table a line of its own starts: an empty row, a rule and the line. */
const newTable = (row) => { const n = row.replace(/^\||\|$/g, '').split('|').length; return alignLines([`|${' |'.repeat(n)}`, `|${'-+'.repeat(n).slice(0, -1)}|`, row]); };
/**
 * The cookies of the headings above count again: after an entry its parent's, after anything else that of the nearest heading that has one. A heading with boxes of
 * its own counts those, except after an entry put last. Emacs writes [0/0] when there are TODO headings and no boxes (conformance 0.1.260); here they are counted.
 */
function recountAfter(text, tpl, line) {
  const { heads } = analyze(text);
  const made = tpl.type === 'entry' ? heads.find((h) => h.line === line) : null;
  const COUNT = /\[(?:\d*\/\d*|\d*%)\]/;
  const lines = text.split('\n');
  const count = (h) => (lines.slice(h.line + 1, h.bodyEnd).some((l) => /^[ \t]*(?:[-+*]|\d+[.)])[ \t]+\[[ X-]\]/.test(l)) ? recountHeadingCookie(text, h.line, { checkbox: true }) : recountAbove(text, h.line));
  if (tpl.type === 'entry' && tpl.target.kind === 'here') { const h = heads.filter((x) => x.line < line).at(-1); return h ? recountAbove(text, h.line) : text; }
  if (made) {
    if (!made.parent || !COUNT.test(made.parent.title)) return text;
    return tpl.opts.prepend === true ? count(made.parent) : recountAbove(text, made.parent.line);
  }
  let above = heads.filter((h) => h.line <= line && line < h.end).sort((x, y) => y.level - x.level)[0];
  if (tpl.type === 'entry' && tpl.opts.prepend !== true) return above ? recountAbove(text, above.line) : text; // text typed before the stars: it is no heading
  while (above && !COUNT.test(above.title)) above = above.parent;
  return above ? count(above) : text;
}

/** The line after the planning line and the drawers of the entry that starts above `start`. */
function afterMeta(lines, start) {
  let i = start;
  if (start > 0 && /^[ \t]*(?:SCHEDULED|DEADLINE|CLOSED):/.test(lines[i]?.text ?? '')) i++;
  while (/^[ \t]*:[\w-]+:[ \t]*$/.test(lines[i]?.text ?? '') && !/^[ \t]*:END:/i.test(lines[i].text)) {
    let e = i + 1;
    while (e < lines.length && !/^[ \t]*:END:[ \t]*$/i.test(lines[e].text) && !/^\*+ /.test(lines[e].text)) e++;
    if (!/^[ \t]*:END:[ \t]*$/i.test(lines[e]?.text ?? '')) break;
    i = e + 1;
  }
  return i;
}
/** Where the first item of a target without a list goes: at its start, below a heading that is there and below its planning line and properties. */
function itemStart(lines, a, start) {
  let i = start;
  if (a.heads.some((h) => h.line === i)) i++;
  if (i > 0 && /^[ \t]*(?:SCHEDULED|DEADLINE|CLOSED):/.test(lines[i]?.text ?? '')) i++;
  if (/^[ \t]*:PROPERTIES:[ \t]*$/i.test(lines[i]?.text ?? '')) { let e = i; while (e < lines.length && !/^[ \t]*:END:[ \t]*$/i.test(lines[e].text)) e++; if (e < lines.length) i = e + 1; }
  return i;
}

/** The number of stars of a captured entry. Text typed in front of the stars stays there; a template that is no entry is an error. */
function starsOf(tpl, body) {
  const first = /^[^*\n]*?(\*+)(?=[ \n]|$)/.exec(body);
  if (first && (first[0] === first[1] || /^\*/.test(tpl.template))) return first[1].length;
  if (/^\*/.test(tpl.template)) return 1;
  throw new Error(`Capture template ‘${tpl.key}’: Template is not a valid Org entry or tree`);
}
const releveled = (body, shift) => body.split('\n').map((l, i) => l.replace(i === 0 ? /^([^*]*)(\*+)(?= |$)/ : /^()(\*+)(?= |$)/, (_, typed, s) => typed + '*'.repeat(Math.max(1, s.length + shift)))).join('\n');

/** The table a new row is in is aligned, and its formulas run over it. */
function tableAround(text, line) {
  const l = text.split('\n');
  let s = line, e = line;
  while (s > 0 && /^\s*\|/.test(l[s - 1])) s--;
  while (e < l.length && /^\s*\|/.test(l[e])) e++;
  l.splice(s, e - s, ...alignLines(l.slice(s, e)));
  return /^[ \t]*#\+TBLFM:/i.test(l[e] ?? '') ? recalc(l.join('\n'), e).text : l.join('\n');
}

/** (here): the text goes in at the cursor, on lines of its own; an entry takes the level of the heading the cursor is in. */
function placeHere(text, tpl, captured, pos, tagsColumn) {
  const at = text.slice(0, pos).split('\n').length - 1;
  const inside = analyze(text).heads.filter((h) => h.line <= at && at < h.end).sort((x, y) => y.level - x.level)[0];
  let body = captured.replace(/\n+$/, '');
  if (['item', 'checkitem', 'table-line'].includes(tpl.type)) { // these go above the line the cursor is on
    const lines = splitLines(text);
    const row = body.trim();
    const add = tpl.type === 'table-line' ? newTable(row).map((x) => ({ text: x, eol: '\n' })) : asLines(ITEM_BULLET.test(body) ? body : `- ${body}`);
    const place = isBlank(lines[at]) && tpl.type !== 'table-line' ? clearBlanks(lines, at) : at;
    insertAt(lines, place, [...blank(tpl.opts.before), ...add, ...blank(tpl.opts.after)]);
    const line = place + (tpl.opts.before ?? 0);
    let out = recountAfter(join(lines), tpl, line);
    if (tpl.type === 'table-line') out = tableAround(out, line);
    return { text: out, line, clockLine: inside ? inside.line : null };
  }
  if (tpl.type === 'entry') {
    const shift = (inside?.level ?? 1) - starsOf(tpl, body);
    body = releveled(body, shift);
  }
  const before = text.slice(0, pos).replace(/\n[ \t\n]*$/, '').replace(/^[ \t\n]*$/, '');
  const after = text.slice(pos).replace(/^[ \t]*\n(?:[ \t]*\n)*/, '');
  const head = before === '' ? '' : `${before}\n`;
  const start = head + '\n'.repeat(tpl.opts.before ?? 0);
  let out = `${start}${body}\n${'\n'.repeat(tpl.opts.after ?? 0)}${after}`;
  const line = start.split('\n').length - 1;
  out = recountAfter(out, tpl, line);
  if (tpl.type === 'entry') { const h = analyze(out).heads.find((x) => x.line === line); if (h?.bodyEnd > line + 1) out = updateStatisticsAt(out, line + 1); if (h?.tags.length) out = setTags(out, line, h.tags, tagsColumn).text; }
  const now = analyze(out).heads.filter((h) => h.line <= line && line < h.end).sort((x, y) => y.level - x.level)[0];
  return { text: out, line, clockLine: now ? now.line : null };
}

/**
 * Files captured text into a document, as Emacs does.
 * @param {string} text the target document
 * @param {ReturnType<typeof parseTemplates>[number]} tpl
 * @param {string} captured the text of the capture buffer
 * @param {{ line?: number, pos?: number }} [opts] `line`: the line a target with no file goes to (-1: the top of the file); `pos`: the cursor, for (here)
 * @returns {{ text: string, line: number, clockLine: number | null }} the new document, the line where the new text starts, and the heading a :clock-in clocks (the new entry, or the heading an item went under)
 */
export function place(text, tpl, captured, { tagsColumn = DEFAULT_TAGS_COLUMN, unchanged = false, date = null, file = null, line = -1, pos = 0, only = null } = {}) { // `only: 'target'` files nothing and gives the line of the target heading, or null when the target is the file
  if (tpl.target.kind === 'here') return placeHere(text, tpl, captured, pos, tagsColumn);
  let fnLine = -1;
  let split = -1; // where a match of file+regexp ends: plain text goes in right there
  let dayLine = -1;
  if (tpl.target.kind === 'datetree') {
    let parentLine = null;
    let among = analyze(text).heads.filter((h) => h.level === 1);
    tpl.target.path.forEach((p, i) => {
      const h = among.find((x) => x.title === p);
      if (!h) throw new Error(`Heading not found on level ${i + 1}: ${p}`);
      parentLine = h.line; among = h.children;
    });
    if (!date) throw new Error('A date tree needs the date');
    const r = ensureDay(text, date, { week: tpl.target.week, month: tpl.target.month, parentLine, keepEnd: true });
    text = r.text; dayLine = r.line;
  }
  if (tpl.target.kind === 'function') {
    const r = tpl.lisp.call(tpl.target.fn, text, 1, { name: file, file });
    text = r.text;
    fnLine = text.slice(0, r.point - 1).split('\n').length - 1;
  }
  const lines = splitLines(text);
  const a = analyze(text);
  const prepend = tpl.opts.prepend === true;
  const t = tpl.target;
  // the region the text goes into: lines from `start` to `end`, and the level new headings get
  let start = 0;
  let end = lines.length;
  let level = 1;
  let head = null;
  let pendingHeading = null;
  let realign = false;
  let renumber = false;
  if (t.kind !== 'file') {
    const bare = (s) => s.replace(/\s*\[(?:\d*\/\d*|\d*%)\]\s*$/, ''); // a statistics cookie after the title does not matter (org-complex-heading-regexp)
    const find = (title, among) => among.find((h) => h.title === title || bare(h.title) === title);
    if (t.kind === 'function') {
      const inside = a.heads.filter((h) => h.line <= fnLine && fnLine < h.end).sort((x, y) => y.level - x.level)[0];
      head = tpl.type === 'entry' && inside?.line !== fnLine ? null : inside ?? null; // as for a regexp: an entry goes under a heading only when the function stops in it
    } else if (t.kind === 'line') { head = a.heads.filter((h) => h.line <= line && line < h.end).sort((x, y) => y.level - x.level)[0] ?? null; if (t.via === 'function' && tpl.type === 'entry' && head?.line !== line) head = null; }
    else if (t.kind === 'datetree') head = a.heads.find((h) => h.line === dayLine);
    else if (t.kind === 'regexp') {
      const re = emacsRegexp(t.regexp, !hasUpper(t.regexp));
      const m = re.exec(text);
      if (!m) throw new Error(`No match for target regexp in file ${(file ?? t.file).replace(/^.*[:/]/, '')}`);
      const ln = text.slice(0, m.index).split('\n').length - 1;
      head = a.heads.filter((h) => h.line <= ln && ln < h.end).sort((x, y) => y.level - x.level)[0]; // above the first heading: the file itself
      if (tpl.type === 'entry' && head?.line !== ln) head = null; // an entry goes under a heading only when the match is in the heading (0.1.260)
      if (tpl.type === 'plain' && !prepend) split = m.index + m[0].length;
    } else if (t.kind === 'headline') { head = find(t.path[0], a.heads); if (!head) pendingHeading = t.path[0]; }
    else {
      let among = a.heads.filter((h) => h.level === 1);
      t.path.forEach((p, i) => { head = find(p, among); if (!head) throw new Error(`Heading not found on level ${i + 1}: ${p}`); among = head.children; });
    }
    if (head) { start = head.line + 1; end = head.end; level = head.level + 1; }
    else if (['line', 'regexp'].includes(t.kind) && tpl.type !== 'entry') end = a.heads[0]?.line ?? lines.length;
  }
  if (only === 'target') {
    if (pendingHeading !== null) throw new Error(`Heading not found: ${pendingHeading}`);
    return { text, line: head?.line ?? (split >= 0 ? text.slice(0, split).split('\n').length - 1 : null) };
  }
  if (pendingHeading !== null) {
    insertAt(lines, lines.length, [{ text: `* ${pendingHeading}`, eol: '\n' }]);
    start = end = lines.length; level = 2;
  }
  const ownEnd = head ? head.bodyEnd : end;
  const body = captured.replace(/\n+$/, '');
  let at;
  let add;
  if (tpl.type === 'entry') {
    const shift = level - starsOf(tpl, body);
    realign = shift !== 0;
    const shifted = releveled(body, shift);
    add = [...blank(tpl.opts.before), ...asLines(shifted), ...blank(unchanged ? Math.max(0, /\n*$/.exec(captured)[0].length - 1) : 0), ...blank(tpl.opts.after)];
    at = prepend ? (head ? ownEnd : (a.heads[0]?.line ?? lines.length)) : end;
    at = clearBlanks(lines, at);
  } else if (tpl.type === 'plain') {
    add = [...blank(tpl.opts.before), ...asLines(body), ...blank(tpl.opts.after)];
    if (split >= 0) { // the line of the match is broken there
      const line = text.slice(0, split).split('\n').length - 1;
      const col = split - (text.lastIndexOf('\n', split - 1) + 1);
      const l = lines[line];
      if (col < l.text.length) lines.splice(line, 1, { text: l.text.slice(0, col), eol: '\n' }, { ...l, text: l.text.slice(col) });
      at = line + 1;
    } else at = prepend ? afterMeta(lines, start) : head ? ownEnd : end; // plain text goes above the child headings of its target
    if (split < 0 || isBlank(lines[at])) at = clearBlanks(lines, at);
  } else if (tpl.type === 'table-line') {
    const rows = [];
    let s = -1;
    for (let i = start; i < ownEnd; i++) {
      if (/^\s*\|/.test(lines[i].text)) { if (s < 0) s = i; rows.push(i); } else if (s >= 0) break;
    }
    const row = body.trim();
    if (s < 0) {
      at = ownEnd;
      add = newTable(row).map((x) => ({ text: x, eol: '\n' }));
    } else {
      const rule = rows.findIndex((i, k) => k > 0 && /^\s*\|-/.test(lines[i].text)); // with :prepend the row goes below the rule under the header
      const k = prepend ? rule + 1 : rows.length;
      const table = alignLines([...rows.slice(0, k).map((i) => lines[i].text), row, ...rows.slice(k).map((i) => lines[i].text)]);
      lines.splice(s, rows.length, ...[...table.slice(0, k), ...table.slice(k + 1)].map((x) => ({ text: x, eol: '\n' })));
      at = s + k; add = [{ text: table[k], eol: '\n' }];
    }
  } else {
    let items = a.items.filter((it) => !it.parent && it.line >= start && it.line < ownEnd); // in a file the first list, wherever it is (0.1.259)
    for (let i = 1; t.kind === 'file' && i < items.length; i++) if (items[i].line !== items[i - 1].end) items = items.slice(0, i);
    const ref = items.length ? (prepend ? items[0] : items[items.length - 1]) : null;
    const refBullet = ref ? /^([ \t]*)([-+*]|\d+[.)])[ \t]/.exec(lines[ref.line].text) : null;
    const own = ITEM_BULLET.exec(body); // a star is a bullet only when indented
    const deep = refBullet ? refBullet[1].length : 0;
    const ind = ' '.repeat(prepend ? 0 : deep);
    const bullet = refBullet && !prepend && (own || /\d/.test(refBullet[2])) ? refBullet[2].replace(/\d+/, '1') : own ? own[0].trim() : refBullet && /\d/.test(refBullet[2]) ? `1${refBullet[2].slice(-1)}` : '-'; // an item that joins a list takes its bullet
    const [first, ...more] = (own ? body.slice(own[0].length) : body).split('\n');
    const pad = ' '.repeat(bullet.length + 1);
    const itemText = [`${ind}${bullet} ${first}`, ...more.map((l) => (l.trim() === '' ? l : `${ind}${pad}${l.replace(/^[ \t]+/, '')}`))].join('\n');
    add = [...blank(items.length && prepend ? 0 : tpl.opts.before), ...asLines(itemText), ...blank(items.length && !prepend ? 0 : tpl.opts.after)];
    renumber = items.length > 0;
    if (prepend && items.length) {
      at = items[0].line;
      if (deep > 0) for (const it of a.items.filter((x) => !x.parent && x.line >= at)) { // an indented list goes below the new item, two columns in
        if (it.line > at && !a.items.some((x) => !x.parent && x.end === it.line)) break;
        for (let i = it.line; i < it.end; i++) if (/^\s/.test(lines[i].text)) lines[i] = { ...lines[i], text: `${' '.repeat(pad.length)}${lines[i].text.slice(Math.min(deep, /^[ \t]*/.exec(lines[i].text)[0].length))}` };
      }
    } else if (items.length) at = items[items.length - 1].end;
    else at = clearBlanks(lines, prepend ? itemStart(lines, a, start) : ownEnd);
  }
  insertAt(lines, at, add);
  let out = join(lines);
  if (renumber) { // the numbers of an ordered list run on from the first
    const l = out.split('\n');
    let top = analyze(out).items.filter((it) => !it.parent);
    const mine = top.findIndex((it) => it.line <= at + add.length - 1 && at < it.end);
    let lo = mine, hi = mine; // the list it joined, and no other
    while (lo > 0 && top[lo - 1].end === top[lo].line) lo--;
    while (hi + 1 < top.length && top[hi].end === top[hi + 1].line) hi++;
    top = mine < 0 ? [] : top.slice(lo, hi + 1);
    const num = top.map((it) => /^([ \t]*)(\d+)([.)])/.exec(l[it.line]));
    const base = num[0] ? Number(num[0][2]) : 1;
    top.forEach((it, k) => { if (num[k]) l[it.line] = l[it.line].replace(/^([ \t]*)\d+/, `$1${base + k}`); });
    out = l.join('\n');
  }
  if (realign) { // an entry that was moved to another level has its tags set at the tag column
    const from = at + (tpl.opts.before ?? 0);
    const to = from + asLines(captured.replace(/\n+$/, '')).length;
    for (const h of analyze(out).heads.filter((x) => x.line >= from && x.line < to && x.tags.length)) out = setTags(out, h.line, h.tags, tagsColumn).text;
  }
  if (tpl.type === 'table-line') { // the table's formulas run over the new row
    const l = out.split('\n');
    let k = at;
    while (k < l.length && /^\s*\|/.test(l[k])) k++;
    if (/^[ \t]*#\+TBLFM:/i.test(l[k] ?? '')) out = recalc(out, k).text;
  }
  out = recountAfter(out, tpl, at + (tpl.opts.before ?? 0));
  const mark = tpl.type === 'entry' ? at + (tpl.opts.before ?? 0) : at;
  const inside = analyze(out).heads.filter((h) => h.line <= mark && mark < h.end).sort((x, y) => y.level - x.level)[0];
  return { text: out, line: at, clockLine: inside ? inside.line : null };
}
