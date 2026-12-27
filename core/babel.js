// Org Babel: running the source blocks of a buffer (Emacs Lisp and Calc), their header arguments and :var references, the results
// written under the block, #+CALL lines and inline blocks, :cache, noweb, tangling and the export preprocessing. Pure text in, text out;
// what the app owns (the confirmation sheet, the interpreter instance, writing files) comes in through the `ctx` argument.
// Written from the Org manual and from behavior observed in Emacs 30.1 / Org 9.7.11; no Emacs source was read.

import { pythonIndent } from './pyindent.js';
import { copyOf, tryLisp } from './lisp-files.js';
import { indentLisp, indentOf } from './lisp-indent.js';
import { settingsText } from './setupfile.js';
import { readForms, sym } from './lisp-read.js';
import { show, cons, errorMessage, Pair } from './lisp-lib.js';
import { Flo, norm } from './lisp-num.js';
import { evaluate as calcEvaluate, text as calcText, DEFAULTS as CALC } from './calc.js';
import { alignLines } from './table.js';
import { escapeCode, unescapeCode } from './export-common.js';

export class BabelError extends Error {}
const fail = (m) => { throw new BabelError(m); };

// ---- SHA-1 (for :cache) ------------------------------------------------------------------------------------------------------------------
/** The SHA-1 of a string's UTF-8 bytes, as 40 hex digits (what `sha1` gives in Emacs). */
export function sha1(s) {
  const bytes = new TextEncoder().encode(s);
  const n = bytes.length;
  const padded = new Uint8Array(((n + 8) >> 6 << 6) + 64);
  padded.set(bytes); padded[n] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(padded.length - 8, Math.floor((n * 8) / 2 ** 32)); dv.setUint32(padded.length - 4, (n * 8) >>> 0);
  let [h0, h1, h2, h3, h4] = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
  const w = new Uint32Array(80);
  const rol = (x, k) => ((x << k) | (x >>> (32 - k))) >>> 0;
  for (let o = 0; o < padded.length; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 80; i++) w[i] = rol(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
    let [a, b, c, d, e] = [h0, h1, h2, h3, h4];
    for (let i = 0; i < 80; i++) {
      const [f, k] = i < 20 ? [(b & c) | (~b & d), 0x5a827999] : i < 40 ? [b ^ c ^ d, 0x6ed9eba1] : i < 60 ? [(b & c) | (b & d) | (c & d), 0x8f1bbcdc] : [b ^ c ^ d, 0xca62c1d6];
      const t = (rol(a, 5) + (f >>> 0) + e + k + w[i]) >>> 0;
      [e, d, c, b, a] = [d, c, rol(b, 30), a, t];
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0; h4 = (h4 + e) >>> 0;
  }
  return [h0, h1, h2, h3, h4].map((x) => x.toString(16).padStart(8, '0')).join('');
}

// ---- finding things ----------------------------------------------------------------------------------------------------------------------
const BEGIN = /^([ \t]*)#\+begin_src(?:[ \t]+(\S+))?(.*)$/i;
const END = /^[ \t]*#\+end_src[ \t]*$/i;
const KEYWORD = /^[ \t]*#\+(\w+)(?:\[[^\]]*\])?:[ \t]*(.*)$/;
const LANGS = { 'emacs-lisp': 'emacs-lisp', elisp: 'emacs-lisp', calc: 'calc' };
export const languageOf = (lang) => LANGS[lang] ?? null;

const unindent = (lines) => {
  const ind = Math.min(...lines.filter((l) => l.trim()).map((l) => /^[ \t]*/.exec(l)[0].length), Infinity);
  return lines.map((l) => (l.trim() ? l.slice(ind === Infinity ? 0 : ind) : ''));
};

/** Every source block: line numbers (0-based) of its #+begin_src and #+end_src, language, header text, body (without protecting commas), name and #+HEADER: lines. */
export function blocks(text) {
  const lines = text.split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const m = BEGIN.exec(lines[i]);
    if (!m) continue;
    let e = i + 1;
    while (e < lines.length && !END.test(lines[e]) && !/^\*+ /.test(lines[e])) e++;
    if (e >= lines.length || !END.test(lines[e])) continue; // a block with a heading in it is no block
    let name = null; const headers = []; let first = i;
    for (let k = i - 1; k >= 0; k--) {
      const kw = KEYWORD.exec(lines[k]);
      if (!kw) break;
      first = k;
      const key = kw[1].toLowerCase();
      if (key === 'name' && name === null) name = kw[2].trim();
      else if (key === 'header') headers.unshift(kw[2]);
    }
    const body = unindent(lines.slice(i + 1, e)).map(unescapeCode); // the comma that keeps a line from being a heading or a keyword is not part of the code
    out.push({ begin: i, end: e, first, indent: m[1], lang: m[2] ?? '', args: m[3].trim(), name, headers, body: body.length ? `${body.join('\n')}\n` : '' });
    i = e;
  }
  return out;
}
export const blockAt = (text, line) => blocks(text).find((b) => line >= b.begin && line <= b.end) ?? null;
export const blockNamed = (text, name) => blocks(text).find((b) => b.name === name) ?? null;

const CALL = /^([ \t]*)#\+call:[ \t]*([^\s([]+)(?:\[([^\]]*)\])?\(([^)]*)\)(?:[ \t]+(.*))?$/i;
/** The #+CALL: line at `line`: block name, header text inside [], arguments and the header text after. */
export function callAt(text, line) {
  const m = CALL.exec(text.split('\n')[line] ?? '');
  return m ? { indent: m[1], name: m[2], inside: m[3] ?? '', args: m[4], end: m[5] ?? '' } : null;
}

const INLINE_SRC = /src_([^\s[{]+)(?:\[([^\]]*)\])?\{([^\n}]*)\}/g;
const INLINE_CALL = /call_([^\s[(]+?)(?:\[([^\]]*)\])?\(([^)\n]*)\)(?:\[([^\]]*)\])?/g;
const RESULT_MACRO = /^ ?\{\{\{results\(.*?\)\}\}\}/;
/** The inline src_ or call_ whose text covers column `col` of the line, or null. */
export function inlineAt(text, line, col) {
  const s = text.split('\n')[line] ?? '';
  for (const [re, kind] of [[INLINE_SRC, 'src'], [INLINE_CALL, 'call']]) {
    re.lastIndex = 0;
    for (let m; (m = re.exec(s));) {
      if (col < m.index || col > m.index + m[0].length) continue;
      const base = { kind, from: m.index, to: m.index + m[0].length, line };
      return kind === 'src' ? { ...base, lang: m[1], header: m[2] ?? '', body: m[3] } : { ...base, name: m[1], inside: m[2] ?? '', args: m[3], end: m[4] ?? '' };
    }
  }
  return null;
}

// ---- header arguments --------------------------------------------------------------------------------------------------------------------
/** Splits ":key value :key value" into [key, value] pairs; a value runs to the next " :key" outside quotes and brackets. */
export function splitArgs(s) {
  const out = [];
  let i = s.search(/:\S/);
  while (i >= 0 && i < s.length) {
    let j = i + 1;
    while (j < s.length && !/\s/.test(s[j])) j++;
    const key = s.slice(i, j);
    let depth = 0; let q = false; let k = j;
    for (; k < s.length; k++) {
      const c = s[k];
      if (q) { if (c === '\\') k++; else if (c === '"') q = false; continue; }
      if (c === '"') q = true; else if (c === '(' || c === '[') depth++; else if (c === ')' || c === ']') depth--;
      else if (depth <= 0 && /\s/.test(c) && /^\s+:[^\s]/.test(s.slice(k))) break;
    }
    out.push([key, s.slice(j, k).trim()]);
    i = k < s.length ? s.indexOf(':', k) : s.length;
  }
  return out;
}

const HANDLING = ['replace', 'silent', 'none', 'discard', 'append', 'prepend'];
const COLLECT = ['value', 'output'];
const FORMATS = ['raw', 'table', 'vector', 'list', 'scalar', 'verbatim', 'code', 'pp', 'html', 'latex', 'org', 'drawer', 'wrap', 'file'];
const groupOf = (w) => (HANDLING.includes(w) ? 'h' : COLLECT.includes(w) ? 'c' : 'f');
/** Merges two :results strings: a word of one group replaces the other's words of that group. */
const mergeResults = (a, b) => {
  const have = new Set(b.split(/\s+/).filter(Boolean).map(groupOf));
  return [...a.split(/\s+/).filter((w) => w && !have.has(groupOf(w))), ...b.split(/\s+/).filter(Boolean)].join(' ');
};

const DEFAULTS = { ':results': 'replace', ':exports': 'code', ':cache': 'no', ':noweb': 'no', ':hlines': 'no', ':tangle': 'no', ':session': 'none', ':lexical': 'no' };
const varName = (v) => /^\s*([^=\s]+)\s*=/.exec(v)?.[1] ?? v;
/** Applies pairs on top of params (a Map; :var entries are kept as a list keyed by name). */
function apply(params, pairs) {
  for (const [k, v] of pairs) {
    if (k === ':var') { const vars = params.get(':var') ?? new Map(); vars.set(varName(v), v); params.set(':var', vars); } else if (k === ':results') params.set(k, mergeResults(params.get(k) ?? '', v)); else params.set(k, v);
  }
  return params;
}

/** The header arguments set by #+PROPERTY: lines and by the :header-args: properties of the headings above `line`. */
function inherited(text, line, lang) {
  const lines = text.split('\n');
  const pairs = [];
  const take = (name, value) => {
    const n = name.toLowerCase();
    if (n === 'header-args' || n === `header-args:${lang}`) pairs.push(...splitArgs(value.replace(/^/, ' ').trimStart()));
  };
  for (const l of settingsText(text).split('\n')) { const m = /^#\+property:[ \t]+(\S+)[ \t]*(.*)$/i.exec(l); if (m) take(m[1], m[2]); }
  // the headings above the line, outermost first, each with its drawer
  const chain = [];
  let level = Infinity;
  for (let i = line; i >= 0; i--) {
    const m = /^(\*+)[ \t]/.exec(lines[i]);
    if (m && m[1].length < level) { chain.unshift(i); level = m[1].length; }
  }
  for (const h of chain) {
    let k = h + 1;
    while (k < lines.length && /^[ \t]*(SCHEDULED|DEADLINE|CLOSED):/.test(lines[k])) k++;
    if (!/^[ \t]*:PROPERTIES:[ \t]*$/i.test(lines[k] ?? '')) continue;
    for (k++; k < lines.length && !/^[ \t]*:END:[ \t]*$/i.test(lines[k]); k++) { const m = /^[ \t]*:([^\s:]+):[ \t]*(.*)$/.exec(lines[k]); if (m) take(m[1], m[2]); }
  }
  return pairs;
}

/** All header arguments of a block as a Map: defaults, file and heading settings, #+HEADER: lines, then the block's own line. */
export function headerArgs(text, b) {
  const params = new Map(Object.entries(DEFAULTS));
  apply(params, inherited(text, b.begin, languageOf(b.lang) ?? b.lang));
  for (const h of b.headers) apply(params, splitArgs(h));
  apply(params, splitArgs(b.args.replace(/^(?:[-+]\S+(?:[ \t]+\d+(?:\([^)]*\))?)?[ \t]*)*/, '')));
  return params;
}

const resultWords = (params) => (params.get(':results') ?? '').split(/\s+/).filter(Boolean);
const wordsOf = (params) => {
  const w = resultWords(params);
  return { output: w.includes('output'), handling: HANDLING.find((h) => w.includes(h)) ?? 'replace', format: w.filter((x) => FORMATS.includes(x)), all: w };
};

// ---- :var --------------------------------------------------------------------------------------------------------------------------------
const NUMBER = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i;
/** A table cell as a Lisp value: a number when it reads as one, otherwise the string. */
export const cellValue = (s) => (NUMBER.test(s.trim()) ? (/^[-+]?\d+\.?$/.test(s.trim()) ? norm(BigInt(s.trim().replace(/^\+|\.$/g, ''))) : new Flo(Number(s))) : s);
const HLINE = sym('hline');
const isHline = (x) => x && x.sym === 'hline';

const tableRowsAt = (lines, at) => {
  const rows = [];
  for (let i = at; i < lines.length && /^[ \t]*\|/.test(lines[i]); i++) {
    const s = lines[i].trim();
    if (/^\|-/.test(s)) rows.push(HLINE);
    else rows.push(s.replace(/^\||\|$/g, '').split('|').map((c) => cellValue(c.trim())));
  }
  return rows;
};
const listItemsAt = (lines, at) => {
  const items = [];
  for (let i = at; i < lines.length && lines[i].trim(); i++) { const m = /^[ \t]*(?:[-+*]|\d+[.)])[ \t]+(.*)$/.exec(lines[i]); if (m) items.push(m[1]); }
  return items;
};

/** The element after the #+NAME: line of `name`: a table (rows), a list (items) or an example block (its text); null when there is none. */
function namedElement(text, name) {
  const lines = text.split('\n');
  const at = lines.findIndex((l) => { const m = /^[ \t]*#\+name:[ \t]*(.*?)[ \t]*$/i.exec(l); return m && m[1] === name; });
  if (at < 0) return null;
  let k = at + 1;
  while (k < lines.length && KEYWORD.test(lines[k])) k++;
  if (/^[ \t]*\|/.test(lines[k] ?? '')) return { kind: 'table', value: tableRowsAt(lines, k) };
  if (/^[ \t]*(?:[-+*]|\d+[.)])[ \t]/.test(lines[k] ?? '')) return { kind: 'list', value: listItemsAt(lines, k) };
  if (/^[ \t]*#\+begin_(?:example|src)/i.test(lines[k] ?? '')) return null;
  return null;
}

/** Applies an index like "1,0" or "0:1,*" to table rows: the first part picks rows, the second columns. */
function indexInto(value, spec) {
  const comma = spec.indexOf(',');
  const first = (comma < 0 ? spec : spec.slice(0, comma)).trim();
  const rest = comma < 0 ? null : spec.slice(comma + 1).trim();
  const range = (s) => s === '*' || /^-?\d+:-?\d+$/.test(s);
  const pick = (v, s) => {
    const at = (x) => (x < 0 ? v.length + x : x);
    if (s === '*') return v;
    const m = /^(-?\d+):(-?\d+)$/.exec(s);
    return m ? v.slice(at(+m[1]), at(+m[2]) + 1) : v[at(+s)];
  };
  const row = pick(value, first);
  if (rest === null || isHline(row)) return row;
  if (range(first)) return row.some(isHline) ? null : row.map((r) => pick(r, rest));
  return pick(row, rest);
}

const argPairs = (s) => {
  const out = []; let depth = 0; let q = false; let cur = '';
  for (const c of s) {
    if (q) { cur += c; if (c === '"') q = false; continue; }
    if (c === '"') { q = true; cur += c; } else if (c === '(' || c === '[') { depth++; cur += c; } else if (c === ')' || c === ']') { depth--; cur += c; } else if (c === ',' && depth === 0) { out.push(cur); cur = ''; } else cur += c;
  }
  if (cur.trim()) out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
};

/** The value of a :var right-hand side. `run(name, argText)` executes a named block. */
async function resolveVar(text, expr, ctx, depth) {
  const e = expr.trim();
  if (e === '') return null;
  const named = /^[^\s[("'`?]+$/.test(e) ? namedElement(text, e) : null; // a named table or list wins over a literal of the same spelling
  if (named) return named.value;
  if (NUMBER.test(e)) return cellValue(e);
  if (e === 'nil') return null;
  if (e === 't') return true;
  if (/^["'(?[`]/.test(e)) {
    if (/^[(`]/.test(e)) await allowHeader(e, ctx);
    try { return await tryLisp(ctx.files, [ctx.lisp], () => ctx.lisp.evaluateIn(readForms(e, { floats: true }))); } catch (err) { fail(err instanceof BabelError ? err.message : errorMessage(err)); }
  }
  const m = /^([^\s[(]+)(?:\[([^\]]*)\])?(?:\((.*)\))?$/s.exec(e);
  if (!m) fail(`Reference ‘${e}’ not found in this buffer`);
  const [, name, index, call] = m;
  if (call !== undefined) {
    const b = blockNamed(text, name);
    if (!b) fail(`Reference ‘${name}’ not found in this buffer`);
    const r = await runBlock(text, b, ctx, { vars: argPairs(call).map((a) => ['var', a]), depth: depth + 1 });
    return index ? indexInto(r.value, index) : r.value;
  }
  const el = namedElement(text, name);
  if (el) { const v = el.value; return index ? indexInto(v, index) : v; }
  const b = blockNamed(text, name);
  if (b) { const r = await runBlock(text, b, ctx, { vars: [], depth: depth + 1 }); return index ? indexInto(r.value, index) : r.value; }
  return fail(`Reference ‘${name}’ not found in this buffer`);
}

/** The :var settings as [name, value] pairs with :colnames, :rownames and :hlines applied; what must be added back to the result comes too. */
async function variables(text, params, ctx, extra, depth) {
  const specs = [...(params.get(':var') ?? new Map()).values()];
  for (const [, v] of extra) specs.splice(0, specs.length, ...specs.filter((s) => varName(s) !== varName(v)), v);
  const vars = [];
  const back = { colnames: null, rownames: null };
  const cn = params.get(':colnames'); const rn = params.get(':rownames'); const hl = params.get(':hlines') ?? 'no';
  for (const s of specs) {
    const m = /^\s*([^=\s]+)\s*=(.*)$/s.exec(s);
    if (!m) fail(`Variable assignment ‘${s}’ is not valid`);
    let v = await resolveVar(text, m[2], ctx, depth);
    if (Array.isArray(v) && !v.vector && v.length && (v.every((r) => Array.isArray(r) || isHline(r)))) {
      let rows = v;
      if (cn === 'yes' || (cn === undefined && isHline(rows[1]))) { back.colnames = rows[0]; rows = rows.slice(isHline(rows[1]) ? 2 : 1); }
      if (rn === 'yes') { back.rownames = rows.filter((r) => !isHline(r)).map((r) => r[0]); rows = rows.map((r) => (isHline(r) ? r : r.slice(1))); }
      if (hl === 'no') rows = rows.filter((r) => !isHline(r));
      v = rows;
    }
    vars.push([m[1], v]);
  }
  return { vars, back };
}

// ---- noweb -------------------------------------------------------------------------------------------------------------------------------
async function noweb(text, body, params, ctx, mode, depth, seen = []) {
  const how = params.get(':noweb') ?? 'no';
  // Where the references are expanded: eval, tangle and export. strip-export and strip-tangle remove them where they are not expanded.
  const expands = { yes: ['eval', 'tangle', 'export'], tangle: ['tangle'], eval: ['eval'], 'no-export': ['eval', 'tangle'], 'strip-export': ['eval', 'tangle'], 'strip-tangle': ['eval', 'export'] }[how] ?? [];
  const strip = (how === 'strip-export' && mode === 'export') || (how === 'strip-tangle' && mode === 'tangle');
  if (!expands.includes(mode) && !strip) return body;
  const re = /<<([^\s<>()]+?)(?:\((.*?)\))?>>/g;
  let out = ''; let last = 0;
  for (let m; (m = re.exec(body));) {
    const [all, name, args] = m;
    const ls = body.lastIndexOf('\n', m.index - 1) + 1;
    const lead = /^[ \t]*/.exec(body.slice(ls))[0];
    const before = body.slice(ls + lead.length, Math.max(m.index, ls + lead.length));
    let rep;
    if (strip) rep = '';
    else if (args !== undefined) {
      const b = blockNamed(text, name);
      if (!b) fail(`Reference ‘${name}’ not found in this buffer`);
      rep = show((await runBlock(text, b, ctx, { vars: argPairs(args).map((a) => ['var', a]), depth: depth + 1 })).value, false);
    } else {
      if (seen.includes(name)) fail(`Recursive noweb reference ‘${name}’`);
      const parts = blocks(text).filter((b) => b.name === name || (headerArgs(text, b).get(':noweb-ref') === name));
      // each part is followed by its own :noweb-sep (a newline by default), except the last
      const sepOf = (b) => { const v = headerArgs(text, b).get(':noweb-sep'); return v === undefined ? '\n' : v.replace(/^"(.*)"$/, '$1').replace(/\\n/g, '\n'); };
      const texts = await Promise.all(parts.map(async (b) => (await noweb(text, b.body, headerArgs(text, b), ctx, mode, depth, [...seen, name])).replace(/\n$/, '')));
      rep = texts.map((t, k) => (k < parts.length - 1 ? t + sepOf(parts[k]) : t)).join('');
    }
    const pad = `${lead}${before.replace(/\S/g, ' ')}`;
    const pre = body.slice(last, m.index);
    out += (strip && mode === 'tangle' ? pre.replace(/[ \t]+$/, '') : pre) + rep.split('\n').map((l, i) => (i ? pad + l : l)).join('\n');
    last = m.index + all.length;
  }
  return out + body.slice(last);
}

// ---- running -----------------------------------------------------------------------------------------------------------------------------
const expandedBody = (body, vars) => (vars.length ? `(let (${vars.map(([n, v]) => `(${n} '${show(v, true)})`).join('\n      ')})\n${body.replace(/\n$/, '')}\n)` : body);

/** The text SHA-1 hashes for :cache: the sorted header arguments, the variables, and the expanded body. */
export function cacheInput(params, vars, body) {
  const w = wordsOf(params);
  const kept = w.all.filter((x) => !HANDLING.includes(x));
  const bag = new Map();
  for (const [k, v] of params) if (![':var', ':colname-names', ':rowname-names', ':results'].includes(k) && v !== undefined && v !== null) bag.set(k, show(v, true));
  if (kept.length) bag.set(':result-params', show(kept, true));
  bag.set(':result-type', w.output ? 'output' : 'value');
  bag.set(':results', show(kept.join(' '), true));
  const sorted = [...bag.keys()].sort().map((k) => bag.get(k));
  const vs = vars.map(([n, v]) => show(cons(sym(n), v), true));
  return `${[...sorted, ...vs].join(':')}-${expandedBody(body, vars)}`;
}

const calcRun = (body, vars) => {
  let src = body;
  for (const [n, v] of vars) src = src.replace(new RegExp(`\\b${n}\\b`, 'g'), `(${show(v, false)})`);
  const lines = src.split('\n').map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return '';
  try { return calcText(calcEvaluate(lines[lines.length - 1], { prec: CALC.prec }), { ...CALC, digits: 12 }); } catch (e) { return fail(`Calc: ${e.message}`); }
};

/**
 * Runs one block and gives its value and, when asked for, its output. `over` may carry {vars: [['var', 'n=4']], header: pairs, depth}.
 * The confirmation, the :eval rule and the hash for :cache happen in `executeBlock`; this is the evaluation alone.
 */
async function runBlock(text, b, ctx, over = {}) {
  const depth = over.depth ?? 0;
  if (depth > 20) fail('Babel references nest too deep');
  const lang = languageOf(b.lang);
  if (!lang) fail(`No org-babel-execute function for ${b.lang}!`);
  const params = headerArgs(text, b);
  if (over.header) apply(params, over.header);
  await check(b, params, ctx, over.exporting);
  ctx = { ...ctx, approved: true }; // the answer covers the Lisp in its header arguments; a block it calls is asked about by itself
  const { vars, back } = await variables(text, params, ctx, over.vars ?? [], depth);
  const body = await noweb(text, b.body, params, ctx, over.exporting ? 'export' : 'eval', depth);
  const w = wordsOf(params);
  let value;
  if (lang === 'calc') value = calcRun(body, vars);
  else {
    let forms;
    try { forms = readForms(body, { floats: true }); } catch (e) { fail(errorMessage(e)); }
    if (w.output) forms = [[sym('with-output-to-string'), ...forms]];
    try { value = await tryLisp(ctx.files, [ctx.lisp], () => ctx.lisp.evaluateIn(copyOf(forms), copyOf(new Map(vars)))); if (value === false) value = null; } catch (e) { fail(e instanceof BabelError ? e.message : errorMessage(e)); }
  }
  return { value, params, vars, back, body, lang };
}

/** Lisp in a header argument runs with its block's answer; where no block was asked about (its hash, its expanded code, tangling) it is asked about by itself. */
async function allowHeader(code, ctx) {
  if (ctx.approved || !ctx.confirm || !ctx.ask) return;
  if (!(await ctx.ask('Evaluate this emacs-lisp header argument on your system? ', { lang: 'emacs-lisp', name: null, code }))) { const e = new BabelError('Evaluation of this emacs-lisp header argument is aborted.'); e.skipped = true; throw e; }
}
/** The same `ctx` with each question asked once: a block of :cache yes is looked at for its hash before it runs. */
function askingOnce(ctx) {
  if (!ctx.ask) return ctx;
  const said = new Map();
  return { ...ctx, ask: async (prompt, info) => { const k = `${prompt}\n${info?.code ?? ''}`; if (!said.has(k)) said.set(k, await ctx.ask(prompt, info)); return said.get(k); } };
}
/** Whether the hash of a block needs code to run: Lisp or another block in a :var, or a call in a noweb reference. */
const runsForHash = (text, b, params) => [...(params.get(':var') ?? new Map()).values()].some((s) => {
  const e = s.slice(s.indexOf('=') + 1).trim();
  if (/^[(`]/.test(e)) return true;
  const name = /^([^\s[("'`?]+)/.exec(e)?.[1];
  return !!name && !namedElement(text, e) && !!blockNamed(text, name);
}) || ((params.get(':noweb') ?? 'no') !== 'no' && /<<[^\s<>()]+\(.*?\)>>/.test(b.body));

/** The :eval rule and the confirmation. Throws a BabelError carrying Emacs's message when the block must not run. */
async function check(b, params, ctx, exporting) {
  const ev = params.get(':eval');
  const label = `${languageOf(b.lang)}`;
  const named = b.name ? ` (${JSON.stringify(b.name)}) ` : ' ';
  if (ev === 'never' || ev === 'no' || (exporting && (ev === 'never-export' || ev === 'no-export'))) { const e = new BabelError(`Evaluation of this ${label} code block${named}is disabled.`); e.skipped = true; throw e; }
  const query = ev === 'query' || (exporting && ev === 'query-export');
  if (query || ctx.confirm !== false) {
    if (query || ctx.confirm) {
      const ok = await (ctx.ask ?? (async () => true))(`Evaluate this ${label} code block${named}on your system? `, { lang: label, name: b.name, query, code: b.body });
      if (!ok) { const e = new BabelError(`Evaluation of this ${label} code block${named}is aborted.`); e.skipped = true; throw e; }
    }
  }
}

// ---- results -----------------------------------------------------------------------------------------------------------------------------
const isList = (x) => Array.isArray(x) && !x.vector;
const cellText = (x) => (typeof x === 'string' ? x : show(x, false));
/** A value as the lines of an Org table; null when it is not a list. */
function tableLines(value) {
  if (!isList(value) || !value.length || value.some((r) => r instanceof Pair)) return null;
  const flat = !value.some((r) => isList(r) || isHline(r));
  const rows = flat ? [`| ${value.map(cellText).join(' | ')} |`] : value.map((r) => (isHline(r) ? '|-' : `| ${(isList(r) ? r : [r]).map(cellText).join(' | ')} |`));
  return alignLines(rows);
}
const prefixed = (s) => s.replace(/\n$/, '').split('\n').map((l) => `: ${l}`);

/** The lines a result is written as (before indentation), by the :results words. Empty for nothing. */
export function resultLines(value, params, b, { inline = false } = {}) {
  const w = wordsOf(params);
  const f = w.format;
  const out = w.output;
  const lang = languageOf(b.lang) ?? b.lang;
  const wrap = params.get(':wrap');
  const plain = (v) => (typeof v === 'string' ? v : show(v, false));
  const textOf = (v) => plain(v).replace(/\n$/, '').split('\n');
  const empty = value === null || value === '' || (isList(value) && !value.length);
  if (f.includes('file')) { const file = params.get(':file'); if (!file) fail('You need to specify a :file parameter'); return [`[[file:${file}]]`]; }
  if (empty && !f.length) return [];
  const block = (kind, ls) => [`#+begin_${kind}`, ...ls, `#+end_${kind.split(' ')[0]}`];
  let lines;
  if (f.includes('html')) lines = block('export html', textOf(value));
  else if (f.includes('latex')) lines = block('export latex', (!out && tableLines(value)) || textOf(value));
  else if (f.includes('org')) lines = block('src org', textOf(value));
  else if (f.includes('code')) lines = block(`src ${lang}`, [show(value, true).replace(/\n/g, '\\n')]);
  else if (f.includes('drawer')) lines = [':results:', ...textOf(value), ':end:'];
  else if (f.includes('raw')) lines = textOf(value);
  else if (f.includes('pp') || f.includes('scalar') || f.includes('verbatim')) {
    const t = show(value, true).replace(/\n$/, '').split('\n');
    lines = t.length >= 10 ? block('example', t) : prefixed(show(value, true));
  }
  else if (f.includes('list') && !out) lines = isList(value) ? value.map((x) => `- ${cellText(x)}`) : prefixed(`- ${plain(value)}`);
  else if (f.includes('list')) lines = prefixed(`- ${plain(value)}`);
  else if (!out && (f.includes('table') || f.includes('vector') || f.includes('wrap') || !f.length) && (isList(value) || f.includes('table') || f.includes('vector'))) {
    lines = tableLines(isList(value) ? value : [[value]]) ?? prefixed(show(value, false)); // a list of dotted pairs is not a table
    if (f.includes('wrap') && !isList(value)) lines = textOf(value);
  } else if (f.includes('wrap')) lines = textOf(value);
  else {
    const t = plain(value);
    lines = t.replace(/\n$/, '').split('\n').length >= 10 ? block('example', t.replace(/\n$/, '').split('\n')) : prefixed(t);
  }
  if (wrap !== undefined || f.includes('wrap')) {
    if (wrap && wrap !== 'results') { const kind = wrap.replace(/^"|"$/g, ''); return [`#+begin_${kind}`, ...lines, `#+end_${kind.split(' ')[0]}`]; }
    return [':results:', ...lines, ':end:'];
  }
  return lines;
}

/** Where the results of the block (or call) that ends at line `end` are: {at, to} lines of the #+RESULTS: element, or null. */
function resultsAfter(lines, end, name) {
  let k = end + 1;
  while (k < lines.length && !lines[k].trim()) k++;
  const keep = (i) => { const m = /^[ \t]*#\+results(?:\[([0-9a-f]{40})\])?:[ \t]*(.*?)[ \t]*$/i.exec(lines[i] ?? ''); return m && (name ?? '') === m[2] ? { hash: m[1] ?? null } : null; };
  let hit = keep(k);
  let at = k;
  if (!hit && name) { at = lines.findIndex((_, i) => keep(i)); hit = at >= 0 ? keep(at) : null; }
  if (!hit) return null;
  return { at, to: elementEnd(lines, at + 1), hash: hit.hash };
}
/** The line after the element that starts at `i` (the lines of the results). */
function elementEnd(lines, i) {
  const l = lines[i] ?? '';
  if (/^[ \t]*:results:[ \t]*$/i.test(l)) { let k = i + 1; while (k < lines.length && !/^[ \t]*:end:[ \t]*$/i.test(lines[k])) k++; return Math.min(k + 1, lines.length); }
  const blk = /^[ \t]*#\+begin_(\S+)/i.exec(l);
  if (blk) { let k = i + 1; while (k < lines.length && !new RegExp(`^[ \\t]*#\\+end_${blk[1]}[ \\t]*$`, 'i').test(lines[k])) k++; return Math.min(k + 1, lines.length); }
  let k = i;
  if (/^[ \t]*:( |$)/.test(l)) while (k < lines.length && /^[ \t]*:( |$)/.test(lines[k])) k++;
  else if (/^[ \t]*\|/.test(l)) while (k < lines.length && /^[ \t]*\|/.test(lines[k])) k++;
  else while (k < lines.length && lines[k].trim()) k++;
  return k;
}
const strip = (ls, indent) => ls.map((l) => l.replace(new RegExp(`^${indent}`), ''));

/** Writes `res` (lines) under the block or call that ends at line `end`, as the :results handling says. Returns the new text. */
function placeResults(text, end, indent, name, hash, params, res) {
  const lines = text.split('\n');
  const w = wordsOf(params);
  if (w.handling === 'silent' || w.handling === 'none' || w.handling === 'discard') return text;
  const head = `${indent}#+RESULTS${hash ? `[${hash}]` : ''}:${name ? ` ${name}` : ''}`;
  const ind = (ls) => ls.map((l) => (l ? `${indent}${l}` : l));
  const old = resultsAfter(lines, end, name);
  if (old) {
    let body = res;
    if (w.handling === 'append' || w.handling === 'prepend') {
      const before = strip(lines.slice(old.at + 1, old.to), indent);
      body = w.handling === 'append' ? [...before, ...res] : [...res, ...before];
    }
    return [...lines.slice(0, old.at), head, ...ind(body), ...lines.slice(old.to)].join('\n');
  }
  const next = lines[end + 1];
  const add = ['', head, ...ind(res)];
  if (next === undefined || next !== '') add.push('');
  return [...lines.slice(0, end + 1), ...add, ...lines.slice(end + 1)].join('\n');
}

/** Removes the results of the block at `line` (org-babel-remove-result); the text is returned unchanged without any. */
export function removeResult(text, line) {
  const b = blockAt(text, line);
  const lines = text.split('\n');
  const r = b ? resultsAfter(lines, b.end, b.name) : null;
  if (!r) return text;
  const from = lines[r.at - 1] === '' && (r.to >= lines.length || lines[r.to] === '') ? r.at - 1 : r.at;
  return [...lines.slice(0, from), ...lines.slice(r.to)].join('\n');
}

/** org-babel-remove-result-one-or-many with a prefix: the results of every block in the buffer. */
export function removeAllResults(text) {
  let t = text;
  for (const b of blocks(text).reverse()) t = removeResult(t, b.begin);
  return t;
}

/** org-babel-expand-src-block: the code the block would run: its :var variables bound around it (Emacs Lisp) and its noweb references expanded. */
export async function expandBlock(text, line, ctx) {
  const b = blockAt(text, line);
  if (!b) fail('No source block at point');
  const params = headerArgs(text, b);
  const { vars } = await variables(text, params, ctx, [], 0);
  const body = await noweb(text, b.body, params, ctx, 'eval', 0);
  const code = languageOf(b.lang) === 'emacs-lisp' ? expandedBody(body, vars) : body.replace(/\n$/, '');
  return { lang: b.lang, code };
}

/** The body of a block indented the way org-indent-block does: Emacs Lisp by its own rules, every language by two spaces more. */
const indentedBody = (lang, lines, pad) => {
  if (!lines.length) return [];
  const plain = unindent(lines);
  const text = languageOf(lang) === 'emacs-lisp' ? indentLisp(plain.join('\n')).split('\n') : plain;
  return text.map((l) => (l.trim() ? `${pad}${l}` : ''));
};

/**
 * org-babel-demarcate-block. With a region (offsets `from` < `to`) the lines it covers are wrapped in a new block; on a block's body line
 * the block is split in two at point; anywhere else (a begin or end line included) an empty block is made at the start of the line, or
 * after the block when point is on one of its marker lines. Returns the new text, where point goes, and the message to show.
 */
export function demarcate(text, at, { lang = '', region = null } = {}) {
  const lines = text.split('\n');
  const lineOf = (o) => text.slice(0, o).split('\n').length - 1;
  const startOf = (n) => lines.slice(0, n).reduce((a, l) => a + l.length + 1, 0);
  const head = (l) => `#+begin_src${l ? ` ${l.trim()}` : ' '}`;
  const wrap = (from, to) => { // lines [from, to)
    const before = lines.slice(0, from); const mid = lines.slice(from, to); const after = lines.slice(to);
    const out = [...before, head(lang), ...mid, '#+end_src', ...after].join('\n');
    return { text: out, point: startOf(from) + head(lang).length };
  };
  if (region) {
    const a = lineOf(Math.min(region.from, region.to)); let z = lineOf(Math.max(region.from, region.to));
    if (Math.max(region.from, region.to) > startOf(z) || z === a) z++;
    return wrap(a, Math.min(z, lines.length - (text.endsWith('\n') ? 1 : 0)));
  }
  const n = lineOf(at);
  const b = blocks(text).find((x) => n >= x.begin && n <= x.end);
  if (!b) return wrap(n, n);
  if (n === b.begin || n === b.end) return wrap(b.end + 1, b.end + 1);
  const col = at - startOf(n);
  const hdr = lines[b.begin].replace(/^[ \t]*/, '').trimEnd();
  const bodyLines = lines.slice(b.begin + 1, b.end);
  const k = n - b.begin - 1;
  const one = col === 0 ? bodyLines.slice(0, k) : [...bodyLines.slice(0, k), bodyLines[k].slice(0, col)];
  const two = col === 0 ? bodyLines.slice(k) : [bodyLines[k].slice(col), ...bodyLines.slice(k + 1)];
  const names = lines.slice(b.first, b.begin).map((l) => l.replace(/^[ \t]*#\+name:/i, '#+name:'));
  const upper = [...lines.slice(0, b.first), ...names, hdr, ...indentedBody(b.lang, one, '  '), '#+end_src', ''];
  const out = [...upper, hdr, ...indentedBody(b.lang, two, '  '), '#+end_src', ...lines.slice(b.end + 1)];
  return { text: out.join('\n'), point: upper.join('\n').length + 1, message: 'Block at point indented' };
}

/** Puts the header back that :colnames and :rownames took off the variables. */
function withBack(value, back, params) {
  if (!isList(value) || !value.every((r) => isList(r) || isHline(r))) return value;
  let rows = value;
  if (back.rownames) { let i = 0; rows = rows.map((r) => (isHline(r) ? r : [back.rownames[i++] ?? '', ...r])); }
  if (back.colnames && params.get(':colnames') === 'yes') rows = [back.colnames, HLINE, ...rows];
  return rows;
}

// ---- executing blocks, calls and inline blocks -------------------------------------------------------------------------------------------
/**
 * C-c C-c on the source block at `line`. `ctx`: { lisp, ask(prompt, info) -> Promise<boolean>, confirm (true: ask; false: never) }.
 * Returns { text, message?, value } — message is what Emacs shows in the echo area.
 */
export async function executeBlock(text, line, ctx, over = {}) {
  const b = blockAt(text, line);
  if (!b) fail('Not in a source block');
  return executeFound(text, b, ctx, over);
}

async function executeFound(text, b, ctx, over = {}) {
  const lines = text.split('\n');
  ctx.lisp.setBuffer(text, lines.slice(0, b.begin + 1).reduce((n, l) => n + l.length + 1, 0) + 1, ctx.buffer);
  try {
    const params = headerArgs(text, b);
    let hash = null;
    if (params.get(':cache') === 'yes') {
      ctx = askingOnce(ctx);
      if (runsForHash(text, b, params)) await check(b, params, ctx, over.exporting); // nothing runs before the question
      const probing = { ...ctx, approved: true };
      const probe = await variables(text, params, probing, [], 0).catch(() => null);
      if (probe) {
        const body = await noweb(text, b.body, params, probing, 'eval', 0).catch(() => null); // a failing reference is reported when the block runs
        if (body !== null) {
          hash = sha1(cacheInput(params, probe.vars, body));
          const old = resultsAfter(lines, b.end, b.name);
          if (old && old.hash === hash) return { text, value: undefined, cached: true };
        }
      }
    }
    const r = await runBlock(text, b, ctx, over);
    const value = withBack(r.value, r.back, r.params);
    const edited = ctx.lisp.bufferText(); // a block that inserts text (org-version with HERE, insert) changes the buffer before the results go in
    let here = b;
    if (edited !== text) {
      const was = text.split('\n'); const now = edited.split('\n');
      let d = 0; while (d < was.length && d < now.length && was[d] === now[d]) d++;
      const shift = d <= b.begin ? now.length - was.length : 0; // text put in above the block moves it down
      here = blocks(edited).find((x) => x.begin === b.begin + shift) ?? b;
    }
    const res = resultLines(value, r.params, here);
    const out = placeResults(edited, here.end, here.indent, here.name, hash, r.params, res);
    return { text: out, value, params: r.params };
  } catch (e) {
    if (e instanceof BabelError && e.skipped) return { text, message: e.message };
    throw e;
  }
}

/** A #+CALL: line, or the call described by the arguments of an inline call. */
export async function executeCall(text, line, ctx) {
  const c = callAt(text, line);
  if (!c) fail('Not on a #+CALL line');
  const b = blockNamed(text, c.name);
  if (!b) return { text, message: undefined };
  const lines = text.split('\n');
  try {
    const r = await runBlock(text, b, ctx, { vars: argPairs(c.args).map((a) => ['var', a]), header: splitArgs(c.inside) });
    const endParams = new Map(r.params); apply(endParams, splitArgs(c.end));
    const res = resultLines(withBack(r.value, r.back, endParams), endParams, b);
    return { text: placeResults(text, line, c.indent, null, null, endParams, res), value: r.value };
  } catch (e) {
    if (e instanceof BabelError && e.skipped) return { text, message: e.message };
    throw e;
  }
}

const inlineText = (value, params) => {
  if (isList(value) && value.length) fail('Inline error: list result cannot be used');
  const t = typeof value === 'string' ? value : value === null ? '' : show(value, false);
  const raw = wordsOf(params).format.includes('raw');
  return raw ? ` ${t}` : ` {{{results(=${t}=)}}}`;
};

/** C-c C-c on an inline src_ or call_ at the column. */
export async function executeInline(text, line, col, ctx) {
  const at = inlineAt(text, line, col);
  if (!at) fail('Not on an inline block');
  const lines = text.split('\n');
  const s = lines[line];
  let value; let params; let b;
  try {
    if (at.kind === 'src') {
      b = { lang: at.lang, name: null, args: at.header, headers: [], body: `${at.body}\n`, begin: line, end: line, indent: '' };
      const r = await runBlock(text, b, ctx, { header: splitArgs(at.header) });
      ({ value, params } = r);
    } else {
      b = blockNamed(text, at.name);
      if (!b) return { text, message: undefined };
      const r = await runBlock(text, b, ctx, { vars: argPairs(at.args).map((a) => ['var', a]), header: splitArgs(at.inside) });
      value = r.value; params = new Map(r.params); apply(params, splitArgs(at.end));
    }
  } catch (e) {
    if (e instanceof BabelError && e.skipped) return { text, message: e.message };
    throw e;
  }
  const w = wordsOf(params);
  if (w.handling === 'silent' || w.handling === 'none') return { text, value };
  const insert = inlineText(value, params);
  const tail = s.slice(at.to);
  const old = RESULT_MACRO.exec(tail);
  lines[line] = s.slice(0, at.to) + insert + tail.slice(old ? old[0].length : 0);
  return { text: lines.join('\n'), value };
}

/** Every executable thing in the lines [from, to): the starts of source blocks and #+CALL lines, in order, results blocks skipped. */
function targets(text, from = 0, to = Infinity) {
  const lines = text.split('\n');
  const out = [];
  for (const b of blocks(text)) {
    if (b.begin < from || b.begin >= to) continue;
    if (/^[ \t]*#\+results/i.test(lines[b.first - 1] ?? '')) continue;
    out.push({ kind: 'block', line: b.begin });
  }
  lines.forEach((l, i) => { if (i >= from && i < to && CALL.test(l)) out.push({ kind: 'call', line: i }); });
  return out.sort((x, y) => x.line - y.line);
}

/** org-babel-execute-buffer and -subtree: every block and call in the line range, one after another. Returns the new text and the messages. */
export async function executeRange(text, from, to, ctx) {
  const n = targets(text, from, to).length;
  const messages = [];
  let t = text;
  let shift = 0;
  for (let k = 0; k < n; k++) {
    const list = targets(t, from, to === Infinity ? Infinity : to + shift);
    const item = list[k];
    if (!item) break;
    const before = t.split('\n').length;
    const r = item.kind === 'block' ? await executeBlock(t, item.line, ctx) : await executeCall(t, item.line, ctx);
    if (r.message) messages.push(r.message);
    t = r.text; shift += t.split('\n').length - before;
  }
  return { text: t, messages };
}

// ---- tangle ------------------------------------------------------------------------------------------------------------------------------
const EXT = { 'emacs-lisp': 'el', elisp: 'el', calc: 'calc', sh: 'sh', shell: 'sh', bash: 'sh', python: 'py', ruby: 'rb', perl: 'pl', R: 'r', javascript: 'js', js: 'js' };
const COMMENT = { 'emacs-lisp': ';;', elisp: ';;', calc: '#', sh: '#', shell: '#', bash: '#', python: '#', ruby: '#', perl: '#', R: '#', javascript: '//', js: '//' };
const headingOf = (lines, at) => { for (let i = at; i >= 0; i--) { const m = /^\*+[ \t]+(.*?)(?:[ \t]+:[^\s]*:)?[ \t]*$/.exec(lines[i]); if (m) return { title: m[1].replace(/^(?:TODO|DONE|[A-Z]{3,})[ \t]+/, ''), line: i }; } return null; };

/**
 * The files a tangle writes: an array of [file name, text], names relative to the source file. `file` is the source file's name,
 * `mode` is 'tangle' for the noweb rule.
 */
export async function tangle(text, file, ctx) {
  const lines = text.split('\n');
  const base = file.replace(/\.[^./]*$/, '');
  const files = new Map();
  const counts = new Map();
  const all = blocks(text);
  for (const [k, b] of all.entries()) {
    const params = headerArgs(text, b);
    const h = headingOf(lines, b.begin);
    const key = h ? h.line : -1;
    const n = (counts.get(key) ?? 0) + 1; counts.set(key, n); // the number in a link comment counts every block of the heading, tangled or not
    const t = params.get(':tangle') ?? 'no';
    if (t === 'no') continue;
    const ext = EXT[b.lang] ?? b.lang;
    const target = t === 'yes' ? `${base}.${ext}` : t;
    let body = await noweb(text, b.body, params, ctx, 'tangle', 0);
    const c = params.get(':comments') ?? 'no';
    const mark = COMMENT[b.lang] ?? '#';
    if (['link', 'yes', 'both', 'noweb'].includes(c)) {
      const label = b.name ?? `${h ? h.title : 'No heading'}:${n}`;
      const search = b.name ?? (h ? `*${h.title}` : lines[b.begin].replace(/^\s*#/, '').trim());
      body = `${mark} [[file:${file}::${search}][${label}]]\n${body}${mark} ${label} ends here\n`;
    }
    if (['org', 'both'].includes(c)) {
      // the text since the heading, or since the end of the block before it, as comments
      const prev = all[k - 1];
      const from = prev && (!h || prev.end > h.line) ? prev.end : h ? h.line : null;
      const ctext = from === null ? [] : [...(from === prev?.end ? [''] : []), ...lines.slice(from === prev?.end ? from + 1 : from, b.first)].map((l) => l.replace(/^\*+[ \t]+/, ''));
      if (ctext.length) body = `${ctext.map((l) => (l ? `${mark} ${l}` : l)).join('\n')}\n\n${body}`;
    }
    if (params.get(':shebang')) body = `${params.get(':shebang').replace(/^"(.*)"$/, '$1')}\n${body}`;
    const padded = params.get(':padline') !== 'no';
    files.set(target, [...(files.get(target) ?? []), { body, padded }]);
  }
  return [...files].map(([n, parts]) => [n, parts.map((p, i) => (i && p.padded ? `\n${p.body}` : p.body)).join('')]);
}

/** Width of a line's leading whitespace, a tab going to the next multiple of 8. */
const leadWidth = (l) => { let w = 0; for (const c of l) { if (c === ' ') w++; else if (c === '\t') w = (w + 8) >> 3 << 3; else break; } return w; };
/** The block's body replaced by `code`, every non-empty line moved right by the block's indentation plus two columns and written with tabs where eight columns fit (indent-rigidly with indent-tabs-mode). */
function rigid(text, b, code) {
  const by = b.indent.length + 2;
  const body = code.replace(/\n$/, '').split('\n').map((l) => {
    if (!l.trim()) return '';
    const w = leadWidth(l) + by;
    return '\t'.repeat(w >> 3) + ' '.repeat(w & 7) + escapeCode(l.replace(/^[ \t]*/, ''));
  });
  const lines = text.split('\n');
  return [...lines.slice(0, b.begin + 1), ...body, ...lines.slice(b.end)].join('\n');
}

/**
 * org-babel-detangle: the code between the link comments of a tangled file goes back into the source blocks the comments point to.
 * Returns the edits as { file, text, count }, one per source file; `readSource(name)` gives the text of a source file (name as the comment writes it) or null.
 * Only comments that carry a link are read (:comments link, yes, both or noweb); each block body is rewritten, re-indented by the block's own indentation plus two.
 */
export async function detangle(tangled, tangledName, readSource) {
  const lines = tangled.split('\n');
  const found = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /^[ \t]*(\S+?)[ \t]+\[\[file:(.+?)::(.+?)\]\[(.+?)\]\]\s*$/.exec(lines[i]);
    if (!m) continue;
    const end = lines.findIndex((l, k) => k > i && l.trim() === `${m[1]} ${m[4]} ends here`);
    if (end < 0) continue;
    found.push({ file: m[2], search: m[3], label: m[4], code: lines.slice(i + 1, end).join('\n') });
    i = end;
  }
  const texts = new Map();
  let count = 0;
  for (const f of found) {
    if (!texts.has(f.file)) { const t = await readSource(f.file); if (t === null) fail(`Cannot read ${f.file}`); texts.set(f.file, t); }
    const text = texts.get(f.file);
    let b;
    if (f.search.startsWith('*')) {
      const n = Number(/:(\d+)$/.exec(f.label)?.[1] ?? 1);
      const src = text.split('\n');
      const title = f.search.slice(1);
      const at = src.findIndex((l) => { const m = /^\*+[ \t]+(.*?)(?:[ \t]+:[^\s]*:)?[ \t]*$/.exec(l); return m && m[1].replace(/^(?:TODO|DONE|[A-Z]{3,})[ \t]+/, '') === title; });
      if (at < 0) fail(`No match for fuzzy expression: ${f.search}`);
      const next = src.findIndex((l, k) => k > at && /^\*+[ \t]/.test(l));
      b = blocks(text).filter((x) => x.begin > at && (next < 0 || x.begin < next))[n - 1];
    } else b = blockNamed(text, f.search);
    if (!b && f.search.startsWith('*')) { count++; continue; } // a heading with fewer blocks than the comment says: Emacs skips it and still counts it (run 0.1.183)
    if (!b) fail(`Cannot find the source block for ${f.label}`);
    if (f.code === '') fail('Not in tangled code');
    texts.set(f.file, rigid(text, b, f.code));
    count++;
  }
  return { count, files: [...texts].map(([file, text]) => ({ file, text })) };
}

// ---- TAB ---------------------------------------------------------------------------------------------------------------------------------
/**
 * TAB on a body line of a source block (org-src-tab-acts-natively): the line indented as the language would (Emacs Lisp and Python by their rules, the others like the line above), under the block's
 * own indentation and two spaces, with spaces only. Null when the line is not in a block; `text` is unchanged when the line is left alone.
 */
export function tabLine(text, line, { again = false, extra = 2, preserve = false } = {}) {
  const b = blockAt(text, line);
  if (!b || line <= b.begin || line >= b.end) return null;
  const lines = text.split('\n');
  const body = lines.slice(b.begin + 1, b.end);
  const rel = line - b.begin - 1;
  const strip = Math.min(...body.filter((l) => l.trim()).map((l) => /^[ \t]*/.exec(l)[0].length), Infinity);
  const edit = body.map((l) => (l.trim() ? l.slice(strip) : ''));
  const old = /^[ \t]*/.exec(edit[rel])[0].length;
  // Emacs Lisp has its own rules; the other languages' modes line a body line up with the line above it
  let want;
  if (languageOf(b.lang) === 'emacs-lisp') want = indentOf(edit.join('\n'), rel);
  else if (/^python/i.test(b.lang) && !/[;{]\s*$/m.test(edit.slice(0, rel).join('\n'))) want = pythonIndent(edit.join('\n'), rel, again); // code that is not Python lines up with the line above
  else { let k = rel - 1; while (k >= 0 && !edit[k].trim()) k--; want = k < 0 ? 0 : /^[ \t]*/.exec(edit[k])[0].length; }
  if (want !== null) edit[rel] = ' '.repeat(want) + edit[rel].replace(/^[ \t]*/, '');
  // the whole block goes back the way C-c ' writes it: the block's indentation and two more on every line
  const pad = preserve ? ' '.repeat(strip === Infinity ? 0 : strip) : b.indent + ' '.repeat(extra); // org-src-preserve-indentation, org-edit-src-content-indentation
  const out = edit.map((l, i) => (l.trim() || i === rel ? pad + l : ''));
  const now = /^[ \t]*/.exec(out[rel])[0].length;
  return { text: [...lines.slice(0, b.begin + 1), ...out, ...lines.slice(b.end)].join('\n'), old: /^[ \t]*/.exec(body[rel])[0].length, indent: now };
}

// ---- C-c ' -------------------------------------------------------------------------------------------------------------------------------
/** What the edit buffer shows for the block at `line`: its language, the code without the block's indentation (with it when `preserve`), and the block's extent. */
export function editInfo(text, line, preserve = false) {
  const b = blockAt(text, line);
  if (!b) fail('Not in a source block');
  return { lang: b.lang, code: preserve ? text.split('\n').slice(b.begin + 1, b.end).map(unescapeCode).join('\n') + (b.end > b.begin + 1 ? '\n' : '') : b.body, begin: b.begin, end: b.end, indent: b.indent };
}

/** Writes edited code back into the block at `begin`: every non-empty line indented by the block's indentation and two more spaces, with a comma before a line that starts with a star or #+ (Org manual, "Literal examples"). */
export function writeBack(text, begin, code, extra = 2, preserve = false) {
  const b = blocks(text).find((x) => x.begin === begin);
  if (!b) fail('The source block is gone');
  const pad = preserve ? '' : `${b.indent}${' '.repeat(extra)}`;
  const body = code === '' ? [] : code.replace(/\n$/, '').split('\n').map((l) => (l.trim() ? pad + escapeCode(l) : ''));
  const lines = text.split('\n');
  return [...lines.slice(0, b.begin + 1), ...body, ...lines.slice(b.end)].join('\n');
}

// ---- export ------------------------------------------------------------------------------------------------------------------------------
/**
 * The text an export reads: blocks run and replaced or extended by their results as :exports says (code, results, both, none), #+CALL
 * lines replaced by their results, inline blocks written out. `skip(text, line)` says whether the export leaves that line out (:noexport: trees).
 */
export async function prepareExport(text, ctx, skip = () => false, origin = []) {
  let t = text;
  origin.length = 0; text.split('\n').forEach((_, i) => origin.push(i)); // origin[n]: the line of `text` the prepared line n came from, null for a line that was written in
  const exp = { ...ctx };
  for (let guard = 0; guard < 10000; guard++) {
    const lines = t.split('\n');
    // find the next thing not yet prepared
    const done = (i) => lines[i].includes('\u0000');
    const pending = blocks(t).find((b) => !skip(t, b.begin) && !done(b.begin) && !/^[ \t]*#\+results/i.test(lines[b.first - 1] ?? ''));
    if (!pending) break;
    const params = headerArgs(t, pending);
    const mode = params.get(':exports') ?? 'code';
    if (!languageOf(pending.lang) || mode === 'code' || mode === 'none') {
      // mark by rewriting after the loop would be heavier; handle none now, code stays and is skipped via a set
      if (mode === 'none') { origin.splice(pending.first, pending.end + 1 - pending.first); t = [...lines.slice(0, pending.first), ...lines.slice(pending.end + 1)].join('\n'); continue; }
      lines[pending.begin] = `${lines[pending.begin]}\u0000`;
      t = lines.join('\n');
      continue;
    }
    let ran;
    try {
      const o = await runBlock(t, pending, exp, { exporting: true });
      ran = resultLines(withBack(o.value, o.back, o.params), o.params, pending);
    } catch (e) {
      if (!(e instanceof BabelError && e.skipped)) throw e;
      ran = null;
    }
    const ind = pending.indent;
    const keepCode = mode === 'both';
    const block = lines.slice(pending.first, pending.end + 1);
    block[pending.begin - pending.first] = `${block[pending.begin - pending.first]}\u0000`;
    const res = ran && ran.length ? ['', ...ran.map((l) => (l ? ind + l : l))] : [];
    const parts = mode === 'results' ? res.slice(1) : keepCode ? [...block, ...res] : block;
    const from = origin.slice(pending.first, pending.end + 1);
    const kept = mode === 'results' ? [] : from;
    origin.splice(pending.first, pending.end + 1 - pending.first, ...kept, ...parts.slice(kept.length).map(() => null));
    t = [...lines.slice(0, pending.first), ...parts, ...lines.slice(pending.end + 1)].join('\n');
  }
  t = t.replace(/\u0000/g, '');
  // #+CALL lines and inline blocks
  let lines = t.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (skip(t, i)) continue;
    if (CALL.test(lines[i])) {
      const c = callAt(t, i);
      const b = blockNamed(t, c.name);
      if (!b) { lines.splice(i, 1); origin.splice(i, 1); i--; t = lines.join('\n'); continue; }
      try {
        const r = await runBlock(t, b, exp, { vars: argPairs(c.args).map((a) => ['var', a]), header: splitArgs(c.inside), exporting: true });
        const ep = new Map(r.params); apply(ep, splitArgs(c.end));
        const res = resultLines(withBack(r.value, r.back, ep), ep, b);
        lines.splice(i, 1, ...res.map((l) => (l ? c.indent + l : l)));
        origin.splice(i, 1, ...res.map((_, k) => (k ? null : origin[i])));
        i += res.length - 1;
      } catch (e) { if (!(e instanceof BabelError && e.skipped)) throw e; lines.splice(i, 1); origin.splice(i, 1); i--; }
      t = lines.join('\n');
      continue;
    }
    let s = lines[i];
    for (let guard = 0; guard < 100; guard++) {
      const m = [...s.matchAll(INLINE_SRC)].find((x) => !/\{\{\{results/.test(s.slice(x.index + x[0].length, x.index + x[0].length + 14)) && languageOf(x[1]) && !/:exports\s+(code|none)\b/.test(x[2] ?? '') && /:exports\s+(both|results)\b/.test(x[2] ?? ''));
      if (!m) break;
      const hdr = splitArgs(m[2] ?? '');
      const mode = hdr.find(([k]) => k === ':exports')?.[1];
      const b = { lang: m[1], name: null, args: m[2] ?? '', headers: [], body: `${m[3]}\n`, begin: i, end: i, indent: '' };
      let v; let ps;
      try { const r = await runBlock(t, b, exp, { header: hdr, exporting: true }); v = r.value; ps = r.params; } catch (e) { if (!(e instanceof BabelError && e.skipped)) throw e; break; }
      const code = `src_${m[1]}{${m[3]}}`;
      const rs = ` {{{results(=${typeof v === 'string' ? v : show(v, false)}=)}}}`;
      s = s.slice(0, m.index) + (mode === 'results' ? rs.trim() : code + rs) + s.slice(m.index + m[0].length);
      void ps;
    }
    if (s !== lines[i]) { lines[i] = s; t = lines.join('\n'); }
  }
  return lines.join('\n');
}

/** The header arguments the Org manual lists. */
export const HEADER_ARGS = [':cache', ':cmdline', ':colnames', ':comments', ':dir', ':epilogue', ':eval', ':exports', ':file', ':file-desc', ':file-ext', ':file-mode', ':hlines', ':lexical', ':mkdirp', ':no-expand', ':noweb', ':noweb-ref', ':noweb-sep', ':output-dir', ':padline', ':post', ':prologue', ':results', ':rownames', ':sep', ':session', ':shebang', ':tangle', ':tangle-mode', ':var', ':wrap'];

/** How many letters have to change, come or go to turn one word into the other. */
function distance(a, b) {
  let row = [...b, ''].map((_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    row = next;
  }
  return row.at(-1);
}

/** org-babel-check-src-block: the header arguments of the block at `line` that look like a misspelling: [[written, meant] ...]. */
export function suspectArgs(text, line) {
  const b = blockAt(text, line);
  if (!b) fail('No source block at point');
  const written = [...b.headers, b.args].flatMap((s) => splitArgs(s)).map(([k]) => k);
  return written.filter((k) => !HEADER_ARGS.includes(k)).map((k) => [k, HEADER_ARGS.find((x) => distance(k, x) <= (k.length > 6 ? 2 : 1))]).filter(([, x]) => x);
}

/** org-babel-sha1-hash: the hash a block's :cache would have. */
export async function blockHash(text, line, ctx) {
  const b = blockAt(text, line);
  if (!b) fail('No source block at point');
  const params = headerArgs(text, b);
  const probe = await variables(text, params, ctx, [], 0);
  return sha1(cacheInput(params, probe.vars, await noweb(text, b.body, params, ctx, 'eval', 0)));
}

/** The result under the block at `line` as its lines, or null when it has none. */
export function resultOf(text, line) {
  const b = blockAt(text, line);
  if (!b) fail('No source block at point');
  const lines = text.split('\n');
  const r = resultsAfter(lines, b.end, b.name);
  return r ? strip(lines.slice(r.at + 1, r.to), b.indent).filter((l) => !/^[ \t]*:(?:results|end):[ \t]*$/i.test(l)).map((l) => l.replace(/^[ \t]*: ?/, '')) : null;
}

/** org-babel-insert-header-arg: the text with ` :arg value` at the end of the block's first line. */
export function withHeaderArg(text, line, arg, value) {
  const b = blockAt(text, line);
  if (!b) fail('No source block at point');
  return text.split('\n').map((l, i) => (i === b.begin ? `${l.trimEnd()} ${arg}${value ? ` ${value}` : ''}` : l)).join('\n');
}

/** The lines of the results that have a name: [[name, line] ...]. */
export const namedResults = (text) => text.split('\n').map((l, i) => [/^[ \t]*#\+results(?:\[[0-9a-f]+\])?:[ \t]*(\S.*?)[ \t]*$/i.exec(l)?.[1], i]).filter(([n]) => n);
