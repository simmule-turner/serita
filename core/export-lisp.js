// Lisp in exports: the functions a setting can hold in place of a value (org-html-format-headline-function and the like), the export filters
// (org-export-filter-*-functions), the hooks before an export, a link type's :export function and macros that are functions.
// Written from the Org manual's description of these and from results recorded from Emacs 30.1 (conformance 0.1.247); no Emacs or Org source was read.

import { makeLisp } from './elisp.js';
import { readForms, isSym } from './lisp-read.js';
import { errorMessage, show } from './lisp-lib.js';
import { EXPORT_VARS, ExportError, OPTION_VARS, optionWord, readExportVar } from './export-vars.js';
import { EXPORT_ROWS } from './export-rows.js';

/** What a filter can be set for: org-export-filter-KIND-functions. */
export const FILTER_KINDS = Object.freeze(['body', 'bold', 'center-block', 'clock', 'code', 'drawer', 'entity', 'example-block', 'export-block', 'export-snippet', 'final-output', 'fixed-width', 'footnote-reference', 'headline',
  'horizontal-rule', 'inline-src-block', 'inlinetask', 'italic', 'item', 'keyword', 'latex-environment', 'latex-fragment', 'line-break', 'link', 'node-property', 'paragraph', 'plain-list', 'plain-text', 'planning', 'property-drawer',
  'quote-block', 'radio-target', 'section', 'special-block', 'src-block', 'statistics-cookie', 'strike-through', 'subscript', 'superscript', 'table', 'table-cell', 'table-row', 'target', 'timestamp', 'underline', 'verbatim', 'verse-block']);
/** The filters Emacs has too but never calls. */
const IDLE_KINDS = ['diary-sexp', 'dynamic-block', 'footnote-definition', 'babel-call', 'inline-babel-call'];
/** The filter that changes Emacs's own document tree, which Serita does not have, and the one that changes the options (optionChanges). */
const OTHER_KINDS = ['parse-tree', 'options'];
const filterVar = (kind) => `org-export-filter-${kind}-functions`;
const PROCESSING = ['org-export-before-processing-functions', 'org-export-before-processing-hook'];
const PARSING = ['org-export-before-parsing-functions', 'org-export-before-parsing-hook'];
/** The variables that are lists of functions: the init file or a #+BIND: line sets them, and an export reads them. */
export const EXPORT_HOOKS = new Set([...PROCESSING, ...PARSING, ...[...FILTER_KINDS, ...IDLE_KINDS, ...OTHER_KINDS].map(filterVar)]);

const DAY = /^(?:[<[])(\d{4}-\d\d-\d\d)/;
/** Emacs's own functions of one text, which are an error where a function gets more. */
const ONE_TEXT = new Set(['upcase', 'downcase', 'capitalize', 'upcase-initials']);
const fail = (text) => { throw new ExportError(text); };
const typed = (what, x) => fail(`Wrong type argument: ${what}, ${show(x, true)}`);
/** The text a function gave: a string as it is, nil as nothing; anything else is the error Emacs stops with. */
const textOf = (v) => (typeof v === 'string' ? v : v === null || v === undefined || v === false ? '' : Array.isArray(v) ? typed('characterp', v[0]) : typed('sequencep', v));
const list = (v) => (v === null || v === undefined ? [] : Array.isArray(v) && !v.vector && !isSym(v[0], 'lambda') && !isSym(v[0], 'function') ? v : [v]);
/** The names of settings that differ in `info` from the variable's own. */
const INFO_NAMES = { 'org-html-container-element': ':html-container', 'org-html-table-default-attributes': ':html-table-attributes', 'org-export-default-language': null };

const infoName = (name) => INFO_NAMES[name] ?? `:${name.slice(4)}`;
/** What `info` calls the option variables: the name -> the word #+OPTIONS: has for it. */
const OPTION_INFO = Object.freeze(Object.fromEntries(Object.entries(OPTION_VARS).map(([name, [word]]) => [{ 'org-export-with-sub-superscripts': ':with-sub-superscript', 'org-export-with-section-numbers': ':section-numbers' }[name] ?? `:${name.slice('org-export-'.length)}`, word])));
const same = (a, b) => a === b || show(a, true) === show(b, true);

/**
 * One export's Lisp: the init file's functions and forms run once, and every function an export calls runs in the same interpreter.
 * @param {{ functions?: string, forms?: string }} init the init file's defuns, and its other forms that exports use (hooks, filters, link types, variables of its own)
 */
export function createExportLisp({ functions = '', forms = '' } = {}) {
  let lisp = null;
  const start = () => {
    if (lisp) return lisp;
    lisp = makeLisp(readForms(functions));
    lisp.define('org-link-set-parameters', (type, ...rest) => { links.set(type, { ...links.get(type), ...Object.fromEntries(rest.flatMap((k, i) => (i % 2 ? [] : [[k.sym, rest[i + 1] ?? null]]))) }); return null; });
    lisp.define('org-export-backend-name', (b) => b);
    lisp.define('org-export-derived-backend-p', (b, ...names) => { const at = names.findIndex((n) => isSym(n) && isSym(b) && n.sym === b.sym); return at < 0 ? null : names.slice(at); });
    lisp.define('org-export-data', (data) => dataText(data));
    lisp.define('org-export-get-date', (info, format = null) => (typeof format === 'string' && DAY.test(state.o?.date ?? '') ? lisp.funcall({ sym: 'format-time-string' }, [format, lisp.funcall({ sym: 'org-time-string-to-time' }, [state.o.date])]) : state.date));
    lisp.define('org-export-get-environment', () => info());
    for (const name of EXPORT_HOOKS) lisp.evaluate([{ sym: 'setq' }, { sym: name }, null]); // empty until the init file adds to them
    for (const f of readForms(forms)) guard(() => lisp.evaluate(f));
    return lisp;
  };
  const links = new Map();
  const bound = new Map(); // what #+BIND: gives, which wins
  const state = { backend: null, o: null, ctx: null, render: null, date: null };
  const guard = (f) => {
    try { return f(); } catch (e) {
      if (e instanceof ExportError) throw e;
      if (e.cond === undefined && !/^[a-z-]+(?: |$)/.test(e.message ?? '')) throw e;
      return fail(errorMessage(e));
    }
  };
  const value = (name) => (bound.has(name) ? bound.get(name) : functions === '' && forms === '' ? null : start().get(name) ?? null);
  const callable = (form) => { // a lambda that was read and not evaluated becomes a function
    const f = form && form.quote !== undefined ? form.quote : form;
    return Array.isArray(f) && isSym(f[0], 'function') ? callable(f[1]) : Array.isArray(f) && (isSym(f[0], 'lambda') || isSym(f[0], 'let') || isSym(f[0], 'let*')) ? start().evaluate(f) : f;
  };
  const made = new Map();
  /** The function itself: the init file's own closure when the setting came from there, else what the setting's text says. */
  const made1 = (fn) => (fn?.fn === undefined ? callable(fn) : !fn.bound && lisp.get(fn.name)?.lambda ? lisp.get(fn.name) : callable(fn.fn));
  const run = (fn, args) => guard(() => {
    start();
    if (!made.has(fn)) made.set(fn, made1(fn));
    const f = made.get(fn);
    if (args.length > 1 && isSym(f) && ONE_TEXT.has(f.sym) && !lisp.has(f.sym)) fail(`Wrong number of arguments: #<subr ${f.sym}>, ${args.length}`);
    return lisp.funcall(f, args);
  });
  const backend = () => ({ sym: state.backend });

  /** Org text, or a list of it, as the backend writes it. */
  function dataText(data) {
    if (data === null) return '';
    if (typeof data === 'string') return state.render ? state.render(data) : data;
    return Array.isArray(data) ? data.map(dataText).join('') : typed('stringp', data);
  }
  let known = null;
  const changed = new Map(); // what the options filters made different in `info`
  /** The plist functions get: the document's keywords and every export setting. Emacs's document tree (:parse-tree) is not in it. */
  function info() {
    if (known) return known;
    const { o, vars } = state;
    const out = [];
    const put = (k, v) => out.push({ sym: k }, v === undefined ? null : v);
    const bool = (v) => (v === false || v === null || v === undefined ? null : v === true ? true : typeof v === 'string' ? { sym: v } : v);
    const words = (t) => (typeof t === 'string' && t !== '' ? [t] : null);
    put(':back-end', backend());
    put(':export-options', state.body ? [{ sym: 'body-only' }] : null);
    put(':input-file', o.inputFile || null);
    put(':title', words(o.raw?.title ?? o.title)); put(':author', words(o.raw?.author ?? o.author ?? state.user)); put(':date', state.date);
    put(':email', (o.raw?.email ?? o.email) || state.email || ''); put(':language', (o.keywords.LANGUAGE ?? 'en').trim()); put(':subtitle', words(o.subtitle));
    put(':creator', o.creatorText ?? 'Serita'); put(':description', words(o.description)); put(':keywords', words(o.keywordList));
    put(':select-tags', o.selectTags); put(':exclude-tags', o.excludeTags);
    put(':headline-levels', o.H); put(':section-numbers', bool(o.num)); put(':preserve-breaks', bool(o.nl)); put(':time-stamp-file', true);
    for (const [k, v] of [['archived-trees', o.arch], ['author', o.author !== false], ['broken-links', o.brokenLinks], ['clocks', o.c], ['creator', o.creator], ['date', o.date !== false], ['email', o.emailOn], ['emphasize', o['*'] !== false],
      ['entities', o.e], ['fixed-width', o[':']], ['footnotes', o.f], ['inlinetasks', true], ['latex', o.texVerbatim ? 'verbatim' : o.tex], ['planning', o.p], ['priority', o.pri], ['smart-quotes', o["'"]], ['special-strings', o['-']],
      ['statistics-cookies', o.stat !== false], ['sub-superscript', o['^']], ['toc', o.toc], ['tables', o['|']], ['tags', o.notInToc ? 'not-in-toc' : o.tags], ['timestamps', o['<']], ['title', o.title !== false], ['todo-keywords', o.todo]]) put(`:with-${k}`, bool(v));
    put(':with-drawers', o.drawers.only ? (o.drawers.only.length ? o.drawers.only : null) : o.drawers.not.length ? [{ sym: 'not' }, ...o.drawers.not] : true);
    put(':with-properties', bool(o.prop)); put(':with-tasks', bool(o.tasks));
    for (const [, , name, dflt] of EXPORT_ROWS) {
      if (!name.startsWith(`org-${state.backend}-`)) continue;
      put(infoName(name), guard(() => start().evaluate(readForms(vars.source?.[name] ?? dflt, { integers: true })[0])));
    }
    for (const kind of FILTER_KINDS) put(`:filter-${kind}`, value(filterVar(kind)));
    for (const [k, v] of changed) { const at = out.findIndex((x, i) => i % 2 === 0 && x.sym === k); if (at < 0) put(k, v); else out[at + 1] = v; }
    known = out;
    return out;
  }

  const filters = new Map();
  const filterOf = (kind) => { if (!filters.has(kind)) filters.set(kind, list(value(filterVar(kind)))); return filters.get(kind); };
  const hooks = (names) => names.flatMap((n) => list(value(n)));
  /** Runs hook functions in a buffer with the text, point at its start. */
  const edit = (names, text) => {
    const fns = hooks(names);
    if (!fns.length) return text;
    guard(() => { start(); lisp.setBuffer(text, 1); });
    for (const f of fns) { lisp.goto(1); run(f, [backend()]); }
    return lisp.bufferText();
  };

  const self = {
    /** Keeps the state as makeLisp's hold() does; the functions made from settings are made again after a discard. */
    hold() {
      const was = lisp; const held = lisp?.hold(); const kept = [new Map(links), new Map(bound)];
      return {
        keep() { held?.keep(); },
        discard() { held?.discard(); lisp = was; known = null; filters.clear(); made.clear(); [links, bound].forEach((x, i) => { x.clear(); for (const [k, v] of kept[i]) x.set(k, v); }); },
      };
    },
    /** The export begins: which backend it is for. */
    begin(name) { state.backend = name; known = null; filters.clear(); bound.clear(); made.clear(); changed.clear(); },
    /**
     * Runs org-export-filter-options-functions, each with the options and the backend; one that gives nil leaves them as they were. Gives null when there are none,
     * else what they changed: the words of an #+OPTIONS: line, the variables, and set(o) for the rest.
     */
    optionChanges({ o, vars, user, email, body }) {
      if (!filterOf('options').length) return null;
      Object.assign(state, { o, vars, render: null, user, email, body, date: typeof o.date === 'string' && o.date !== '' ? [o.date] : null }); known = null;
      const was = new Map(); const first = info();
      for (let i = 0; i < first.length; i += 2) was.set(first[i].sym, first[i + 1]);
      let now = [...first];
      for (const fn of filterOf('options')) { const r = run(fn, [now, backend()]); if (r !== null && r !== undefined && r !== false) now = Array.isArray(r) ? r : typed('listp', r); }
      const seen = new Set();
      for (let i = 0; i < now.length; i += 2) { const k = now[i]?.sym; const v = now[i + 1] === undefined || now[i + 1] === false ? null : now[i + 1]; if (!k || seen.has(k)) continue; seen.add(k); if (!was.has(k) || !same(was.get(k), v)) changed.set(k, v); }
      const words = []; const own = { ...vars, source: { ...vars.source } };
      for (const [k, v] of changed) if (k in OPTION_INFO) words.push(`${OPTION_INFO[k]}:${optionWord(v)}`);
      for (const [, , name] of EXPORT_ROWS) if (name.startsWith(`org-${state.backend}-`) && changed.has(infoName(name))) { own[name] = readExportVar(name, changed.get(infoName(name))); own.source[name] = show([{ sym: 'quote' }, changed.get(infoName(name))], true); }
      const text = (k) => { const v = changed.get(k); return typeof v === 'string' ? v : (v ?? []).map(textOf).join(''); };
      return {
        words, vars: own,
        set(s) {
          for (const [k, name] of [[':title', 'title'], [':author', 'author'], [':email', 'email'], [':date', 'date']]) if (changed.has(k)) { s[name] = text(k); s.raw = { ...s.raw, [name]: s[name] }; }
          for (const [k, name] of [[':subtitle', 'subtitle'], [':creator', 'creatorText'], [':description', 'description'], [':keywords', 'keywordList']]) if (changed.has(k)) { s[name] = text(k); if (s.raw?.[name] !== undefined) s.raw = { ...s.raw, [name]: s[name] }; }
          if (changed.has(':language')) s.keywords.LANGUAGE = text(':language');
          for (const [k, name] of [[':select-tags', 'selectTags'], [':exclude-tags', 'excludeTags']]) if (changed.has(k)) s[name] = changed.get(k) ?? [];
        },
      };
    },
    /** What `info` holds, once the document's settings are read. render writes Org text for the backend. */
    document({ o, vars, render, user, email, body }) {
      Object.assign(state, { o, vars, render, user, email, body, date: typeof o.date === 'string' && o.date !== '' ? [o.date] : null }); known = null;
      if (list(value(filterVar('parse-tree'))).length) fail('org-export-filter-parse-tree-functions works on Emacs’s own document tree, which Serita does not have');
    },
    /** A #+BIND: line: a variable's value for this export; gives back whether the variable is one that exports read. */
    bind(name, form) { bound.set(name, form && form.quote !== undefined ? form.quote : form); },
    info,
    call: (fn, ...args) => run(fn, args),
    /** Whether a function setting names something that is there; a lambda is. */
    get: (name) => lisp?.get(name),
    known: (fn) => !isSym(fn.fn) || start().fboundp(fn.fn.sym),
    /** The text a function gives. */
    text: (fn, ...args) => textOf(run(fn, args)),
    textOf,
    typed,
    filters: (kind) => filterOf(kind).length > 0,
    /** The filters of a kind, one after the other; nil keeps the text. In a table of contents they get nil for the backend, as in Emacs. */
    filter(kind, text, inToc = false) {
      for (const fn of filterOf(kind)) { const r = run(fn, [text, inToc ? null : backend(), info()]); if (r !== null && r !== undefined && r !== false) text = textOf(r); }
      return text;
    },
    any: () => FILTER_KINDS.some((k) => filterOf(k).length),
    hasProcessing: () => hooks(PROCESSING).length > 0,
    hasParsing: () => hooks(PARSING).length > 0,
    beforeProcessing: (text) => edit(PROCESSING, text),
    beforeParsing: (text) => edit(PARSING, text),
    /** The link types a function or org-link-set-parameters added. */
    linkTypes: () => { if (functions !== '' || forms !== '') start(); return [...links.keys()]; },
    /** What a link type's :export function gives for a link: a string, or null for the usual link. render() gives the description as the backend writes it. */
    link(type, path, render) {
      if (functions === '' && forms === '') return null;
      start();
      const fn = links.get(type)?.[':export'];
      if (!fn || (isSym(fn) && !lisp.fboundp(fn.sym))) return null;
      const args = [path, render(), backend(), info()];
      const f = callable(fn);
      const names = f?.lambda ?? null;
      const most = names && !names.includes('&rest') ? names.filter((x) => x[0] !== '&').length : 4;
      const r = run(fn, most <= 3 ? args.slice(0, 3) : args); // a function of three arguments goes without the info
      return r === null || r === undefined || r === false ? null : textOf(r);
    },
  };
  return self;
}

/** The value of a #+BIND: line in the settings, when it is a setting of exports; the lists of functions go to the Lisp side. */
export function bindVariable(line, vars, lisp) {
  const m = /^(\S+)\s+([\s\S]*)$/.exec(line.trim());
  if (!m) return;
  const form = readForms(m[2], { integers: true })[0];
  if (m[1] in EXPORT_VARS) { const v = readExportVar(m[1], form); vars[m[1]] = v?.fn ? { ...v, bound: true } : v; vars.source = { ...vars.source, [m[1]]: `'${m[2]}` }; } else if (EXPORT_HOOKS.has(m[1])) lisp?.bind(m[1], form);
}
