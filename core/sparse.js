// Which lines a sparse tree keeps: the lines that match a regexp, or the headings with an unfinished TODO keyword.
// Written from the Emacs manual's description of sparse trees and observed Emacs results; no Emacs source was read.

import { isOn } from './editsettings.js';
import { emacsRegexp } from './regexp.js';
import { sparseFolds, CONTEXT_DETAILS } from './outline.js';
import { propertiesOf } from './properties.js';
import { inheritsProperty, propertyValue } from './property-get.js';
import { tagsOf as inheritedTagsOf } from './inherit.js';
import { tagGroupState, parseTagGroups, expandTag } from './taggroups.js';

const COMPARE = { '=': (a, b) => a === b, '<>': (a, b) => a !== b, '<': (a, b) => a < b, '>': (a, b) => a > b, '<=': (a, b) => a <= b, '>=': (a, b) => a >= b };

/** A {regexp} of a match expression; Emacs reports a bad one as an invalid-regexp error (run 0.1.186). */
const matchRegexp = (src) => { try { return emacsRegexp(src); } catch (e) { throw new Error(`Invalid regexp: "${e.message}"`); } };

/**
 * A match expression as Emacs's tag search reads it: tags joined with | (or), and + or & (and), - (not); LEVEL=2 and Property="value"
 * comparisons (a tag that names a group in #+TAGS also matches the tags in it, unless tag groups are off; `groups` gives the groups to use instead of the text's own); and after a /, TODO keywords separated by | (a leading ! negates). Tags are inherited from the headings above.
 * @returns {(h: any, text: string, category?: string) => boolean}
 */
export function matcher(expr, a, { groups = null } = {}) {
  if (expr.trim() === '') throw new Error(`Invalid match tag: "${expr}"`);
  const [tagPart, todoWords] = expr.split('/');
  const todoPart = todoWords?.split(/\s/)[0]; // the keywords end at a space, as the tags do (run 0.1.188)
  // A term is a tag, a {regexp} over the tags, or a property comparison; names may be in double quotes before a comparison.
  // Terms are read one after another; reading stops at the first thing that is not a term, as Emacs does ("a b" is just "a").
  const TERM = /(&[-+]?|[-+]?)(?:\{([^}]*)\}|"?([^-+&=<>\s"{|,]+)"?)(?:(<>|<=|>=|=|<|>)(?:"([^"]*)"|(\{[^}]*\})|([^-+&|,]*)))?/y;
  const terms = (alt) => {
    const out = [];
    TERM.lastIndex = 0;
    for (let m = TERM.exec(alt); m; m = TERM.exec(alt)) {
      if (m[3] !== undefined && m[4] === undefined && /^[-+&]*"/.test(m[0])) break; // a quoted name alone is not a term (run 0.1.188)
      out.push({ not: m[1].endsWith('-'), re: m[2] !== undefined ? matchRegexp(m[2]) : null, name: m[3], op: m[4], value: m[5] ?? m[6] ?? m[7], quoted: m[5] !== undefined });
      if (TERM.lastIndex >= alt.length) break;
    }
    return out;
  };
  const ors = tagPart.split('|').map(terms);
  // After the /: a leading ! keeps only unfinished TODO entries; the keywords follow, separated by |, each with an optional - to exclude it.
  const todoOnly = (todoPart ?? '').startsWith('!');
  // Alternatives separated by |; in each, keywords joined by + or - (a - excludes the keyword): TODO|NEXT, -TODO-NEXT.
  const alts = (todoPart ?? '').replace(/^!/, '').split('|').map((x) => [...x.matchAll(/([-+]?)([^-+\s]+)/g)].map((m) => ({ not: m[1] === '-', word: m[2] }))).filter((x) => x.length);
  const tagsOf = (h) => new Set(inheritedTagsOf(h));
  const special = { LEVEL: (h) => h.level, TODO: (h) => h.todo ?? '', PRIORITY: (h) => h.priority ?? 'B', ITEM: (h) => h.title, TAGS: (h) => (h.tags?.length ? `:${h.tags.join(':')}:` : ''), ALLTAGS: (h) => { const all = inheritedTagsOf(h); return all.length ? `:${all.join(':')}:` : ''; } };
  // TIMESTAMP and TIMESTAMP_IA: the first active (or inactive) timestamp of the entry that has no SCHEDULED, DEADLINE or CLOSED before it.
  const STAMPS = { TIMESTAMP: '<', TIMESTAMP_IA: '[' };
  const PLANNING = ['SCHEDULED', 'DEADLINE', 'CLOSED'];
  // A heading's own properties by upper-case name; a P+ line adds to P with a space between.
  const cache = new Map();
  const propsOf = (h) => { const c = cache.get(h); if (c) return c; const o = {}; for (const [k, v] of propertiesOf(curText, h.line)) { const K = k.toUpperCase(); if (K.endsWith('+')) { const b = K.slice(0, -1); o[b] = o[b] === undefined ? v : `${o[b]} ${v}`; } else o[K] = v; } cache.set(h, o); return o; };
  let curText = '';
  const test = (h, text, term, category) => {
    curText = text;
    let ok;
    if (term.op) {
      const name = term.name.toUpperCase();
      let have;
      if (special[name]) have = special[name](h);
      else if (STAMPS[name]) {
        const lines = text.split('\n').slice(h.line + 1, h.bodyEnd ?? h.end).map((l) => l.replace(/(?:SCHEDULED|DEADLINE|CLOSED):\s*[<[][^>\]]*[>\]]/g, ''));
        const close = STAMPS[name] === '<' ? '>' : ']';
        have = lines.map((l) => new RegExp(`\\${STAMPS[name]}(\\d{4}-\\d\\d-\\d\\d[^${close}]*)\\${close}`).exec(l)?.[1]).find((x) => x !== undefined);
        if (have === undefined) return !!term.not;
        const iso = (x) => /\d{4}-\d\d-\d\d(?: [^\s\d]+)?(?: \d\d?:\d\d)?/.exec(x)?.[0].replace(/ [^\s\d]+(?= |$)/, '') ?? x;
        ok = COMPARE[term.op](iso(have), iso(term.value));
        return term.not ? !ok : ok;
      }
      else if (PLANNING.includes(name)) {
        have = new RegExp(`${name}:\\s*[<[]([^>\\]]*)[>\\]]`).exec(text.split('\n')[h.line + 1] ?? '')?.[1];
        if (have === undefined) return term.not ? true : false; // an entry without that date never matches
        const iso = (x) => /\d{4}-\d\d-\d\d(?: [^\s\d]+)?(?: \d\d?:\d\d)?/.exec(x)?.[0].replace(/ [^\s\d]+(?= |$)/, '') ?? x;
        ok = COMPARE[term.op](iso(have), iso(term.value));
        return term.not ? !ok : ok;
      } else if (name === 'CATEGORY') { if (category !== undefined) have = category; else { for (let x = h; x && have === undefined; x = x.parent) have = propsOf(x).CATEGORY; have ??= ''; } }
      else have = (inheritsProperty(term.name) ? propertyValue(text, h, term.name, true) : propsOf(h)[name]) ?? '';
      const braced = /^\{.*\}$/.test(term.value ?? '') && (term.op === '=' || term.op === '<>'); // PROP={regexp}
      if (braced) { const re = matchRegexp(term.value.slice(1, -1)); ok = re.test(String(have)); return term.not !== ((term.op === '<>') !== ok); }
      const numeric = name === 'LEVEL' || (!term.quoted && /^[-+]?\d*\.?\d+$/.test(term.value));
      const n = (x) => { const v = parseFloat(x); return Number.isNaN(v) ? 0 : v; };
      ok = COMPARE[term.op](numeric ? n(have) : String(have), numeric ? n(term.value) : term.value);
    } else if (term.re) ok = [...tagsOf(h)].some((g) => { term.re.lastIndex = 0; return term.re.test(g); });
    else if (!tagGroupState.on) ok = tagsOf(h).has(term.name);
    else { const set = expandTag(groups ?? parseTagGroups(text), term.name); ok = [...tagsOf(h)].some((g) => set.has(g)); } // a group's name stands for the tags in it
    return term.not ? !ok : ok;
  };
  return (h, text, category) => {
    const tagOk = ors.every((o) => o.length === 0) || ors.some((o) => o.length > 0 && o.every((t) => test(h, text, t, category)));
    if (!tagOk) return false;
    if (todoOnly && !(h.todo && !a.todo.done.includes(h.todo))) return false;
    if (alts.length === 0) return true;
    return alts.some((alt) => alt.every((w) => (w.not ? h.todo !== w.word : h.todo === w.word)));
  };
}

const isIn = (within, n) => !within || (n >= within.from && n < within.to);
/**
 * The folds of a sparse tree. A narrowed buffer (`within`: the lines from `from` up to `to`) changes only its own part, and the folds of the rest (`folds`) stay. An archived
 * subtree stays closed even when the match is in it, and the property drawer at the top of the file closes (conformance 0.1.253).
 */
function treeFolds(text, a, shown, { detail, base = null, within = null, folds = {}, matched = shown }) {
  const heads = !within ? a.heads : a.heads.filter((h) => isIn(within, h.line)).map((h) => (h.line === within.from ? { ...h, parent: null } : h));
  if (within) for (const h of heads) if (h.parent?.line === within.from) h.parent = heads[0];
  const archived = isOn('org-sparse-tree-open-archived-trees') ? [] : heads.filter((h) => h.tags?.includes('ARCHIVE') && h.end > h.line + 1);
  const closed = (n) => archived.find((h) => h.line < n && n < h.end);
  const out = sparseFolds(heads, [...new Set(shown.map((n) => closed(n)?.line ?? n))].sort((x, y) => x - y), { detail, base });
  for (const h of archived) { for (const k of Object.keys(out)) if (Number(k) > h.line && Number(k) < h.end) delete out[k]; if (out[h.line] === undefined || h.parent === null) out[h.line] = 'all'; }
  if (within) return { ...Object.fromEntries(Object.entries(folds).filter(([k]) => !isIn(within, Number(k)))), ...out };
  const rows = text.split('\n');
  for (const d of a.drawers) if (d.line < (a.heads[0]?.line ?? Infinity) && /^[ \t]*:PROPERTIES:/i.test(rows[d.line]) && !matched.some((n) => n > d.line && n < d.end)) out[d.line] = 'all';
  return out;
}

/**
 * @param {string} text
 * @param {{ heads: any[], todo: { open: string[], done: string[] } }} a the analysis of the text
 * @param {{ kind: 'regexp' | 'match' | 'todo' | 'todo-keyword', arg?: string }} how
 * @returns {{ lines: number[], ranges: { line: number, from: number, to: number }[], folds: object }}
 */
export function sparseTree(text, a, { kind, arg = '', caseFold = true, detail = 'ancestors', base = null, within = null, folds = {} }) {
  // org-occur-case-fold-search: true ignores case, false does not, 'smart ignores it when the regexp has no capital
  const fold = caseFold === 'smart' ? !/(?:^|[^\\])[A-Z]|\[:upper:\]/.test(arg) : caseFold !== false;
  let lines;
  if (kind === 'regexp' && arg === '') throw new Error('Regexp cannot be empty');
  if (kind === 'regexp') {
    const re = emacsRegexp(arg, fold);
    const starts = [0]; for (let i = 0; i < text.length; i++) if (text[i] === '\n') starts.push(i + 1);
    const lineOf = (o) => { let n = 0; while (n + 1 < starts.length && starts[n + 1] <= o) n++; return n; };
    const keep = new Set();
    for (const m of text.matchAll(re)) { if (m[0] === '') continue; for (let n = lineOf(m.index); n <= lineOf(m.index + m[0].length - 1); n++) keep.add(n); }
    lines = [...keep].sort((x, y) => x - y);
  } else if (kind === 'match') {
    const ok = matcher(arg, a);
    lines = a.heads.filter((h) => ok(h, text)).map((h) => h.line);
  } else if (kind === 'todo') {
    lines = a.heads.filter((h) => h.todo && !a.todo.done.includes(h.todo)).map((h) => h.line);
  } else {
    const wanted = arg.split('|').map((x) => x.trim()).filter(Boolean);
    // a word that is not a TODO keyword of the file is found too, where the keyword goes (conformance 0.1.251 sp-13)
    const rows0 = text.split('\n');
    lines = a.heads.filter((h) => wanted.includes(h.todo ?? /^\*+ +(\S+)/.exec(rows0[h.line])?.[1])).map((h) => h.line);
  }
  lines = lines.filter((n) => isIn(within, n));
  // What Emacs highlights: the text a regexp matched, or the TODO keyword of each entry; a tag or property match highlights nothing.
  const ranges = [];
  const rows = text.split('\n');
  if (kind === 'regexp') {
    const re = emacsRegexp(arg, fold);
    const starts = [0]; for (let i = 0; i < text.length; i++) if (text[i] === '\n') starts.push(i + 1);
    const lineOf = (o) => { let n = 0; while (n + 1 < starts.length && starts[n + 1] <= o) n++; return n; };
    for (const m of text.matchAll(re)) {
      if (m[0] === '') continue;
      const end = m.index + m[0].length;
      for (let line = lineOf(m.index); line <= lineOf(end - 1); line++) if (isIn(within, line)) ranges.push({ line, from: Math.max(m.index, starts[line]) - starts[line], to: Math.min(end, starts[line] + rows[line].length) - starts[line] });
    }
  } else if (kind === 'todo' || kind === 'todo-keyword') {
    for (const line of lines) { const m = /^\*+ +/.exec(rows[line]); const k = a.heads.find((h) => h.line === line).todo ?? /^\*+ +(\S+)/.exec(rows[line])[1]; ranges.push({ line, from: m[0].length, to: m[0].length + k.length }); }
  }
  // a regexp reveals the whole text of the entry it matched in, as Emacs does (v0.1.224); the other kinds show the heading
  let shown = lines;
  if (kind === 'regexp') {
    const set = new Set(lines);
    for (const n of lines) {
      let h = null;
      for (const x of a.heads) if (x.line <= n) h = x;
      if (!h) continue;
      const next = a.heads.find((x) => x.line > h.line);
      if (n > h.line) for (let i = h.line; i < (next ? next.line : rows.length); i++) set.add(i);
    }
    shown = [...set].sort((x, y) => x - y);
  }
  return { lines, ranges, folds: treeFolds(text, a, shown, { detail, base, within, folds, matched: lines }) };
}

/**
 * A sparse tree by date: the SCHEDULED and DEADLINE stamps of every entry compared with ISO dates. Before is strictly earlier,
 * after includes the date itself, between includes the start and leaves out the end (as recorded from Emacs).
 * `type` is the date type C-c / c cycles through: null (scheduled and deadline), 'all' (every active or inactive timestamp in the entry's
 * text, heading included, but not the SCHEDULED, DEADLINE and CLOSED stamps), 'scheduled' or 'deadline'.
 * @returns {{ lines: number[], count: number, folds: object }}
 */
export function dateSparse(text, a, { mode, from, to = null, type = null, detail = 'ancestors', within = null, folds = {} }) {
  const rows = text.split('\n');
  const keep = [];
  let count = 0;
  const inRange = (d) => (mode === 'before' ? d < from : mode === 'after' ? d >= from : d >= from && d < to);
  const planning = type === 'scheduled' ? /SCHEDULED:\s*<(\d{4}-\d\d-\d\d)/g : type === 'deadline' ? /DEADLINE:\s*<(\d{4}-\d\d-\d\d)/g : /(?:DEADLINE|SCHEDULED):\s*<(\d{4}-\d\d-\d\d)/g;
  for (const [k, h] of a.heads.entries()) {
    if (!isIn(within, h.line)) continue;
    let hit = 0;
    let at = h.line + 1;
    if (type === 'all') {
      const end = a.heads[k + 1]?.line ?? rows.length;
      for (let n = h.line; n < end; n++) {
        const row = (rows[n] ?? '').replace(/(?:CLOSED|DEADLINE|SCHEDULED):\s*[<[][^>\]]*[>\]]/g, '');
        for (const m of row.matchAll(/[<[](\d{4}-\d\d-\d\d)/g)) if (inRange(m[1])) { hit++; at = n; }
      }
    } else {
      const row = rows[h.line + 1] ?? '';
      if (!/^\s*(?:CLOSED|DEADLINE|SCHEDULED):/.test(row)) continue;
      for (const m of row.matchAll(planning)) if (inRange(m[1])) hit++;
    }
    if (hit) { count += hit; keep.push(at); }
  }
  return { lines: keep, count, folds: treeFolds(text, a, withBodies(a, keep), { detail, within, folds }) };
}

/** Emacs reveals the whole text of an entry a date matched, not only the line that matched (v0.1.89 sp3-*). */
function withBodies(a, lines) {
  const out = new Set(lines);
  for (const line of lines) {
    const h = a.heads.findLast((x) => x.line <= line && line < x.end); // the entry itself, not a heading above it
    const next = a.heads.find((x) => x.line > h.line);
    for (let n = h.line + 1; n < (next ? next.line : Infinity) && n < h.end; n++) out.add(n);
  }
  return [...out];
}

/**
 * A sparse tree of the unfinished entries whose DEADLINE is past due or within `days` of `today` (ISO dates): C-c / d. An entry's own
 * warning period is not used; the count is of deadline stamps.
 * @returns {{ lines: number[], count: number, folds: object }}
 */
export function deadlineSparse(text, a, { days = 14, today, detail = 'ancestors', within = null, folds = {} }) {
  const rows = text.split('\n');
  const [y, m, d] = today.split('-').map(Number);
  const limit = new Date(Date.UTC(y, m - 1, d + days + 2)).toISOString().slice(0, 10); // Emacs counts a deadline up to `days` + 2 away as within `days`, at any hour (v0.1.89 dd-*, v0.1.90 dw-*)
  const keep = [];
  let count = 0;
  for (const h of a.heads) {
    if (!isIn(within, h.line)) continue;
    if (h.todo && a.todo.done.includes(h.todo)) continue;
    const row = rows[h.line + 1] ?? '';
    const hit = [...row.matchAll(/DEADLINE:\s*<(\d{4}-\d\d-\d\d)/g)].filter((x) => x[1] <= limit).length;
    if (hit) { count += hit; keep.push(h.line + 1); }
  }
  return { lines: keep, count, folds: treeFolds(text, a, withBodies(a, keep), { detail, within, folds }) };
}

/**
 * The detail org-show-context-detail gives a kind of command ('occur-tree', 'tags-tree'), from the value as the init file wrote it: one detail for
 * all, or a list of (KIND . DETAIL) pairs with (default . DETAIL).
 */
export function contextDetail(value, kind) {
  const at = (k) => new RegExp(`\\(\\s*${k}\\s+\\.\\s+([a-z-]+)\\s*\\)`).exec(value ?? '')?.[1];
  const found = /^[a-z-]+$/.test(value ?? '') ? value : at(kind) ?? at('default');
  return CONTEXT_DETAILS.includes(found) ? found : 'ancestors';
}
