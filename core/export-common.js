// Shared by the exporters (HTML, LaTeX, slides): the settings of a buffer, the Org element parser, headlines, numbering and link targets.
// Written from the observed output of Emacs 30.1 / Org 9.7.11 (conformance v0.1.95 and v0.1.96); no Emacs or Org source was read.

import { DEFAULT_EXPORT_VARS, ExportError, optionLine } from './export-vars.js';
import { bindVariable, createExportLisp } from './export-lisp.js';
import { scanLine, radioNames, setOwnLinkTypes } from './links.js';
import { scanEmphasis } from './emphasis.js';
import { evalLisp } from './tblisp.js';
import { classify } from './links.js';
import { indentColumns, spaced } from './flatindent.js';

// ---- Settings: #+OPTIONS and friends ------------------------------------------------------------------------------------------

export const DEFAULTS = { num: true, toc: true, H: 3, todo: true, tags: true, pri: false, p: false, '^': true, '-': true, f: true, tex: true, '|': true, title: true, author: true, email: false, creator: false, date: true, nl: false, ':': true, e: true, '*': true, "'": false, stat: true, texVerbatim: false, tasks: true, arch: 'headline', prop: false, drawers: { not: ['LOGBOOK', 'NOTES'] }, notInToc: false, brokenLinks: false, print: false, c: false, '<': true };

/** The options a buffer sets (#+OPTIONS, #+TITLE and the rest). */
export function exportSettings(text) {
  const o = { ...DEFAULTS, title: null, author: null, date: null, email: null, macros: Object.create(null), linkAbbrevs: Object.create(null), keywords: Object.create(null), selectTags: ['export'], excludeTags: ['noexport'], todoKw: ['TODO'], doneKw: ['DONE'], htmlOpts: {} };
  const kw = { todoOpen: [], todoDone: [] };
  const hidden = {}; // title:nil and the like, which hold wherever the line stands
  for (const m of text.matchAll(/^[ \t]*#\+([A-Za-z_]+):[ \t]*(.*)$/gm)) {
    const k = m[1].toUpperCase(); const v = m[2].trim();
    if (!(k in o.keywords)) o.keywords[k] = v;
    // a keyword given on several lines is its lines joined by a space
    const join = (old) => (typeof old === 'string' && old !== '' && v !== '' ? `${old} ${v}` : v);
    if (k === 'TITLE') { o.title = join(o.title); (o.raw ??= {}).title = o.title; }
    else if (k === 'SUBTITLE') o.subtitle = join(o.subtitle);
    else if (k === 'AUTHOR') { o.author = join(o.author); (o.raw ??= {}).author = o.author; }
    else if (k === 'DATE') { o.date = join(o.date); (o.raw ??= {}).date = o.date; }
    else if (k === 'EMAIL') { o.email = join(o.email); (o.raw ??= {}).email = o.email; }
    else if (k === 'DESCRIPTION') o.description = join(o.description);
    else if (k === 'KEYWORDS') o.keywordList = join(o.keywordList);
    else if (k === 'CREATOR') o.creatorText = v;
    else if (k === 'SELECT_TAGS') o.selectTags = v.split(/\s+/).filter(Boolean);
    else if (k === 'EXCLUDE_TAGS') o.excludeTags = v.split(/\s+/).filter(Boolean);
    else if (k === 'LINK') { const mm = /^(\S+)\s+(\S.*)$/.exec(v); if (mm && !(mm[1] in o.linkAbbrevs)) o.linkAbbrevs[mm[1]] = mm[2].replace(/^"(.*)"$/, '$1'); }
    else if (k === 'MACRO') { const mm = /^(\S+)\s*(.*)$/.exec(v); if (mm && !(mm[1] in o.macros)) o.macros[mm[1]] = mm[2]; }
    else if (k === 'TODO' || k === 'SEQ_TODO' || k === 'TYP_TODO') {
      const [open, done] = v.split('|');
      const strip = (s) => s.trim().split(/\s+/).filter(Boolean).map((w) => w.replace(/\(.*\)$/, ''));
      if (done === undefined) { const all = strip(open); kw.todoOpen.push(...all.slice(0, -1)); kw.todoDone.push(...all.slice(-1)); } else { kw.todoOpen.push(...strip(open)); kw.todoDone.push(...strip(done)); }
    } else if (k === 'OPTIONS') {
      // each option runs up to the first colon after it starts, so a bare ":nil" takes the option after it with it, as in Emacs (conformance 0.1.254 xo-*)
      for (const [, name, value] of v.matchAll(/(.+?):(\((?:[^)"]|"[^"]*")*\)|\S*)[ \t]*/g)) {
        const key = name.trim(); const val = value;
        const on = val !== 'nil';
        const names = () => [...val.matchAll(/"([^"]*)"/g)].map((x) => x[1]);
        if (key === 'tasks') o.tasks = val === 'nil' ? false : val === 't' ? true : val === 'todo' || val === 'done' ? val : names();
        else if (key === 'arch') o.arch = val === 'nil' ? false : val === 't' ? true : val;
        else if (key === 'prop') o.prop = val === 'nil' ? false : val === 't' ? true : names();
        else if (key === 'd') o.drawers = val === 'nil' ? { only: [] } : val === 't' ? { not: [] } : /^\(not\b/.test(val) ? { not: names() } : { only: names() };
        else if (key === 'tags' && val === 'not-in-toc') { o.tags = true; o.notInToc = true; }
        else if (key === 'tex' && val === 'verbatim') { o.tex = true; o.texVerbatim = true; }
        else if (key === 'broken-links') o.brokenLinks = val === 't' ? true : val === 'mark' ? 'mark' : false;
        else if (key === 'num') o.num = val === 'nil' ? false : /^\d+$/.test(val) ? Number(val) : true; // a value that is no number counts as t
        else if (key === 'toc') o.toc = val === 'nil' ? false : /^\d+$/.test(val) ? Number(val) : true;
        else if (key === 'H') { o.H = /^\d+$/.test(val) ? Number(val) : val === 'nil' ? 3 : 1e3; if (o.H === 1e3) o.badH = val; } // a value that is no number leaves every level a section in LaTeX; the others stop
        else if (key === '^') o['^'] = val === '{}' ? '{}' : on;
        else if (key === '<') o['<'] = val === 'active' || val === 'inactive' ? val : on;
        else if (key === '\\n') o.nl = on;
        else if (['title', 'author', 'email', 'date'].includes(key)) { if (key === 'email') o.emailOn = Boolean(on); hidden[key] = !on; }
        else if (['todo', 'tags', 'pri', 'p', 'c', '-', 'f', 'tex', '|', 'title', 'author', 'email', 'creator', 'date', 'e', ':', 'print', '*', "'", 'stat'].includes(key)) o[key] = on;
        else if (key.startsWith('html-') || key === 'html5-fancy') o.htmlOpts[key] = on;
      }
    }
  }
  for (const [key, off] of Object.entries(hidden)) if (off) o[key] = false; else if (typeof o[key] !== 'string') o[key] = null;
  if (kw.todoOpen.length || kw.todoDone.length) { o.todoKw = kw.todoOpen; o.doneKw = kw.todoDone; }
  return o;
}

// ---- Ids ----------------------------------------------------------------------------------------------------------------------

/** org + seven hexadecimal digits from a string: ids that do not change between exports of the same text (Emacs picks random ones). */
export function refOf(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return `org${(h & 0xfffffff).toString(16).padStart(7, '0')}`;
}

// ---- Element parser -----------------------------------------------------------------------------------------------------------

export const HEADING = /^(\*+)[ \t]+(.*)$/;
export const BULLET = /^([ \t]*)([-+*]|\d+[.)])([ \t]+|$)/;
export const BLOCK_BEGIN = /^[ \t]*#\+begin_(\S+)(?:[ \t]+(.*))?$/i;
export const KEYWORD = /^[ \t]*#\+([A-Za-z_][A-Za-z0-9_-]*)(?:\[[^\]]*\])?:[ \t]*(.*)$/;
export const AFFILIATED = /^(CAPTION|NAME|ATTR_[A-Za-z_]+|HEADER|RESULTS|PLOT|LABEL|SRCNAME|TBLNAME|DATA|RESNAME|RESULT|SOURCE|SRCNAME)$/i;
export const TABLE_LINE = /^[ \t]*\|/;
export const indentOf = (s) => s.match(/^[ \t]*/)[0].length;
export const isBlank = (s) => s.trim() === '';

/** Whether a block that begins at lines[i] has its end line; without one the begin line is ordinary text. */
const hasEnd = (lines, i, kind) => {
  const end = new RegExp(`^[ \\t]*#\\+end_${kind.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[ \\t]*$`, 'i');
  for (let j = i + 1; j < lines.length; j++) if (end.test(lines[j])) return true;
  return false;
};

const CLOCK_LINE = /^[ \t]*CLOCK:[ \t]*(\[\d{4}-\d\d-\d\d[^\]]*\](?:--\[\d{4}-\d\d-\d\d[^\]]*\])?)(?:[ \t]*=>[ \t]*(\d+:\d\d))?[ \t]*$/;

/** The text of a paragraph that holds only timestamps, with those the <: option leaves out taken away; null for any other paragraph. */
function keptStamps(text, mode = true) {
  if (mode === true) return null;
  const STAMPS = /(<%%\([^>\n]*\)>|<\d{4}-\d\d-\d\d[^>\n]*>(?:--<\d{4}-\d\d-\d\d[^>\n]*>)?|\[\d{4}-\d\d-\d\d[^\]\n]*\](?:--\[\d{4}-\d\d-\d\d[^\]\n]*\])?)\s*/g;
  if (text.replace(STAMPS, '').trim() !== '' || !text.trim()) return null;
  return text.trimStart().replace(STAMPS, (all, s) => ((mode === 'active' && /^<\d/.test(s)) || (mode === 'inactive' && s[0] === '[') ? all : ''));
}

/** Whether a line starts an inline task: fifteen stars or more (org-inlinetask-min-level) with org-inlinetask among org-modules. */
const isInlineTask = (line, o) => !!o?.v?.inlineTasks && /^\*{15,}[ \t]/.test(line);
const TASK_END = /^\*{15,}[ \t]+END[ \t]*$/;

/** Parses lines into elements: { type, ..., postBlank, aff }. */
export function parseElements(lines, st) {
  const out = [];
  let i = 0;
  let aff = {};
  const push = (el) => { el.aff = aff; aff = {}; el.postBlank = 0; out.push(el); return el; };
  while (i < lines.length) {
    const line = lines[i];
    if (isBlank(line)) { if (out.length) out[out.length - 1].postBlank++; i++; continue; }
    let m;
    if (isInlineTask(line, st.o)) { // its text goes up to a line of stars with END; without one the task is its one line
      let j = i + 1;
      while (j < lines.length && !/^\*+[ \t]/.test(lines[j])) j++;
      const closed = TASK_END.test(lines[j] ?? '');
      if (!TASK_END.test(line)) {
        const head = parseHeadlines([line], { ...st.o, v: { ...st.o.v, inlineTasks: false } }).heads[0];
        if (!head.comment && !head.tags.some((t) => st.o.excludeTags.includes(t))) push({ type: 'inlinetask', head, lines: closed ? lines.slice(i + 1, j) : [] });
      }
      i = closed ? j + 1 : i + 1; continue;
    }
    // affiliated keywords
    if ((m = KEYWORD.exec(line)) && AFFILIATED.test(m[1]) && !/^begin_/i.test(m[1])) {
      const k = m[1].toUpperCase();
      if (k === 'CAPTION') { aff.caption = m[2].replace(/^\[[^\]]*\]/, ''); const sh = /^[ \t]*#\+[A-Za-z_]+\[([^\]]*)\]:/.exec(line); aff.shortCaption = sh ? sh[1] : undefined; }
      else if (/^(?:NAME|TBLNAME|SRCNAME|RESNAME|SOURCE|DATA|LABEL)$/.test(k)) aff.name = m[2];
      else if (k.startsWith('ATTR_')) aff[k.toLowerCase()] = [aff[k.toLowerCase()], m[2]].filter(Boolean).join(' ');
      else if (k === 'RESULTS') aff.results = true;
      i++; continue;
    }
    if ((m = BLOCK_BEGIN.exec(line)) && hasEnd(lines, i, m[1])) {
      const kind = m[1].toLowerCase();
      let j = i + 1;
      const end = new RegExp(`^[ \\t]*#\\+end_${kind.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[ \\t]*$`, 'i');
      while (j < lines.length && !end.test(lines[j])) j++;
      const raw = lines.slice(i + 1, j);
      const keepIndent = /^(?:src|example)$/.test(kind) && /(?:^|\s)-i(?=\s|$)/.test(kind === 'src' ? (m[2] ?? '').replace(/^\s*\S+/, '') : (m[2] ?? ''));
      const pad = keepIndent ? Infinity : Math.min(...raw.filter((l) => !isBlank(l)).map(indentOf), Infinity);
      push({ type: 'block', kind, args: (m[2] ?? '').trim(), lines: raw.map((l) => (pad === Infinity ? l : l.slice(Math.min(pad, indentOf(l))))) });
      i = Math.min(j + 1, lines.length); continue;
    }
    if ((m = KEYWORD.exec(line))) { push({ type: 'keyword', key: m[1].toLowerCase(), value: m[2] }); i++; continue; }
    if ((m = CLOCK_LINE.exec(line))) { push({ type: 'clock', stamp: m[1], duration: m[2] ?? null }); i++; continue; }
    if (/^[ \t]*#( |$)/.test(line)) { while (i < lines.length && /^[ \t]*#( |$)/.test(lines[i])) i++; push({ type: 'comment' }); continue; }
    if (/^[ \t]*:( |$)/.test(line)) {
      const rows = [];
      while (i < lines.length && /^[ \t]*:( |$)/.test(lines[i])) { rows.push(lines[i].replace(/^[ \t]*: ?/, '')); i++; }
      push({ type: 'fixed', lines: rows }); continue;
    }
    if (/^[ \t]*-{5,}[ \t]*$/.test(line)) { push({ type: 'hr' }); i++; continue; }
    if (TABLE_LINE.test(line)) {
      const rows = [];
      while (i < lines.length && TABLE_LINE.test(lines[i])) { rows.push(lines[i].trim()); i++; }
      while (i < lines.length && /^[ \t]*#\+TBLFM:/i.test(lines[i])) i++;
      push({ type: 'table', rows }); continue;
    }
    if (/^[ \t]*:([A-Za-z0-9_-]+):[ \t]*$/.test(line) && !/^[ \t]*:END:/i.test(line)) {
      let j = i + 1;
      while (j < lines.length && !/^[ \t]*:END:[ \t]*$/i.test(lines[j])) j++;
      push({ type: 'drawer', name: /:([^:]+):/.exec(line)[1], lines: lines.slice(i + 1, j) });
      i = Math.min(j + 1, lines.length); continue;
    }
    if ((m = /^\[fn:([^\]\s]+)\][ \t]*(.*)$/.exec(line))) {
      const body = [m[2]];
      i++;
      while (i < lines.length && !/^\*+[ \t]/.test(lines[i]) && !/^\[fn:[^\]\s]+\]/.test(lines[i]) && !(isBlank(lines[i]) && i + 1 < lines.length && isBlank(lines[i + 1]))) { body.push(lines[i]); i++; }
      push({ type: 'fndef', label: m[1], lines: body }); continue;
    }
    if (/^[ \t]*\\begin\{([^}]+)\}/.test(line)) {
      const env = /\\begin\{([^}]+)\}/.exec(line)[1];
      let j = i + 1;
      while (j < lines.length && !new RegExp(`\\\\end\\{${env.replace(/[*]/g, '\\*')}\\}`).test(lines[j])) j++;
      push({ type: 'latex-env', lines: lines.slice(i, Math.min(j + 1, lines.length)) });
      i = Math.min(j + 1, lines.length); continue;
    }
    if ((m = BULLET.exec(line)) && !(m[2] === '*' && m[1] === '' && !st.inItem)) {
      const base = indentColumns(line);
      const items = [];
      let cur = null;
      let blank = 0;
      while (i < lines.length) {
        const l = spaced(lines[i]); // deeper items can begin with a tab
        if (isBlank(l)) { blank++; if (blank >= 2) break; if (cur) cur.lines.push(l); i++; continue; }
        const b = BULLET.exec(l);
        const ind = indentOf(l);
        if (ind < base || (ind === base && !b) || ((/^\*+[ \t]/.test(l) || l === '*') && !st.inItem)) break;
        if (ind === base && b && !(b[2] === '*' && ind === 0 && !st.inItem)) { cur = { bullet: b[2], text: l.slice(b[0].length), lines: [], width: b[0].length, blankBefore: blank }; items.push(cur); blank = 0; i++; continue; }
        if (!cur) break;
        blank = 0; cur.lines.push(l); i++;
      }
      // a trailing blank line belongs after the list
      let trail = 0;
      for (const it of items) { it.post = 0; }
      for (let k = 0; k < items.length; k++) {
        const it = items[k];
        while (it.lines.length && isBlank(it.lines[it.lines.length - 1])) { it.lines.pop(); it.post++; }
      }
      const last = items[items.length - 1];
      trail = last.post; last.post = 0;
      const el = push({ type: 'list', items, ordered: /^\d/.test(items[0].bullet), base });
      el.postBlank = trail;
      // unconsumed blank lines count too
      continue;
    }
    // paragraph
    const para = [];
    while (i < lines.length && !isBlank(lines[i])) {
      const l = lines[i];
      if (para.length && (HEADING.test(l) || KEYWORD.test(l) || CLOCK_LINE.test(l) || (BLOCK_BEGIN.test(l) && hasEnd(lines, i, BLOCK_BEGIN.exec(l)[1])) || TABLE_LINE.test(l) || /^[ \t]*#( |$)/.test(l) || /^[ \t]*-{5,}[ \t]*$/.test(l) || (BULLET.exec(l) && !(BULLET.exec(l)[2] === '*' && indentOf(l) === 0 && !st.inItem && l !== '*')) || /^\[fn:[^\]\s]+\]/.test(l) || /^[ \t]*:( |$)/.test(l) || /^[ \t]*\\begin\{/.test(l) || (/^[ \t]*:[A-Za-z0-9_-]+:[ \t]*$/.test(l) && !/^[ \t]*:END:/i.test(l) && lines.slice(i + 1).some((x) => /^[ \t]*:END:[ \t]*$/i.test(x))))) break;
      para.push(l); i++;
    }
    const left = keptStamps(para.join('\n'), st.o?.['<']);
    push(left === null ? { type: 'paragraph', lines: para } : { type: 'paragraph', lines: left.split('\n'), bare: left === '' });
  }
  return out;
}

// ---- Headlines ----------------------------------------------------------------------------------------------------------------

export function parseHeadlines(lines, o) {
  const heads = [];
  let pre = [];
  let cur = null;
  const todoSet = [...o.todoKw, ...o.doneKw];
  for (const line of lines) {
    const m = isInlineTask(line, o) ? null : HEADING.exec(line);
    if (m) {
      let rest = m[2];
      const level = m[1].length;
      let todo = null; let comment = false; let priority = null; let tags = [];
      const t = /^(\S+)(?:[ \t]+|$)/.exec(rest);
      if (t && todoSet.includes(t[1])) { todo = t[1]; rest = rest.slice(t[0].length); }
      if (/^COMMENT(?:[ \t]+|$)/.test(rest)) { comment = true; rest = rest.replace(/^COMMENT[ \t]*/, ''); }
      const p = /^\[#([A-Za-z0-9])\][ \t]*/.exec(rest);
      if (p) { priority = p[1]; rest = rest.slice(p[0].length); }
      const tg = /(?:^|[ \t]+)(:[^\s:][^\s]*:)[ \t]*$/.exec(rest);
      if (tg) { tags = tg[1].split(':').filter(Boolean); rest = rest.slice(0, tg.index); }
      cur = { level, title: rest.trim(), todo, comment, priority, tags, lines: [], children: [], index: heads.length };
      heads.push(cur);
    } else if (cur) cur.lines.push(line); else pre.push(line);
  }
  return { pre, heads };
}

export const TS_RE = /(<|\[)(\d{4}-\d\d-\d\d(?: [^\s\]>\d-][^\s\]>]*)?(?: \d\d?:\d\d(?:-\d\d?:\d\d)?)?(?: [.+]?\+\d+[hdwmy](?:\/\d+[hdwmy])?)*(?: -\d+[hdwmy])?)(>|\])/;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** format-time-string for the common directives, on the local clock. */
export function formatTime(fmt, d) {
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return fmt.replace(/%([-_0^#]?)([A-Za-z%])/g, (all, flag, c) => {
    const v = { Y: d.getFullYear(), y: p(d.getFullYear() % 100), m: p(d.getMonth() + 1), d: p(d.getDate()), e: String(d.getDate()).padStart(2, ' '), H: p(d.getHours()), M: p(d.getMinutes()), S: p(d.getSeconds()),
      B: MONTHS[d.getMonth()], b: MONTHS[d.getMonth()].slice(0, 3), A: WEEKDAYS[d.getDay()], a: WEEKDAYS[d.getDay()].slice(0, 3), F: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, T: `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`, '%': '%' }[c];
    if (v === undefined) return all;
    return flag === '-' ? String(v).replace(/^[0 ]+(?=.)/, '') : String(v);
  });
}

/**
 * The text with {{{macros}}} replaced, outside code and verbatim. Arguments are separated by commas (\, is a comma); $1, $2 ... stand for them,
 * and $0 for the first, as Org does. n(NAME) counts up, keyword(), property(), title, author, date(FORMAT), email, input-file,
 * modification-time(FORMAT) and time(FORMAT) are built in; a macro that is not defined stops the export.
 */
export function expandMacros(s, o, cur) {
  if (!s.includes('{{{')) return s;
  const global = new Map(o.v?.['org-export-global-macros'] ?? []);
  const literal = scanEmphasis(s, []).filter((e) => e.kind === 'code' || e.kind === 'verbatim');
  const inLiteral = (i) => literal.some((e) => i >= e.start && i < e.end);
  const when = (fmt, d) => formatTime(fmt, d);
  return s.replace(/\{\{\{([A-Za-z][-\w]*)(?:\(([\s\S]*?)\))?\}\}\}/g, (all, name, args, at) => {
    if (inLiteral(at)) return all;
    if (o.noMacros) return ''; // the functions before parsing ran after the macros
    const a = args === undefined ? [] : args.split(/(?<!\\),/).map((x) => x.replace(/\\,/g, ',').trim());
    if (name === 'property') {
      if (a[1] !== undefined && a[1] !== '') {
        const want = a[1].replace(/^\*/, '').trim().toLowerCase();
        const find = (hs) => { for (const h of hs) { if (h.title.trim().toLowerCase() === want) return h; const f = find(h.children ?? []); if (f) return f; } return null; };
        const h = find(o.roots ?? []);
        return h ? (headlineProps(h)[(a[0] ?? '').toUpperCase()] ?? '') : '';
      }
      return (cur ? (cur.props ?? headlineProps(cur)) : {})[(a[0] ?? '').toUpperCase()] ?? '';
    }
    if (name === 'results') return args ?? '';
    if (name === 'keyword') return o.keywords[(a[0] ?? '').toUpperCase()] ?? '';
    if (!(name in o.macros) && global.get(name)?.fn) return o.lisp.text(global.get(name), ...a);
    if (name in o.macros || global.has(name)) {
      const template = o.macros[name] ?? global.get(name);
      const arg = (n) => a[Math.max(0, Number(n) - 1)] ?? '';
      // in Lisp a bare $1 is the argument as a string; inside quotes, and in any other macro, it is the text
      const lisp = /^\(eval[ \t]/.test(template);
      const text = template.replace(lisp ? /"(?:[^"\\]|\\[\s\S])*"|\$(\d+)/g : /\$(\d+)/g, (all, n) => (n === undefined ? all.replace(/\$(\d+)/g, (_, k) => arg(k)) : lisp ? JSON.stringify(arg(n)) : arg(n)));
      const ev = /^\(eval[ \t]+([\s\S]*)\)$/.exec(text);
      if (!ev) return text;
      try { return evalLisp(ev[1]); } catch (e) { throw new ExportError(`Macro "${name}" returned an error: ${e.message}`); }
    }
    if (name === 'title') return o.raw?.title ?? (o.title === false ? '' : o.title) ?? ''; // the keyword's text, whether or not the option shows it
    if (name === 'author') return o.raw?.author ?? (o.author === false ? '' : o.author) ?? ''; // the keyword's text, whether or not the option shows it
    if (name === 'email') return o.raw?.email ?? (o.email === false ? '' : o.email) ?? ''; // the keyword's text, whether or not the option shows it
    if (name === 'date') return a[0] && /^[<[]\d{4}-\d\d-\d\d/.test(o.date ?? '') ? when(a[0], new Date(`${/\d{4}-\d\d-\d\d/.exec(o.date)[0]}T00:00:00`)) : (o.date ?? '');
    if (name === 'time') return when(a[0] ?? '%Y-%m-%d', o.now ?? new Date());
    if (name === 'modification-time') return when(a[0] ?? '%Y-%m-%d', o.modified ?? o.now ?? new Date());
    if (name === 'input-file') return o.inputFile ?? '';
    if (name === 'n') {
      const counters = (o.counters ??= new Map());
      const key = a[0] ?? '';
      const act = a[1];
      if (act === '-') return String(counters.get(key) ?? 0);
      if (act !== undefined && /^\d+$/.test(act)) { counters.set(key, Number(act)); return act; }
      counters.set(key, (counters.get(key) ?? 0) + 1);
      return String(counters.get(key));
    }
    throw new ExportError(`Undefined Org macro: ${name}; aborting`);
  });
}

export function makeContext(o, root) {
  const ctx = { o, root, notes: [], noteIndex: new Map(), radios: [], defs: new Map(), targets: new Map(), headlineOf: new Map(), coderefs: new Map(), codeState: { last: 0 }, counters: { table: 0, figure: 0, listing: 0 } };
  return ctx;
}


// ---- Code blocks: line numbers (-n, +n) and labels ((ref:name), removed by -r) ----------------------------------------------------

/** The pattern of a label at the end of a code line, from the block's -l format (default "(ref:%s)"): groups are the code, the space before the label, and the label. */
function labelPattern(args, dflt = '(ref:%s)') {
  const f = /(?:^|\s)-l\s+"((?:[^"\\]|\\.)*)"/.exec(args)?.[1].replace(/\\(["\\])/g, '$1') ?? dflt;
  const at = f.indexOf('%s');
  const lit = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return at < 0 ? null : new RegExp(`^(.*?)([ \\t]*)${lit(f.slice(0, at))}([-a-zA-Z0-9_ ]+)${lit(f.slice(at + 2))}[ \\t]*$`);
}
const switchOf = (args, flag) => new RegExp(`(?:^|\\s)${flag}(?=\\s|$)`).test(args);

/**
 * The lines of a src or example block as exported: { text, no, label } for each; `no` is the line number (-n N starts at N, +n continues
 * from the block before, plus N), and a label (the block's -l format, "(ref:name)" by default) is shown as "(name)", or with -r cut out of the text.
 * `st` carries the last number between blocks. (Emacs 30.1 results, x9-cr-*.)
 */
export function codeLines(lines, args, st, kind = 'src', tab = 1) {
  if (kind === 'src') args = args.replace(/^\s*\S+/, ''); // the first word of a src block is its language, even when it looks like a switch
  const n = /(?:^|\s)([-+])n(?:[ \t]+(\d+))?(?=\s|$)/.exec(args);
  const start = n ? (n[1] === '+' ? (n[2] ? st.last + +n[2] : st.last + 1) : n[2] ? +n[2] : 1) : null;
  const remove = switchOf(args, '-r');
  const re = labelPattern(args, st.labelFormat);
  // the labels of a block stand in one column, six past its longest line; `tab` is the width a TAB counts for
  const edge = 6 + Math.max(0, ...lines.map((l) => { const m = re?.exec(l); const t = m ? m[1] : l; return tab === 1 ? t.length : [...t].reduce((w, c) => (c === '\t' ? w + tab - (w % tab) : w + 1), 0); }));
  const out = lines.map((l, k) => {
    const m = re?.exec(l);
    return { padded: m && !remove ? `${m[1].padEnd(edge)}(${m[3]})` : null, text: m ? (remove ? m[1] : `${m[1]}${m[2]}(${m[3]})`) : l, no: start === null ? null : start + k, loc: (start ?? 1) + k, label: m ? m[3] : null, removed: Boolean(m && remove) };
  });
  if (start !== null && lines.length) st.last = start + lines.length - 1;
  return out;
}

/** The lines of a paragraph without the indentation they share. */
export const dedent = (lines) => { const n = Math.min(...lines.filter((l) => l.trim() !== '').map((l) => /^[ \t]*/.exec(l)[0].length)); return n > 0 && Number.isFinite(n) ? lines.map((l) => l.slice(n)) : lines; };

/** Every label in the document with its line number (null when its block has none): ctx.coderefs, found before the blocks are written. */
export function findCoderefs(lines, labelFormat) {
  const refs = new Map();
  const st = { last: 0, labelFormat };
  for (let i = 0; i < lines.length; i++) {
    const b = /^[ \t]*#\+BEGIN_(SRC|EXAMPLE)\b(.*)$/i.exec(lines[i]);
    if (!b) continue;
    let j = i + 1;
    while (j < lines.length && !new RegExp(`^[ \\t]*#\\+END_${b[1]}\\b`, 'i').test(lines[j])) j++;
    for (const l of codeLines(lines.slice(i + 1, j).map(unescapeCode), b[2], st, b[1].toLowerCase())) if (l.label !== null) refs.set(l.label, { loc: l.loc, removed: l.removed });
    i = j;
  }
  return refs;
}

/** The text a [[(label)]] link shows: the line number when the block cuts its labels out (-r) and is numbered, else the label; null when no block has the label. */
export function coderefText(ctx, path) {
  const label = /^\((.+)\)$/.exec(path)?.[1];
  if (label === undefined || !ctx.coderefs.has(label)) return null;
  const r = ctx.coderefs.get(label);
  return { label, text: r.removed ? String(r.loc) : label };
}

export const IMAGE = /\.(?:png|jpe?g|gif|svg|webp|bmp|tiff?|xbm|xpm)$/i;
export const isImageUrl = (p) => IMAGE.test(p.replace(/[?#].*$/s, ''));
/** Whether a link is shown as an image under the rules of org-html-inline-image-rules or org-latex-inline-image-rules; with none, a file that is an image is (conformance 0.1.252). */
export const isInlineImage = (rules, type, path) => (rules.length ? rules.some(([t, re]) => t === type && new RegExp(re.source, re.flags.replace('g', '')).test(path)) : type === 'file' && isImageUrl(path));
/** The image that a link's description names (a file: or http: link and nothing else), as { type, path }; null when it names none. */
export function shownImage(rules, desc) {
  const m = /^(file|https?):(\S+)$/.exec(desc ?? '');
  return m && isInlineImage(rules, m[1], m[2]) ? { type: m[1], path: m[2], src: m[1] === 'file' ? m[2] : desc } : null;
}

export { ExportError };

/** `:key value` pairs of an #+ATTR_HTML line. */
export function attrsOf(line) {
  const out = {};
  if (!line) return out;
  // each :key runs to the next :key; a value of several words stays whole
  for (const part of line.trim().split(/[ \t]+(?=:[A-Za-z-]+(?:[ \t]|$))/)) {
    const m = /^:([A-Za-z-]+)[ \t]+(\S[\s\S]*)$/.exec(part);
    if (m) out[m[1]] = m[2].trim().replace(/^"([^"]*)"$/, '$1');
  }
  return out;
}
export const NUMBER = /^([<>]?[-+^.0-9]*[0-9][-+^.0-9eEdDx()%:]*|0[xX][0-9a-fA-F]+|nan|[-+]?inf)$/i;

export function prepare(lines, o, ctx) {
  const { pre, heads } = parseHeadlines(lines, o);
  const excluded = (h) => h.comment || h.tags.some((t) => o.excludeTags.includes(t));
  // parent links
  const stack = [];
  for (const h of heads) {
    while (stack.length && stack[stack.length - 1].level >= h.level) stack.pop();
    h.parent = stack[stack.length - 1] ?? null;
    if (h.parent) h.parent.children.push(h);
    stack.push(h);
  }
  const roots = heads.filter((h) => !h.parent);
  const selecting = heads.some((h) => h.tags.some((t) => o.selectTags.includes(t)));
  const marked = new Set();
  if (selecting) for (const h of heads) if (h.tags.some((t) => o.selectTags.includes(t))) { for (let p = h; p; p = p.parent) marked.add(p); const down = (x) => { marked.add(x); x.children.forEach(down); }; down(h); }
  const task = (h) => h.todo && (o.tasks === false || (o.tasks === 'todo' && o.doneKw.includes(h.todo)) || (o.tasks === 'done' && !o.doneKw.includes(h.todo)) || (Array.isArray(o.tasks) && !o.tasks.includes(h.todo)));
  const drop = (h) => excluded(h) || task(h) || (o.arch === false && h.tags.includes('ARCHIVE')) || (selecting && !marked.has(h)) || (h.parent && drop(h.parent));
  heads.forEach((h) => { h.dropped = drop(h); });
  return { pre: selecting ? [] : pre, heads, roots };
}

export const headlineProps = (h) => {
  const props = {};
  const m = /^(?:[ \t]*(?:SCHEDULED|DEADLINE|CLOSED):[^\n]*\n?)*[ \t]*:PROPERTIES:\n([\s\S]*?)\n[ \t]*:END:/m.exec(h.lines.join('\n'));
  if (m) for (const l of m[1].split('\n')) { const p = /^[ \t]*:([^:\s]+):[ \t]*(.*)$/.exec(l); if (p) props[p[1].toUpperCase()] = p[2].trim(); }
  return props;
};



/** What a link that cannot be resolved becomes: nothing with broken-links:t, [BROKEN LINK: path] with mark, otherwise the export stops. */
export function brokenLink(ctx, path, esc = (x) => x) {
  const b = ctx.o.brokenLinks;
  if (b) ctx.o.report?.(`broken link: ${path} (${b === true ? 'left out' : 'marked'})`);
  if (b === true) return '';
  if (b === 'mark') return esc(`[BROKEN LINK: ${path}]`);
  throw new ExportError(`Org export aborted.  Unable to resolve link: "${path}"\nSee ‘org-export-with-broken-links’`);
}

const INCLUDE = /^([ \t]*)#\+(INCLUDE|SETUPFILE):[ \t]+(?:"([^"]*)"|(\S+))(.*)$/i;
/** A code line as Org writes it inside a block: a leading * or #+ gets a comma in front, and the exporters take it off again. */
export const unescapeCode = (l) => l.replace(/^([ \t]*),(,*(?:\*|#\+))/, '$1$2');
export const escapeCode = (l) => l.replace(/^([ \t]*)(,*)(\*|#\+)/, '$1$2,$3');

/** The lines of one included file as :lines, a search option and :only-contents choose them. */
function includedLines(content, search, props, target) {
  let lines = content.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  if (search?.startsWith('*')) {
    const want = search.slice(1).trim();
    const from = lines.findIndex((l) => { const m = HEADING.exec(l); return m && stripHeading(l) === want; });
    if (from < 0) throw new ExportError(`No match for fuzzy expression: ${search} for ${target}`);
    const lvl = HEADING.exec(lines[from])[1].length;
    let end = lines.length;
    for (let i = from + 1; i < lines.length; i++) { const m = HEADING.exec(lines[i]); if (m && m[1].length <= lvl) { end = i; break; } }
    lines = lines.slice(from, end);
    if (/^(t|yes)$/i.test(props['only-contents'] ?? '')) {
      let k = 1;
      if (/^[ \t]*(?:SCHEDULED|DEADLINE|CLOSED):/.test(lines[k] ?? '')) k++;
      if (/^[ \t]*:PROPERTIES:[ \t]*$/i.test(lines[k] ?? '')) { while (k < lines.length && !/^[ \t]*:END:/i.test(lines[k])) k++; k++; }
      lines = lines.slice(k);
    }
  } else if (search) {
    // a text search must find the text; the other kinds (custom id, regexp, coderef, line) are not supported here
    const norm = (t) => t.toLowerCase().replace(/\s+/g, ' ');
    if (!/^[^#/(\d]/.test(search) || !lines.some((l) => norm(l).includes(norm(search)))) throw new ExportError(`No match for fuzzy expression: ${search} for ${target}`);
  }
  const range = /^(\d*)-(\d*)$/.exec(props.lines ?? '');
  if (range) {
    // both ends are positions in the file (the end is not included); the lines between them are taken whichever comes first
    const a = range[1] ? Math.max(0, Number(range[1]) - 1) : 0;
    const b = range[2] ? Math.max(0, Number(range[2]) - 1) : lines.length;
    lines = lines.slice(Math.min(a, b), Math.max(a, b));
  }
  return lines;
}
const stripHeading = (l) => l.replace(/^\*+[ \t]+/, '').replace(/^(?:[A-Z][A-Z0-9_-]*[ \t]+)?(?:\[#[A-Z]\][ \t]+)?/, '').replace(/[ \t]+:[\w@#%:]+:[ \t]*$/, '').trim();

/**
 * The text with #+INCLUDE and #+SETUPFILE lines replaced by the text of the files they name, as Org does before it parses.
 * The files come from opts.readFile(path), which gets the name from the folder of opts.base (the file being exported) and returns the text or nothing; this module reads nothing itself.
 */
/** A file name as seen from the folder of the file `base`; a name from the root (/...) or the home folder (~) is kept as it is. */
export function resolveFrom(base, path) {
  if (/^[/~]/.test(path)) return path;
  const parts = base.split('/').slice(0, -1);
  for (const seg of path.split('/')) { if (seg === '..') parts.pop(); else if (seg !== '.' && seg !== '') parts.push(seg); }
  return parts.join('/');
}

/**
 * attachment: links as file: links. A heading's own DIR property names the folder of its attachments (a folder is not inherited by
 * the headings below, as in Emacs); without one the file is named beside the document. Emacs writes the full path of the folder, which
 * Serita cannot know, so the link keeps the folder as written.
 */
export function resolveAttachments(text) {
  if (!/\[\[attachment:/.test(text)) return text;
  const lines = text.split('\n');
  let dir = '';
  let block = null;
  const heads = [];
  lines.forEach((l, i) => { if (/^\*+ /.test(l)) heads.push(i); });
  const dirOf = (from) => {
    const end = heads.find((h) => h > from) ?? lines.length;
    for (let i = from + 1; i < end; i++) { const m = /^[ \t]*:DIR:[ \t]+(\S.*?)[ \t]*$/i.exec(lines[i]); if (m) return m[1]; if (/^[ \t]*:END:/i.test(lines[i])) break; }
    return '';
  };
  return lines.map((l, i) => {
    if (/^\*+ /.test(l)) { dir = dirOf(i); return l; }
    if (block) { if (new RegExp(`^[ \\t]*#\\+END_${block}\\b`, 'i').test(l)) block = null; return l; }
    const b = /^[ \t]*#\+BEGIN_(\S+)/i.exec(l);
    if (b) { if (/^(src|example|export|comment)$/i.test(b[1])) block = b[1]; return l; }
    return l.replace(/\[\[attachment:([^\]]+)\]/g, (all, name) => `[[file:${dir ? `${dir.replace(/\/+$/, '')}/` : ''}${name}]`);
  }).join('\n');
}

export function expandDocument(text, opts = {}, depth = 0, base = opts.base ?? '') {
  if (!/^[ \t]*#\+(?:INCLUDE|SETUPFILE):/im.test(text)) return text;
  if (depth > 10) throw new ExportError('Recursive file inclusion');
  // A file is named from the folder of the file that includes it; a name from the root (/...) is kept as it is.
  const resolve = (path) => {
    if (/^[/~]/.test(path)) return path;
    const parts = base.split('/').slice(0, -1);
    for (const seg of path.split('/')) { if (seg === '..') parts.pop(); else if (seg !== '.' && seg !== '') parts.push(seg); }
    return parts.join('/');
  };
  const out = [];
  let level = 0;
  let block = null;
  for (const line of text.split('\n')) {
    const h = HEADING.exec(line);
    if (block) { if (new RegExp(`^[ \\t]*#\\+END_${block}\\b`, 'i').test(line)) block = null; out.push(line); continue; }
    const b = /^[ \t]*#\+BEGIN_(\S+)/i.exec(line);
    if (b) { if (/^(src|example|export|comment)$/i.test(b[1])) block = b[1]; out.push(line); continue; }
    if (h) { level = h[1].length; out.push(line); continue; }
    const m = INCLUDE.exec(line);
    if (!m) { out.push(line); continue; }
    const [, , kind, quoted, bare, rest] = m;
    const target = quoted ?? bare;
    const [path, search] = target.split('::');
    const full = resolve(path);
    const got = opts.readFile?.(full);
    if (kind.toUpperCase() === 'SETUPFILE') {
      // Org reports a settings file it cannot read in the message line and goes on.
      if (typeof got === 'string') out.push(...expandDocument(got, opts, depth + 1, full).replace(/\n$/, '').split('\n'));
      continue;
    }
    if (typeof got !== 'string') throw new ExportError(`Cannot include file ${path}`);
    const props = {};
    for (const p of rest.matchAll(/:([\w-]+)[ \t]+(?:"([^"]*)"|(\S+))/g)) props[p[1].toLowerCase()] = p[2] ?? p[3];
    const words = rest.replace(/:[\w-]+[ \t]+(?:"[^"]*"|\S+)/g, '').trim().split(/\s+/).filter(Boolean);
    let [env, ...extra] = words;
    // a :lines value that is not a range is left in the line, and its text becomes the name of the block
    if (!env && props.lines !== undefined && !/^\d*-\d*$/.test(props.lines)) env = props.lines;
    const lang = extra.join(' ');
    let lines = includedLines(expandDocument(got, opts, depth + 1, full), search, props, target);
    if (!env) {
      const min = Math.min(Infinity, ...lines.flatMap((l) => HEADING.exec(l)?.[1].length ?? []));
      const want = props.minlevel ? Number(props.minlevel) : level + 1;
      if (min !== Infinity && want !== min) lines = lines.map((l) => { const x = HEADING.exec(l); return x ? '*'.repeat(Math.max(1, x[1].length + want - min)) + l.slice(x[1].length) : l; });
      out.push(...lines);
    } else {
      const raw = /^(src|example|export)$/i.test(env);
      out.push(`#+BEGIN_${env}${lang ? ` ${lang}` : ''}`, ...(raw ? lines.map(escapeCode) : lines), `#+END_${env}`);
    }
  }
  return out.join('\n');
}

/** Reads a buffer for export: settings, the region chosen, headlines with numbers and ids, and the link targets. */
/** A call to a Babel block that no #+NAME: names stops the export, as Emacs's does (it evaluates the call; nothing here does). */
function checkBabelCalls(lines) {
  const names = new Set();
  const calls = [];
  let block = null;
  for (const l of lines) {
    if (block) { if (new RegExp(`^[ \\t]*#\\+END_${block}\\b`, 'i').test(l)) block = null; continue; }
    const b = /^[ \t]*#\+BEGIN_(src|example|export|comment)\b/i.exec(l);
    if (b) { block = b[1]; continue; }
    const n = /^[ \t]*#\+(?:NAME|RESNAME):[ \t]*(\S+)/i.exec(l);
    if (n) { names.add(n[1]); continue; }
    const c = /^[ \t]*#\+CALL:[ \t]*([^\s([]+)/i.exec(l);
    if (c) calls.push(c[1]);
    for (const m of l.matchAll(/(?:^|[ \t(])call_([^\s([{]+?)(?:\[[^\]]*\])?\(/g)) calls.push(m[1]);
  }
  for (const c of calls) if (!names.has(c)) throw new ExportError(`Unknown Babel reference: ${c}`);
}

export function loadDocument(text, opts = {}) {
  const read = (vars, more = '') => {
    const own = text + more;
    const s = exportSettings(optionLine(vars) + own);
    s.keywords.LANGUAGE ??= vars['org-export-default-language'];
    s.v = vars; // the org-html-, org-latex- and org-ascii- variables (core/export-vars.js)
    if (opts.backend === 'html' && !/^[ \t]*#\+OPTIONS:.*(?:^|\s)tex:/im.test(own)) { const w = s.v['org-html-with-latex']; s.tex = w !== 'nil'; s.texVerbatim = w === 'verbatim'; }
    return s;
  };
  const vars = opts.vars ?? DEFAULT_EXPORT_VARS;
  let o = read(vars);
  o.inputFile = (opts.base ?? '').replace(/^.*\//, '');
  const change = opts.lisp?.optionChanges({ o, vars, user: opts.user, email: opts.email, body: opts.body }); // org-export-filter-options-functions
  if (change) { o = read(change.vars, change.words.length ? `\n#+OPTIONS: ${change.words.join(' ')}` : ''); change.set(o); }
  o.labelFormat = opts.coderefLabelFormat ?? '(ref:%s)'; o.report = opts.report; o.now = opts.now; o.modified = opts.modified; o.inputFile = (opts.base ?? '').replace(/^.*\//, ''); o.base = opts.base ?? ''; o.readFile = opts.readFile;
  o.noMacros = Boolean(opts.noMacros); o.lisp = opts.lisp ?? null;
  const ctx = makeContext(o, null);
  ctx.lisp = o.lisp; ctx.filters = Boolean(o.lisp?.any()); ctx.ownLinks = Boolean(o.lisp?.linkTypes().length);
  let lines = text.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  checkBabelCalls(lines);
  if (o.badH !== undefined && opts.backend !== 'latex') throw new ExportError(`Wrong type argument: number-or-marker-p, ${o.badH}`);
  let region = lines;
  if (opts.subtree !== undefined && opts.subtree !== null) {
    const start = opts.subtree;
    const lvl = HEADING.exec(lines[start])?.[1].length ?? 1;
    let end = lines.length;
    for (let i = start + 1; i < lines.length; i++) { const m = HEADING.exec(lines[i]); if (m && m[1].length <= lvl) { end = i; break; } }
    region = lines.slice(start, end);
  }
  if (opts.visible) {
    const base = opts.subtree ?? 0;
    region = region.filter((_, i) => opts.visible.has(base + i));
  }
  const { pre, heads, roots } = prepare(region, o, ctx);
  o.roots = roots;
  const live = heads.filter((h) => !h.dropped);
  // numbering and ids
  const numbered = (h, depth) => o.num === true || (typeof o.num === 'number' && depth <= o.num);
  // a headline's level is its stars less those the shallowest one has; numbers pad a skipped level with 0 (1.0.1)
  const minLevel = live.length ? Math.min(...live.map((h) => h.level)) : 1;
  const counters = [];
  const walk = (list, inheritedUnnum) => {
    for (const h of list) {
      if (h.dropped) continue;
      const depth = h.level - minLevel + 1;
      h.depth = depth;
      h.props = headlineProps(h);
      // UNNUMBERED is inherited; any value but nil switches the numbers off and "notoc" also keeps the headline out of the table of contents
      h.unnum = h.props.UNNUMBERED ?? inheritedUnnum;
      h.unnumbered = h.unnum !== undefined && h.unnum.toLowerCase() !== 'nil';
      h.notoc = h.unnumbered && h.unnum.toLowerCase() === 'notoc';
      if (depth <= o.H) {
        h.isNumbered = numbered(h, depth) && !h.unnumbered;
        if (h.isNumbered) {
          counters.length = Math.min(counters.length, depth);
          while (counters.length < depth - 1) counters.push(0);
          counters[depth - 1] = (counters[depth - 1] ?? 0) + 1;
          h.numPath = [...counters]; h.number = h.numPath.join('.');
        } else { h.numPath = null; h.number = undefined; }
      } else { h.low = true; }
      h.ref = refOf(`h:${h.index}:${h.title}`);
      h.id = h.props.CUSTOM_ID || h.ref;
      h.archived = o.arch === 'headline' && h.tags.includes('ARCHIVE');
      walk(h.children, h.unnum);
    }
  };
  walk(roots);
  ctx.byCustomId = new Map(); ctx.byId = new Map(); ctx.byIdFold = new Map(); ctx.byTitle = new Map(); ctx.byRaw = new Map();
  for (const h of live) { const entry = { id: h.id, ref: h.ref, number: h.number }; if (h.props.CUSTOM_ID && !ctx.byCustomId.has(h.props.CUSTOM_ID)) ctx.byCustomId.set(h.props.CUSTOM_ID, entry); if (h.props.ID && !ctx.byId.has(h.props.ID)) ctx.byId.set(h.props.ID, entry); if (h.props.ID && !ctx.byIdFold.has(h.props.ID.toLowerCase())) ctx.byIdFold.set(h.props.ID.toLowerCase(), entry); ctx.byTitle.set(h.title.trim().toLowerCase(), { id: h.id, ref: h.ref, number: h.number }); }
  // targets and radio targets, with the headline each sits in
  const scanTargets = (lns, head) => {
    for (const l of lns) for (const t of scanLine(l)) {
      if (t.kind === 'target' || t.kind === 'radio') ctx.targets.set(t.name.toLowerCase(), { id: refOf(`t:${t.name}`), number: head?.number });
      if (t.kind === 'radio') ctx.radios.push(t.name);
    }
  };
  scanTargets(pre, null);
  for (const h of live) scanTargets(h.lines, h);
  ctx.radios = radioNames([...pre, ...live.flatMap((h) => h.lines)].join('\n'));
  ctx.codeState.labelFormat = o.labelFormat;
  ctx.coderefs = findCoderefs([...pre, ...live.flatMap((h) => h.lines)], o.labelFormat);
  // named elements
  for (const h of [null, ...live]) for (const l of (h ? h.lines : pre)) { const nm = /^[ \t]*#\+(?:NAME|TBLNAME|SRCNAME|RESNAME|SOURCE|DATA|LABEL):[ \t]*(\S+)/i.exec(l); if (nm) ctx.targets.set(nm[1].toLowerCase(), { id: refOf(`name:${nm[1]}`), number: h?.number }); }
  return { o, ctx, pre, roots, live, heads };
}

/** The property lines the prop: option exports: K: v for each property it names (all with prop:t). */
export function exportedProperties(drawerLines, prop) {
  const out = [];
  for (const l of drawerLines) {
    const m = /^[ \t]*:([^:\s]+):[ \t]*(.*)$/.exec(l);
    if (m && (prop === true || prop.some((n) => n.toUpperCase() === m[1].toUpperCase()))) out.push(`${m[1]}: ${m[2]}`.trimEnd());
  }
  return out;
}

/** Whether a drawer is exported: any but PROPERTIES as the d: option says. */
export function drawerShown(name, o) {
  if (/^PROPERTIES$/i.test(name)) return false;
  const d = o.drawers;
  const listed = (d.only ?? d.not).some((n) => n.toUpperCase() === name.toUpperCase());
  return d.only ? listed : !listed;
}

/** A link written with an abbreviation (#+LINK: gh https://github.com/%s) as the link it stands for: %s is the tag, %h the tag with its characters escaped for a URL, %(identity) the tag after the function. */
export function expandAbbrev(it, o) {
  if (it.kind !== 'bracket' || it.type !== 'fuzzy' || it.path.startsWith('*')) return it;
  const m = /^([^:\s]+):([\s\S]*)$/.exec(it.path);
  const template = m && Object.prototype.hasOwnProperty.call(o.linkAbbrevs ?? {}, m[1]) ? o.linkAbbrevs[m[1]] : null;
  if (template === null) return it;
  const tag = m[2];
  const hexify = (t) => [...new TextEncoder().encode(t)].map((b) => (/[A-Za-z0-9\-_.~]/.test(String.fromCharCode(b)) ? String.fromCharCode(b) : `%${b.toString(16).toUpperCase().padStart(2, '0')}`)).join('');
  let url;
  if (/%(?:s|h|\(identity\))/.test(template)) url = template.replace(/%(s|h|\(identity\))/g, (_, k) => (k === 'h' ? hexify(tag) : tag));
  else if (/%\(/.test(template)) return it;
  else url = template + tag;
  return { ...it, ...classify(url), expanded: url };
}

/**
 * A table's rows without its special column: when every row's first cell is empty or a mark (# ! * _ ^ $ /) the column is not exported,
 * and the rows marked ! _ ^ $ go with it; a / row stays only for the alignment cookies it holds.
 */
export function dropSpecialColumn(rows, rule) {
  const MARKS = ['', '#', '!', '*', '_', '^', '$', '/'];
  const data = rows.filter((r) => r !== rule);
  if (!data.length || !data.every((r) => MARKS.includes(r[0] ?? ''))) return rows.filter((r) => r === rule || r[0] !== '/'); // without a special column a row that starts with / is still left out
  const COOKIE = /^<([lrc])?(\d+)?>$/;
  const out = [];
  for (const r of rows) {
    if (r === rule) { out.push(r); continue; }
    const rest = r.slice(1);
    if (['!', '_', '^', '$'].includes(r[0])) continue;
    if (r[0] === '/' && !(rest.some((c) => c !== '') && rest.every((c) => c === '' || COOKIE.test(c)))) continue;
    out.push(rest);
  }
  return out;
}

/** The planning line of an entry as [keyword, timestamp, the space after it] in the order exports write them; [] for any other line. */
export function planningParts(line) {
  if (!/^[ \t]*(?:SCHEDULED|DEADLINE|CLOSED):/.test(line ?? '')) return [];
  const order = ['CLOSED', 'DEADLINE', 'SCHEDULED'];
  return [...line.matchAll(/(SCHEDULED|DEADLINE|CLOSED):[ \t]*([<[][^>\]]*[>\]])( ?)/g)].map((m) => m.slice(1, 4)).sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
}

/** `objects` with the export snippets of the text (@@html:<b>@@) added, and without what stands inside one; a snippet in code or verbatim is text. */
export function withSnippets(text, objects, literal) {
  if (!text.includes('@@')) return objects;
  const found = [...text.matchAll(/@@([-A-Za-z0-9]+):([\s\S]*?)@@/g)].map((m) => ({ start: m.index, end: m.index + m[0].length, kind: 'snippet', backend: m[1].toLowerCase(), value: m[2] }))
    .filter((x) => !literal.some((e) => e.start < x.start && e.end > x.end) && !objects.some((o) => o.start < x.start && o.end > x.start));
  return [...objects.filter((o) => !found.some((x) => o.start >= x.start && o.end <= x.end)), ...found].sort((a, b) => a.start - b.start);
}

// ---- Lisp functions in an export (core/export-lisp.js) ----------------------------------------------------------------------------

const OBJECT_KINDS = { strike: 'strike-through', snippet: 'export-snippet', bracket: 'link', angle: 'link', plain: 'link', 'radio-link': 'link', radio: 'radio-target', footnote: 'footnote-reference' };
const ELEMENT_KINDS = { list: 'plain-list', fixed: 'fixed-width', hr: 'horizontal-rule', 'latex-env': 'latex-environment', propdrawer: 'property-drawer' };
const BLOCK_KINDS = ['src', 'example', 'export', 'quote', 'center', 'verse'];
/** The kind a filter knows an element by. */
export const elementKind = (el) => (el.type === 'block' ? (BLOCK_KINDS.includes(el.kind) ? `${el.kind}-block` : 'special-block') : ELEMENT_KINDS[el.type] ?? el.type);
/** A text through the filters of a kind, when there are any. */
export const through = (ctx, kind, text) => (ctx.filters ? ctx.lisp.filter(kind, text, ctx.inToc) : text);
/** The object that `out` ends with from `before`, through its filter with the spaces after it, which are its own; gives the new text and where the source goes on. */
export function filteredObject(ctx, it, out, before, s, pos) {
  const blanks = /^[ \t]*/.exec(s.slice(pos))[0];
  return { out: out.slice(0, before) + through(ctx, OBJECT_KINDS[it.kind] ?? it.kind, out.slice(before) + blanks), pos: pos + blanks.length };
}

/** The document with every macro outside blocks written out, as it is when the functions before parsing see it. */
function withMacros(text, opts) {
  let gone = 0; // the level of a COMMENT heading: its subtree is left out before those functions run
  text = text.split('\n').filter((l) => { const m = HEADING.exec(l); if (m && (!gone || m[1].length <= gone)) gone = /^(?:\S+[ \t]+)?(?:\[#.\][ \t]+)?COMMENT(?:[ \t]|$)/.test(m[2]) && /(?:^|[ \t])COMMENT(?:[ \t]|$)/.test(m[2]) ? m[1].length : 0; return !gone; }).join('\n');
  if (!text.includes('{{{')) return text;
  const { o, heads } = loadDocument(text, { ...opts, lisp: null });
  const out = [];
  let block = null;
  let k = -1;
  for (const line of text.split('\n')) {
    if (HEADING.test(line) && !block) k++;
    const b = /^[ \t]*#\+(BEGIN|END)_(\S+)/i.exec(line);
    if (b) { if (!block && /^begin$/i.test(b[1]) && /^(?:src|example|export|comment)$/i.test(b[2])) block = b[2].toLowerCase(); else if (block === b[2].toLowerCase()) block = null; }
    out.push(block || /^[ \t]*#(?:\+MACRO:| |$)/i.test(line) ? line : expandMacros(line, o, heads[k] ?? null));
  }
  return out.join('\n');
}

/** Runs `edit` on the text an export covers: the whole document, or the subtree that starts at a line; only the visible lines when some are hidden. Gives the new text and scope. */
export function editScope(text, { subtree = null, visible = null }, edit) {
  let lines = text.split('\n');
  let start = subtree;
  if (visible) { if (start !== null) start = lines.slice(0, start).filter((_, i) => visible.has(i)).length; lines = lines.filter((_, i) => visible.has(i)); }
  if (start === null) return { text: edit(lines.join('\n')), subtree: null, visible: null };
  const level = HEADING.exec(lines[start])?.[1].length ?? 1;
  let end = start + 1;
  for (; end < lines.length; end++) { const m = HEADING.exec(lines[end]); if (m && m[1].length <= level) break; }
  const region = edit(lines.slice(start, end).join('\n')).split('\n');
  const first = Math.max(0, region.findIndex((l) => HEADING.test(l)));
  return { text: [...lines.slice(0, start), ...region, ...lines.slice(end)].join('\n'), subtree: start + first, visible: null };
}

/** An export from its text to its result: included files, #+BIND: lines, the functions before parsing, the user's own link types, and the filter of the finished text. */
export function exportWith(backend, text, opts, go) {
  let { subtree = null, visible = null } = opts;
  let t = resolveAttachments(expandDocument(text, opts));
  const lisp = opts.lisp ?? createExportLisp();
  lisp.begin(backend);
  let vars = opts.vars ?? DEFAULT_EXPORT_VARS;
  if (vars['org-export-allow-bind-keywords']) { vars = { ...vars }; for (const m of t.matchAll(/^[ \t]*#\+BIND:[ \t]*(.*)$/gim)) bindVariable(m[1], vars, lisp); }
  const hooked = lisp.hasParsing();
  if (hooked) ({ text: t, subtree, visible } = editScope(withMacros(t, { ...opts, vars, backend }), { subtree, visible }, (x) => lisp.beforeParsing(x)));
  setOwnLinkTypes(lisp.linkTypes());
  try { return lisp.filter('final-output', go(t, { ...opts, vars, lisp, subtree, visible, noMacros: hooked })); } finally { setOwnLinkTypes([]); }
}

/** An inline task whose function gave nothing: it goes with the blank lines after it. */
export const LEFT_OUT = Symbol('left out');
/** What the function for a heading or an inline task gets first: the keyword, its type, the priority as a character code, the text and the tags; nil for what the options leave out. */
export function headArgs(h, ctx, task, text) {
  const { o } = ctx;
  const type = h.todo && (task || o.todo) ? { sym: o.doneKw.includes(h.todo) ? 'done' : 'todo' } : null;
  return [h.todo && o.todo ? h.todo : null, type, h.priority && o.pri ? h.priority.codePointAt(0) : null, text, o.tags && h.tags.length ? [...h.tags] : null];
}
