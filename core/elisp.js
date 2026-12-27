// A small Emacs Lisp for the functions an init file defines for capture: finding where an entry goes (file+function) and tidying
// the captured text (:prepare-finalize). It runs over a buffer (text and point) and has what those functions use: let, setq, dolist,
// conditionals, format, searching and inserting. A function or form it does not have is an error that names it.
// Written from the Emacs Lisp manual's description; no Emacs source was read.

import { changedSpan } from './textchange.js';
import { isSym, readForms } from './lisp-read.js';
import { emacsRegexp, hasUpper } from './regexp.js';
import { analyze } from './outline.js';
import { Flo, isFlo, isInt, norm, ElispError } from './lisp-num.js';
import { followCase } from './replace.js';
import { makeLib, show, format, fail, truthy, datum, errorMessage, eq, cons, car, cdr, CONSTANTS, Pair } from './lisp-lib.js';
import { installForms } from './lisp-forms.js';
import { orgLib } from './lisp-org.js';
import { copyOf, lispFiles, lispFileName, NeedFile } from './lisp-files.js';
import { moreLib, timeSeconds } from './lisp-more.js';
import { pretty as ppText } from './lisp-pp.js';
import { propertiesOf, setProperty, deleteProperty } from './properties.js';
import { propertyValue } from './property-get.js';
import { tagsOf } from './inherit.js';

export { ElispError };
export { NeedFile };
const bad = (m) => { throw new ElispError(m); };
const sym = (x) => (isSym(x) ? x.sym : null);
const two = (n) => String(n).padStart(2, '0');
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** format-time-string for the usual conversions; `now` is a Date whose UTC fields are the local time. */
function strftime(fmt, d, zone) {
  const f = { Y: d.getUTCFullYear(), y: two(d.getUTCFullYear() % 100), m: two(d.getUTCMonth() + 1), d: two(d.getUTCDate()), e: String(d.getUTCDate()).padStart(2), H: two(d.getUTCHours()), M: two(d.getUTCMinutes()), S: two(d.getUTCSeconds()),
    a: DAYS[d.getUTCDay()].slice(0, 3), A: DAYS[d.getUTCDay()], b: MONTHS[d.getUTCMonth()].slice(0, 3), B: MONTHS[d.getUTCMonth()], '%': '%' };
  f.F = `${f.Y}-${f.m}-${f.d}`; f.T = `${f.H}:${f.M}:${f.S}`;
  const dayOfYear = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86400000) + 1;
  f.j = String(dayOfYear).padStart(3, '0'); f.u = d.getUTCDay() === 0 ? 7 : d.getUTCDay(); f.w = d.getUTCDay();
  f.U = two(Math.floor((dayOfYear + 6 - d.getUTCDay()) / 7)); f.W = two(Math.floor((dayOfYear + 6 - ((d.getUTCDay() + 6) % 7)) / 7));
  f.s = Math.floor(d.getTime() / 1000); f.p = d.getUTCHours() < 12 ? 'AM' : 'PM'; f.P = d.getUTCHours() < 12 ? 'am' : 'pm';
  f.I = two(d.getUTCHours() % 12 || 12); f.l = String(d.getUTCHours() % 12 || 12).padStart(2); f.k = String(d.getUTCHours()).padStart(2); f.n = '\n'; f.t = '\t'; f.h = f.b; f.C = two(Math.floor(d.getUTCFullYear() / 100));
  f.D = `${f.m}/${f.d}/${f.y}`; f.R = `${f.H}:${f.M}`; f.Z = zone ?? 'UTC'; f.z = '+0000';
  return fmt.replace(/%(.)/g, (all, c) => (c in f ? String(f[c]) : all));
}

const ORG_VERSION = '9.7.11';

const regexpQuote = (s) => s.replace(/[[*.\\?+^$]/g, (c) => `\\${c}`);

/**
 * An interpreter over one buffer.
 * @param {string} source the init file text's forms, already read (defuns are taken from them)
 * @param {{ text: string, now?: Date }} init the buffer text; `now` (a Date, or a function that gives one) for format-time-string
 */
/** The local date and time as a Date whose UTC fields hold them. */
const localNow = () => { const n = new Date(); return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate(), n.getHours(), n.getMinutes(), n.getSeconds())); };

export function makeLisp(forms, { now = localNow, files = new Map(), onMessage: say = () => {}, onBeep: sound = () => {}, onNotify: tell = () => {} } = {}) {
  let waiting = null; // while the interpreter is held, what it says and sounds waits here
  const later = (f) => (...args) => { if (waiting) waiting.push(() => f(...args)); else f(...args); };
  const [onMessage, onBeep, onNotify] = [say, sound, tell].map(later);
  const defs = new Map();
  let visiting = null; // the file find-file opened
  for (const f of forms) if (Array.isArray(f) && sym(f[0]) === 'defun') defs.set(sym(f[1]), { params: f[2].map(sym), body: f.slice(3) });
  const globals = new Map();
  let buf = { text: '', pt: 1 };
  let info = { name: null, file: null, modified: false, readOnly: false, text0: '' }; // the buffer a Babel block runs in: its name, its file and whether it is modified
  let match = null; // [[start, end], ...] 1-based, end exclusive
  let matchString = null; // the string string-match matched, which match-string then reads
  let narrow = null; // [start, end] of narrow-to-region
  let steps = 0;
  const over = new Map(); // functions set with fset (and cl-letf on symbol-function), which win over the built-in ones
  const macros = new Map(); // defmacro
  const PLACES = {}; // setf places that forms.js adds
  const specials = new Map(); // variables bound dynamically by let (case-fold-search)
  const DYNAMIC = new Set(['case-fold-search', 'org-agenda-files']);
  const dynamic = (n) => (specials.has(n) ? specials.get(n) : globals.has(n) || n !== 'org-agenda-files' ? globals.get(n) : lispFiles()?.agenda);

  const at = (p) => buf.text.length + 1 < p || p < 1 ? bad('args-out-of-range') : p - 1;
  const lineStart = (p) => buf.text.lastIndexOf('\n', p - 2) + 2;
  const lineEnd = (p) => { const i = buf.text.indexOf('\n', p - 1); return (i < 0 ? buf.text.length : i) + 1; };
  const num = (x) => (typeof x === 'number' ? x : typeof x === 'bigint' ? Number(x) : fail('wrong-type-argument', { sym: 'number-or-marker-p' }, x));
  const str = (x) => (typeof x === 'string' ? x : fail('wrong-type-argument', { sym: 'stringp' }, x));
  const thisBuffer = () => (info.obj ??= { buffer: info.name ?? '*scratch*' }); // one object, so eq and memq see the same buffer
  const markers = new Set(); // positions save-excursion keeps: they move with the text as Emacs's markers do
  const edit = (from, to, s) => {
    buf.text = buf.text.slice(0, from - 1) + s + buf.text.slice(to - 1);
    for (const m of markers) { if (to <= m.p && from < m.p) m.p += s.length - (to - from); else if (from < m.p && m.p < to) m.p = from; }
  };

  /** Replaces the buffer's text by `text`, keeping point and the saved positions where the unchanged text around the change puts them. */
  const replaceText = (text) => {
    const old = buf.text;
    const { from: a, oldEnd, newEnd } = changedSpan(old, text);
    edit(a + 1, oldEnd + 1, text.slice(a, newEnd));
    if (a + 1 < buf.pt) buf.pt = Math.min(Math.max(buf.pt + text.length - old.length, a + 1), text.length + 1);
  };

  /** The heading the point is in or under: the last heading line at or before it. */
  const headingAt = (p = buf.pt) => { const L = buf.text.slice(0, p - 1).split('\n').length - 1; const hs = analyze(buf.text).heads.filter((h) => h.line <= L); return hs.length ? hs[hs.length - 1] : null; };

  const folding = () => { const v = dynamic('case-fold-search'); return v === undefined ? true : truthy(v); }; // searches ignore case unless case-fold-search is nil
  const search = (forward, args) => {
    const [pattern, bound, noerror, count] = args;
    const re0 = emacsRegexp(str(pattern), folding());
    const re = new RegExp(re0.source, `${re0.flags}d`);
    const sticky = new RegExp(re.source, `${re.flags.replace('g', '')}y`);
    let n = count == null ? 1 : num(count);
    let from = buf.pt;
    for (; n > 0; n--) {
      let found = null;
      if (forward) {
        const limit = bound == null ? buf.text.length + 1 : num(bound);
        if (limit < buf.pt) bad('error Invalid search bound (wrong side of point)');
        const hay = buf.text.slice(0, limit - 1);
        re.lastIndex = from - 1;
        const m = re.exec(hay);
        if (m) found = { s: m.index + 1, e: m.index + 1 + m[0].length, m };
      } else {
        const limit = bound == null ? 1 : num(bound);
        if (limit > buf.pt) bad('error Invalid search bound (wrong side of point)');
        for (let p = from - 1; p >= limit - 1; p--) {
          sticky.lastIndex = p;
          const m = sticky.exec(buf.text.slice(0, from - 1)); // a backward match may not run past where the search began
          if (m) { found = { s: p + 1, e: p + 1 + m[0].length, m }; break; }
        }
      }
      if (!found) {
        if (noerror === null || noerror === undefined || noerror === false) bad(`search-failed ${pattern}`);
        return null;
      }
      match = [[found.s, found.e]]; matchString = null;
      if (found.m.indices) found.m.indices.slice(1).forEach((g) => match.push(g ? [g[0] + 1, g[1] + 1] : null));
      buf.pt = forward ? found.e : found.s;
      from = forward ? found.e : found.s;
    }
    return buf.pt;
  };

  const forwardLine = (n = 1) => {
    let moved = 0;
    if (n > 0) { while (moved < n) { const e = buf.text.indexOf('\n', buf.pt - 1); if (e < 0) { buf.pt = buf.text.length + 1; return n - moved; } buf.pt = e + 2; moved++; } return 0; }
    buf.pt = lineStart(buf.pt);
    while (moved < -n) { if (buf.pt <= 1) return -n - moved; buf.pt = lineStart(buf.pt - 1); moved++; }
    return 0;
  };

  const FUNCS = { __proto__: null, // a name every object has, such as constructor, is no function
    ...makeLib({ callFn: (f, a) => callFn(f, a), folding: () => folding() }),
    'find-file': (n) => { const name = str(n); if (!files.has(name)) throw new NeedFile(name); buf = { text: files.get(name), pt: 1 }; match = null; visiting = name; return null; },
    'org-find-olp': (path, thisBuffer) => {
      if (!Array.isArray(path) || path.some((x) => typeof x !== 'string')) bad('wrong-type-argument listp');
      let text = buf.text; let names = path;
      if (thisBuffer === undefined || !truthy(thisBuffer)) { const f = path[0]; if (!files.has(f)) throw new NeedFile(f); text = files.get(f); names = path.slice(1); }
      const a = analyze(text);
      let level = 1; let scope = a.heads.filter((h) => h.level === 1); let found = null;
      for (const name of names) {
        found = scope.find((h) => h.title === name);
        if (!found) bad(`error Heading not found on level ${level}: ${name}`);
        level++; scope = found.children;
      }
      if (!found) bad('error No outline path');
      const lines = text.split('\n');
      return lines.slice(0, found.line).reduce((n, l) => n + l.length + 1, 0) + 1;
    },
    // ---- buffers and the heading at point ----
    'current-buffer': () => thisBuffer(),
    bufferp: (x) => !!x && x.buffer !== undefined,
    'get-buffer': (x) => (x && x.buffer !== undefined ? x : typeof x === 'string' ? (x === (info.name ?? '*scratch*') ? thisBuffer() : null) : fail('wrong-type-argument', { sym: 'stringp' }, x)),
    'buffer-name': (x = null) => (x === null ? (info.name ?? '*scratch*') : x.buffer !== undefined ? x.buffer : fail('wrong-type-argument', { sym: 'bufferp' }, x)),
    'buffer-modified-p': () => (info.modified || buf.text !== info.text0 ? true : null),
    'buffer-size': () => buf.text.length,
    'buffer-list': () => [thisBuffer()],
    'get-buffer-create': (x) => (x && x.buffer !== undefined ? x : str(x) === (info.name ?? '*scratch*') ? thisBuffer() : { buffer: str(x) }),
    'derived-mode-p': (...modes) => (modes.flat().some((m) => sym(m) === 'org-mode') ? { sym: 'org-mode' } : null),
    'file-name-absolute-p': (f) => /^[/~]/.test(str(f)),
    'org-current-level': () => headingAt()?.level ?? null,
    'org-get-todo-state': () => headingAt()?.todo ?? null,
    'org-get-tags': (pos = null, local = null) => { const h = headingAt(); const t = h ? (truthy(local) ? h.tags : tagsOf(h)) : []; return t.length ? [...t] : null; },
    'org-get-heading': (noTags = null, noTodo = null, noPriority = null, noComment = null) => {
      const h = headingAt();
      if (!h) return null;
      return [truthy(noTodo) ? null : h.todo, truthy(noPriority) || !h.priority ? null : `[#${h.priority}]`, truthy(noComment) || !h.comment ? null : 'COMMENT', h.title, truthy(noTags) || !h.tags.length ? null : `:${h.tags.join(':')}:`]
        .filter((x) => x !== null && x !== '').join(' ');
    },
    'org-entry-get': (pom, property, inherit = null, literalNil = null) => {
      if (pom !== null && typeof pom !== 'number') bad('error org-entry-get: a position or nil is expected');
      const h = headingAt(pom ?? buf.pt); // none before the first heading: the file's own properties
      const name = str(property).toUpperCase();
      if (name === 'PRIORITY' && h?.priority) return h.priority;
      const made = h ? org.special(h, name) : undefined;
      if (made !== undefined) return made;
      if (['TODO', 'PRIORITY', 'ITEM', 'TAGS', 'ALLTAGS', 'CATEGORY', 'FILE', 'BLOCKED', 'CLOSED', 'DEADLINE', 'SCHEDULED', 'TIMESTAMP', 'TIMESTAMP_IA', 'LEVEL', 'CLOCKSUM', 'ANYTIME'].includes(name)) bad(`error org-entry-get: the special property ${name} is not supported`);
      const v = propertyValue(buf.text, h, name, inherit === null ? false : sym(inherit) === 'selective' ? 'selective' : true);
      return v === null || (v === 'nil' && !truthy(literalNil)) ? null : v;
    },
    'org-entry-properties': (pom, which = null) => {
      if (typeof which !== 'string') {
        const x = headingAt(typeof pom === 'number' ? pom : buf.pt);
        if (!x) return null;
        const list = propertiesOf(buf.text, x.line).map(([k, v]) => new Pair(k.toUpperCase(), v)).reverse(); // the last line of the drawer first
        const has = (k) => list.some((p) => p.car === k);
        if (sym(which) !== 'standard') for (const k of ['ITEM', 'TODO', 'PRIORITY', 'TAGS', 'ALLTAGS', 'SCHEDULED', 'DEADLINE', 'CLOSED', 'TIMESTAMP', 'TIMESTAMP_IA', 'BLOCKED']) { const v = org.special(x, k); if (v !== null && v !== '' && !has(k)) list.push(new Pair(k, v)); }
        if (!has('CATEGORY')) list.unshift(new Pair('CATEGORY', org.special(x, 'CATEGORY')));
        return list;
      }
      const h = headingAt(typeof pom === 'number' ? pom : buf.pt);
      const found = h ? propertiesOf(buf.text, h.line).find(([k]) => k.toUpperCase() === which.toUpperCase()) : null;
      return found ? [new Pair(found[0].toUpperCase(), found[1])] : null;
    },
    'org-entry-put': (pom, property, value) => { const h = headingAt(typeof pom === 'number' ? pom : buf.pt); if (!h) bad('error Before first headline at position 1'); replaceText(setProperty(buf.text, h.line, str(property), value === null ? '' : str(value)).text); return null; },
    'org-entry-delete': (pom, property) => {
      const h = headingAt(typeof pom === 'number' ? pom : buf.pt);
      if (!h || !propertiesOf(buf.text, h.line).some(([k]) => k.toUpperCase() === str(property).toUpperCase())) return null;
      replaceText(deleteProperty(buf.text, h.line, str(property)).text);
      return true;
    },
    'org-entry-is-todo-p': () => { const h = headingAt(); const list = analyze(buf.text).todo.open; const i = h?.todo ? list.indexOf(h.todo) : -1; return i < 0 ? null : list.slice(i); },
    'org-entry-is-done-p': () => { const h = headingAt(); const list = analyze(buf.text).todo.done; const i = h?.todo ? list.indexOf(h.todo) : -1; return i < 0 ? null : list.slice(i); },
    // (org-version HERE FULL MESSAGE): HERE inserts the text at point, FULL gives the long form, MESSAGE shows it in the message line.
    'org-version': (here = null, full = null, message = null) => {
      const t = truthy(full) ? `Org mode version ${ORG_VERSION} (release_${ORG_VERSION})` : ORG_VERSION;
      if (truthy(here)) { edit(buf.pt, buf.pt, t); buf.pt += t.length; }
      if (truthy(message)) onMessage(t);
      return t;
    },
    'file-name-nondirectory': (f) => str(f).slice(str(f).lastIndexOf('/') + 1),
    'org-release': () => ORG_VERSION, 'org-git-version': () => `release_${ORG_VERSION}`,
    pp: (x) => { const s = ppText(show(x, true)); out(s); return s; }, 'pp-to-string': (x) => ppText(show(x, true)),
    funcall: (f, ...a) => callFn(f, a), apply: (f, ...a) => callFn(f, [...a.slice(0, -1), ...(a[a.length - 1] ?? [])]),
    'string-match': (re, t, start = 0) => { const r0 = emacsRegexp(str(re), folding()); const r = new RegExp(r0.source, `${r0.flags}d`); r.lastIndex = start ?? 0; const m = r.exec(str(t)); if (!m) { match = null; return null; } match = [[m.index + 1, m.index + 1 + m[0].length], ...m.indices.slice(1).map((g) => (g ? [g[0] + 1, g[1] + 1] : null))]; matchString = t; return m.index; },
    'string-match-p': (re, t, start = 0) => { const r0 = emacsRegexp(str(re), folding()); const r = new RegExp(r0.source, r0.flags.replace('g', '')); const from = start ?? 0; const m = r.exec(str(t).slice(from)); return m ? m.index + from : null; },
    'encode-time': (...a) => { const l = a.length === 1 && Array.isArray(a[0]) ? a[0] : a; return Date.UTC(l[5], l[4] - 1, l[3], l[2], l[1], l[0]) / 1000; }, 'current-time': () => Math.floor((typeof now === 'function' ? now() : now).getTime() / 1000),
    'buffer-string': () => buf.text.slice((narrow?.[0] ?? 1) - 1, (narrow?.[1] ?? buf.text.length + 1) - 1), 'narrow-to-region': (x, y) => { narrow = [Math.min(x, y), Math.max(x, y)]; return null; }, widen: () => { narrow = null; return null; },
    error: (f, ...a) => fail('error', format(f, a)), 'user-error': (f, ...a) => fail('user-error', format(f, a)), signal: (name, data) => fail(sym(name), ...(Array.isArray(data) ? data : [])),
    'regexp-quote': (s) => regexpQuote(str(s)),
    'format-time-string': (f, t = null, zone = null) => strftime(str(f), t === null ? (typeof now === 'function' ? now() : now) : new Date(timeSeconds(t, now) * 1000), zone === true ? 'GMT' : undefined),
    point: () => buf.pt, 'point-min': () => narrow?.[0] ?? 1, 'point-max': () => narrow?.[1] ?? buf.text.length + 1,
    'goto-char': (p) => { at(num(p)); buf.pt = p; return p; },
    'forward-line': (n) => forwardLine(n ?? 1), 'beginning-of-line': () => { buf.pt = lineStart(buf.pt); return null; }, 'end-of-line': () => { buf.pt = lineEnd(buf.pt); return null; },
    'line-beginning-position': () => lineStart(buf.pt), 'line-end-position': () => lineEnd(buf.pt),
    bolp: () => buf.pt === 1 || buf.text[buf.pt - 2] === '\n', eolp: () => buf.pt > buf.text.length || buf.text[buf.pt - 1] === '\n', bobp: () => buf.pt === 1, eobp: () => buf.pt > buf.text.length,
    'forward-char': (n = 1) => { const p = buf.pt + n; if (p < 1 || p > buf.text.length + 1) bad('error End of buffer'); buf.pt = p; return null; },
    insert: (...a) => { const s = a.map((x) => (typeof x === 'number' ? String.fromCodePoint(x) : str(x))).join(''); edit(buf.pt, buf.pt, s); buf.pt += s.length; return null; },
    'delete-region': (a, b) => { const [s, e] = [Math.min(a, b), Math.max(a, b)]; at(s); at(e); edit(s, e, ''); if (buf.pt > e) buf.pt -= e - s; else if (buf.pt > s) buf.pt = s; return null; },
    'buffer-substring': (a, b) => buf.text.slice(Math.min(a, b) - 1, Math.max(a, b) - 1), 'buffer-substring-no-properties': (a, b) => buf.text.slice(Math.min(a, b) - 1, Math.max(a, b) - 1),
    'char-after': (p = buf.pt) => (p >= 1 && p <= buf.text.length ? buf.text.codePointAt(p - 1) : null),
    're-search-forward': (...a) => search(true, a), 're-search-backward': (...a) => search(false, a),
    'search-forward': (s, ...r) => search(true, [regexpQuote(str(s)), ...r]), 'search-backward': (s, ...r) => search(false, [regexpQuote(str(s)), ...r]),
    'looking-at': (p) => { const re0 = emacsRegexp(str(p), folding()); const re = new RegExp(re0.source, `${re0.flags.replace('g', '')}yd`); re.lastIndex = buf.pt - 1; const m = re.exec(buf.text); if (m) { match = [[buf.pt, buf.pt + m[0].length]]; matchString = null; return true; } return null; },
    'match-beginning': (n) => (match?.[n] ? match[n][0] - (matchString !== null ? 1 : 0) : null), 'match-end': (n) => (match?.[n] ? match[n][1] - (matchString !== null ? 1 : 0) : null),
    'match-string': (n, t = null) => (match?.[n] ? (t !== null ? str(t) : matchString !== null ? matchString : buf.text).slice(match[n][0] - 1, match[n][1] - 1) : null),
    'replace-match': (s, fixed = null, literal = null) => { if (!match) bad('error replace-match called before any match found'); const [a, b] = match[0]; const src = buf.text; const r = truthy(literal) ? str(s) : str(s).replace(/\\(&|\d|\\)/g, (all, c) => (c === '\\' ? '\\' : c === '&' ? src.slice(a - 1, b - 1) : match[+c] ? src.slice(match[+c][0] - 1, match[+c][1] - 1) : '')); edit(a, b, truthy(fixed) ? r : followCase(r, src.slice(a - 1, b - 1))); buf.pt = a + r.length; match = [[a, a + r.length]]; return null; },
    'flush-lines': (p) => {
      const re = emacsRegexp(str(p), folding());
      let from = buf.pt; if (from > 1 && buf.text[from - 2] !== '\n') from = lineEnd(from) + 1;
      for (;;) {
        re.lastIndex = from - 1;
        const m = from <= buf.text.length ? re.exec(buf.text) : null;
        if (!m) return null;
        const s = lineStart(m.index + 1); const e = Math.min(lineEnd(m.index + 1) + 1, buf.text.length + 1);
        edit(s, e, '');
        from = s;
      }
    },
  };

  /** Reads the first form of a string: its value and where it ends. */
  const readFirst = (t) => {
    let forms;
    try { forms = readForms(t, { floats: true, spans: true }); } catch (e) { return fail('end-of-file'); }
    if (forms.error) return /Unexpected \)/.test(forms.error.message) ? fail('invalid-read-syntax', ')') : fail('end-of-file');
    if (!forms.length) return fail('end-of-file');
    return { value: datum(forms[0].form), end: forms[0].end };
  };
  // Output: princ, prin1, print and terpri write to the innermost with-output-to-string, and nowhere otherwise.
  const outputs = [];
  const out = (t) => { if (outputs.length) outputs[outputs.length - 1] += t; };
  Object.assign(FUNCS, {
    princ: (x) => { out(show(x, false)); return x; }, prin1: (x) => { out(show(x, true)); return x; }, print: (x) => { out(`\n${show(x, true)}\n`); return x; }, terpri: () => { out('\n'); return true; },
    message: (f, ...a) => { if (f === null) return null; const t = lisp.format(f, a); onMessage(t); return t; },
    beep: () => { onBeep(); return null; },
    'appt-activate': (n = 1) => { globals.set('appt-active', num(n) > 0 ? true : null); return null; },
    // notifications-notify takes the keywords :title and :body; the others are ignored, as the notification the device shows has nothing else to set
    'notifications-notify': (...a) => { const o = {}; for (let i = 0; i + 1 < a.length; i += 2) if (isSym(a[i]) && sym(a[i]).startsWith(':')) o[sym(a[i]).slice(1)] = a[i + 1]; onNotify({ title: typeof o.title === 'string' ? o.title : '', body: typeof o.body === 'string' ? o.body : '' }); return 1; },
    // a hook variable holds a list of functions; add-hook puts a new one first, or last with a true APPEND, and skips one that is there already
    'add-hook': (hook, fn, append = null) => {
      const n = sym(hook); const old = globals.get(n); const list = old === undefined || old === null ? [] : Array.isArray(old) && !(old.lambda) ? old : [old];
      if (!list.some((f) => eq(f, fn) || show(f, true) === show(fn, true))) globals.set(n, truthy(append) ? [...list, fn] : [fn, ...list]);
      else if (!globals.has(n)) globals.set(n, list);
      return null;
    },
    'remove-hook': (hook, fn) => {
      const n = sym(hook); const old = globals.get(n); if (old === undefined || old === null) return null;
      const list = Array.isArray(old) && !(old.lambda) ? old : [old];
      const rest = list.filter((f) => !(eq(f, fn) || show(f, true) === show(fn, true)));
      globals.set(n, rest.length ? rest : null);
      return null;
    },
    'run-hooks': (...hooks) => { for (const h of hooks) runHook(sym(h), []); return null; },
    'run-hook-with-args': (hook, ...args) => { runHook(sym(hook), args); return null; },
    'error-message-string': (e) => (Array.isArray(e) ? errorMessage({ cond: sym(e[0]), data: e.slice(1) }) : show(e, true)),
    boundp: (x) => { const n = sym(x); return n === 'nil' || n === 't' || globals.has(n) || specials.has(n); }, fboundp: (x) => { const n = sym(x); return !!(FUNCS[n] || defs.has(n) || SPECIAL[n]); },
    eval: (form, lexical) => ev(form, Array.isArray(lexical) ? { vars: new Map(lexical.filter((x) => x instanceof Pair).map((x) => [sym(x.car), x.cdr])), up: null } : null), read: (t) => readFirst(str(t)).value, 'read-from-string': (t, start = 0) => { const r = readFirst(str(t).slice(start ?? 0)); return cons(r.value, r.end + (start ?? 0)); },
    'line-number-at-pos': (p = buf.pt) => buf.text.slice(0, p - 1).split('\n').length,
    'symbol-value': (x) => { const n = sym(x); if (globals.has(n)) return globals.get(n); return fail('void-variable', x); },
    'org-babel-ref': undefined,
  });
  delete FUNCS['org-babel-ref'];
  for (const [k, v] of Object.entries(CONSTANTS)) globals.set(k, v);
  const lisp = { format };
  const runHook = (name, args) => {
    const v = globals.get(name);
    if (v === undefined || v === null) return;
    for (const f of Array.isArray(v) && !v.lambda ? [...v] : [v]) callFn(f, args);
  };

  const evalBody = (forms, env) => { let r = null; for (const f of forms) r = ev(f, env); return r; };
  const lookup = (name, env) => { for (let e = env; e; e = e.up) if (e.vars.has(name)) return e; return null; };
  const bind = (list, env, sequential) => {
    const inner = { vars: new Map(), up: env };
    for (const b of list ?? []) {
      const [name, init] = Array.isArray(b) ? [sym(b[0]), b[1]] : [sym(b), null];
      inner.vars.set(name, init === undefined ? null : ev(init, sequential ? inner : env));
    }
    return inner;
  };

  const withDynamic = (inner, run) => {
    const saved = [];
    for (const [k, v] of inner.vars) if (DYNAMIC.has(k)) { saved.push([k, specials.has(k), specials.get(k)]); specials.set(k, v); }
    try { return run(inner); } finally { for (const [k, had, v] of saved) { if (had) specials.set(k, v); else specials.delete(k); } }
  };
  /** Calls a function value: a symbol (builtin or defun), a lambda, or the name of one. */
  const callFn = (fn, args) => {
    if (fn && fn.subr) return callFn({ sym: fn.subr }, args);
    if (fn && fn.native) return fn.native(args);
    if (fn && fn.lambda && fn.bind) return evalBody(fn.body, { vars: fn.bind(args), up: fn.env });
    if (fn && fn.lambda) {
      const vars = new Map(); let mode = 'req'; let k = 0; let required = 0; let optional = 0; let rest = false;
      for (const p of fn.lambda) { if (p === '&optional' || p === '&rest') { mode = p; if (p === '&rest') rest = true; continue; } if (mode === 'req') required++; else if (mode === '&optional') optional++; }
      if (args.length < required || (!rest && args.length > required + optional)) fail('wrong-number-of-arguments', { sym: fn.name ?? '#<lambda>' }, args.length);
      mode = 'req';
      for (const p of fn.lambda) { if (p === '&optional' || p === '&rest') { mode = p; continue; } if (mode === '&rest') { vars.set(p, args.slice(k).length ? args.slice(k) : null); k = args.length; } else vars.set(p, args[k++] ?? null); }
      return evalBody(fn.body, { vars, up: fn.env });
    }
    const name = sym(fn);
    if (name === null) return fail('invalid-function', fn);
    if (over.has(name)) return callFn(over.get(name), args);
    if (FUNCS[name]) return FUNCS[name](...args);
    const d = defs.get(name);
    if (d) return callFn({ lambda: d.params, bind: d.bind, body: d.body, env: d.env ?? null, name }, args);
    if (macros.has(name) || SPECIAL[name]) return fail('invalid-function', fn);
    return fail('void-function', fn);
  };
  const errorParts = (e) => { if (e.cond !== undefined) return [{ sym: e.cond }, ...(e.data ?? [])]; const m = String(e.message); const i = m.indexOf(' '); return i < 0 ? [{ sym: m }] : [{ sym: m.slice(0, i) }, m.slice(i + 1)]; };
  const SPECIAL = { __proto__: null,
    quote: (a) => datum(a[0]), progn: (a, env) => evalBody(a, env),
    if: (a, env) => (truthy(ev(a[0], env)) ? ev(a[1], env) : evalBody(a.slice(2), env)),
    when: (a, env) => (truthy(ev(a[0], env)) ? evalBody(a.slice(1), env) : null), unless: (a, env) => (truthy(ev(a[0], env)) ? null : evalBody(a.slice(1), env)),
    and: (a, env) => { let r = true; for (const f of a) { r = ev(f, env); if (!truthy(r)) return null; } return r; },
    or: (a, env) => { for (const f of a) { const r = ev(f, env); if (truthy(r)) return r; } return null; },
    cond: (a, env) => { for (const c of a) { const t = ev(c[0], env); if (truthy(t)) return c.length > 1 ? evalBody(c.slice(1), env) : t; } return null; },
    let: (a, env) => withDynamic(bind(a[0], env, false), (e) => evalBody(a.slice(1), e)), 'let*': (a, env) => withDynamic(bind(a[0], env, true), (e) => evalBody(a.slice(1), e)),
    setq: (a, env) => { let v = null; for (let i = 0; i < a.length; i += 2) { const n = sym(a[i]); v = ev(a[i + 1], env); (lookup(n, env)?.vars ?? globals).set(n, v); } return v; },
    while: (a, env) => { while (truthy(ev(a[0], env))) { if (++steps > 100000) bad('error Too many steps'); evalBody(a.slice(1), env); } return null; },
    dolist: (a, env) => {
      const [v, list] = a[0]; const items = ev(list, env);
      if (items !== null && !Array.isArray(items)) bad('wrong-type-argument listp');
      for (const x of items ?? []) evalBody(a.slice(1), { vars: new Map([[sym(v), x]]), up: env });
      const res = a[0][2];
      return res === undefined ? null : ev(res, { vars: new Map([[sym(v), null]]), up: env });
    },
    lambda: (a, env) => ({ lambda: a[0].map(sym), body: a.slice(1), env }),
    function: (a, env) => {
      if (Array.isArray(a[0]) && sym(a[0][0]) === 'lambda') return { lambda: a[0][1].map(sym), body: a[0].slice(2), env };
      for (let e = env; e; e = e.up) if (e.funs?.has(sym(a[0]))) return e.funs.get(sym(a[0]));
      return a[0];
    },
    dotimes: (a, env) => { const [v, count, result] = a[0]; const n = num(ev(count, env)); for (let i = 0; i < n; i++) evalBody(a.slice(1), { vars: new Map([[sym(v), i]]), up: env }); return result === undefined ? null : ev(result, { vars: new Map([[sym(v), n]]), up: env }); },
    'ignore-errors': (a, env) => { try { return evalBody(a, env); } catch (e) { if (e instanceof ElispError) return null; throw e; } },
    'condition-case': (a, env) => {
      const v = sym(a[0]);
      const success = a.slice(2).find((h) => sym(h[0]) === ':success');
      try {
        const value = ev(a[1], env);
        return success ? evalBody(success.slice(1), { vars: new Map(v && v !== 'nil' ? [[v, value]] : []), up: env }) : value;
      } catch (e) {
        if (!(e instanceof ElispError)) throw e;
        const parts = errorParts(e);
        for (const h of a.slice(2)) {
          if (sym(h[0]) === ':success') continue;
          const conds = Array.isArray(h[0]) ? h[0].map(sym) : [sym(h[0])];
          if (conds.includes('t') || conds.includes('error') || conds.includes(parts[0].sym)) return evalBody(h.slice(1), { vars: new Map(v && v !== 'nil' ? [[v, parts]] : []), up: env });
        }
        throw e;
      }
    },
    'save-excursion': (a, env) => { const m = { p: buf.pt }; markers.add(m); try { return evalBody(a, env); } finally { markers.delete(m); buf.pt = Math.min(m.p, buf.text.length + 1); } },
    'save-restriction': (a, env) => { const n = narrow; try { return evalBody(a, env); } finally { narrow = n; } }, 'save-match-data': (a, env) => evalBody(a, env),
    defun: (a, env) => { const body = a.slice(2); const doc = typeof body[0] === 'string' && body.length > 1 ? body[0] : undefined; defs.set(sym(a[0]), { params: a[1].map(sym), body: doc === undefined ? body : body.slice(1), env, doc }); return a[0]; },
    defvar: (a, env) => { const n = sym(a[0]); if (a.length > 1 && !globals.has(n)) globals.set(n, ev(a[1], env)); return a[0]; },
    'add-to-list': (a, env) => {
      const n = sym(ev(a[0], env)); const el = ev(a[1], env); const append = a[2] === undefined ? null : ev(a[2], env);
      if (!globals.has(n) && lookup(n, env)) fail('void-variable', { sym: n }); // a lexical variable has no global value; an Emacs variable the app does not preload starts as nil
      const cur = globals.get(n) ?? null;
      if (cur !== null && !Array.isArray(cur)) bad('wrong-type-argument listp');
      const same = (x) => JSON.stringify(x) === JSON.stringify(el);
      const next = (cur ?? []).some(same) ? cur : truthy(append) ? [...(cur ?? []), el] : [el, ...(cur ?? [])];
      globals.set(n, next);
      return next;
    },
  };
  SPECIAL['with-temp-buffer'] = (a, env) => {
    const saved = { buf, match, narrow };
    buf = { text: '', pt: 1 }; match = null; narrow = null;
    try { return evalBody(a, env); } finally { ({ buf, match, narrow } = saved); }
  };
  SPECIAL.prog1 = (a, env) => { const r = ev(a[0], env); evalBody(a.slice(1), env); return r; };
  SPECIAL.prog2 = (a, env) => { ev(a[0], env); const r = ev(a[1], env); evalBody(a.slice(2), env); return r; };
  SPECIAL.defconst = (a, env) => { globals.set(sym(a[0]), ev(a[1], env)); return a[0]; };
  // Places: a variable, or (car x), (cdr x), (nth n x), (aref v i), (gethash k h), (alist-get k alist). A place reads and writes one value.
  const placeOf = (form, env) => {
    const n = sym(form);
    if (n !== null) { const m = lookup(n, env)?.vars ?? globals; return { get: () => (m.has(n) ? m.get(n) : fail('void-variable', form)), set: (v) => { m.set(n, v); return v; } }; }
    if (!Array.isArray(form) || sym(form[0]) === null) return bad('error Not a place we can set');
    const head = sym(form[0]); const args = form.slice(1);
    if (head === 'car') { const c = ev(args[0], env); return { get: () => car(c), set: (v) => FUNCS.setcar(c, v) }; }
    if (head === 'cdr') { const c = ev(args[0], env); return { get: () => cdr(c), set: (v) => FUNCS.setcdr(c, v) }; }
    if (head === 'nth') { const i = ev(args[0], env); const l = ev(args[1], env); return { get: () => FUNCS.nth(i, l), set: (v) => { if (!Array.isArray(l) || i >= l.length) fail('args-out-of-range', l, i); l[i] = v; return v; } }; }
    if (head === 'aref') { const v = ev(args[0], env); const i = ev(args[1], env); return { get: () => FUNCS.aref(v, i), set: (x) => FUNCS.aset(v, i, x) }; }
    if (head === 'gethash') { const k = ev(args[0], env); const h = ev(args[1], env); return { get: () => FUNCS.gethash(k, h), set: (v) => FUNCS.puthash(k, v, h) }; }
    if (head === 'alist-get') {
      const k = ev(args[0], env); const holder = placeOf(args[1], env); const testfn = args[4] === undefined ? null : ev(args[4], env);
      const find = () => FUNCS.assoc(k, holder.get(), testfn ?? { sym: 'eq' });
      return { get: () => { const e = find(); return e === null ? null : cdr(e); }, set: (v) => { const e = find(); if (e === null) holder.set(cons(cons(k, v), holder.get())); else FUNCS.setcdr(e, v); return v; } };
    }
    if (PLACES[head]) return PLACES[head](args, env);
    return bad(`error Not a place we can set: ${head}`);
  };
  SPECIAL.setf = (a, env) => { let v = null; for (let i = 0; i < a.length; i += 2) v = placeOf(a[i], env).set(ev(a[i + 1], env)); return v; };
  SPECIAL.push = (a, env) => { const v = ev(a[0], env); const p = placeOf(a[1], env); return p.set(cons(v, p.get() ?? null)); };
  SPECIAL.pop = (a, env) => { const p = placeOf(a[0], env); const cur = p.get() ?? null; if (cur === null) return null; p.set(cdr(cur)); return car(cur); };
  const bump = (sign) => (a, env) => { const p = placeOf(a[0], env); const by = a.length > 1 ? ev(a[1], env) : 1; return p.set(FUNCS[sign](p.get() ?? null, by)); };
  SPECIAL['cl-incf'] = bump('+'); SPECIAL['cl-decf'] = bump('-'); SPECIAL.incf = SPECIAL['cl-incf']; SPECIAL.decf = SPECIAL['cl-decf'];
  const catches = [];
  class Throw { constructor(tag, value) { this.tag = tag; this.value = value; } }
  SPECIAL.catch = (a, env) => { const tag = ev(a[0], env); catches.push(tag); try { return evalBody(a.slice(1), env); } catch (e) { if (e instanceof Throw && eq(e.tag, tag)) return e.value; throw e; } finally { catches.pop(); } };
  FUNCS.throw = (tag, value) => { if (!catches.some((t) => eq(t, tag))) fail('no-catch', tag, value); throw new Throw(tag, value); };
  SPECIAL['unwind-protect'] = (a, env) => { 
    let v; // not a finally: a run that stops to read a file is taken back, so nothing of it is cleaned up
    try { v = ev(a[0], env); } catch (e) { if (!(e instanceof NeedFile)) evalBody(a.slice(1), env); throw e; }
    evalBody(a.slice(1), env); return v;
  };
  SPECIAL['with-current-buffer'] = (a, env) => { const b = ev(a[0], env); const name = b && b.buffer !== undefined ? b.buffer : b; if (name !== (info.name ?? '*scratch*')) bad(`error Buffer ${typeof name === 'string' ? name : show(name)} does not exist`); return evalBody(a.slice(1), env); };
  SPECIAL['with-output-to-string'] = (a, env) => { outputs.push(''); try { evalBody(a, env); } catch (e) { outputs.pop(); throw e; } return outputs.pop(); };
  SPECIAL['named-let'] = (a, env) => {
    const name = sym(a[0]); const params = (a[1] ?? []).map((b) => (Array.isArray(b) ? sym(b[0]) : sym(b)));
    const inits = (a[1] ?? []).map((b) => (Array.isArray(b) ? ev(b[1], env) : null));
    const frame = { vars: new Map(), up: env, funs: new Map() };
    const fn = { lambda: params, body: a.slice(2), env: frame, name };
    frame.funs.set(name, fn);
    return callFn(fn, inits);
  };
  const BQ = (form, env, depthLevel = 1) => {
    if (!Array.isArray(form) || form.vector) return form.vector ? datum(form) : datum(form);
    if (sym(form[0]) === ',') return depthLevel === 1 ? ev(form[1], env) : [form[0], BQ(form[1], env, depthLevel - 1)];
    const out = [];
    for (const x of form) {
      if (Array.isArray(x) && sym(x[0]) === ',@' && depthLevel === 1) { const v = ev(x[1], env); if (v !== null) out.push(...(Array.isArray(v) ? v : fail('wrong-type-argument', { sym: 'listp' }, v))); } else out.push(BQ(x, env, depthLevel));
    }
    if (form.tail !== undefined) { let r = BQ(form.tail, env, depthLevel); for (let i = out.length - 1; i >= 0; i--) r = cons(out[i], r); return r; }
    return out;
  };
  SPECIAL['`'] = (a, env) => BQ(a[0], env);
  SPECIAL['cl-assert'] = (a, env) => (truthy(ev(a[0], env)) ? null : fail('cl-assertion-failed', a[0]));
  SPECIAL['setq-default'] = SPECIAL.setq;
  // easy-menu-define SYMBOL MAPS DOC MENU: the menu is kept as data; it is not attached to a keymap
  // Features the app implements load silently; any other feature is reported as not supported
  const FEATURES = new Set(['org', 'org-capture', 'org-agenda', 'org-clock', 'org-table', 'org-element', 'ol', 'ox', 'ox-html', 'ox-latex', 'ox-ascii', 'ox-icalendar', 'cl-lib', 'subr-x', 'seq', 'easymenu']);
  // Every feature Serita has is already loaded, so the body runs at once; for a feature it does not have, as in Emacs, it never runs
  SPECIAL['with-eval-after-load'] = (a, env) => (FEATURES.has(sym(ev(a[0], env))) ? evalBody(a.slice(1), env) : null);
  FUNCS.featurep = (f) => (FEATURES.has(sym(f)) ? true : null);
  SPECIAL.require = (a, env) => { const f = sym(ev(a[0], env)); if (!FEATURES.has(f)) throw new Error(`void-function ${f === 'transient' ? 'require transient' : `require ${f}`}`); return ev(a[0], env); };
  SPECIAL['easy-menu-define'] = (a, env) => { const n = sym(a[0]); globals.set(n, ev(a[3], env)); return a[0]; };

  Object.assign(FUNCS, moreLib({ callFn: (f, a) => callFn(f, a), now, folding: () => folding() }));
  installForms({ SPECIAL, FUNCS, PLACES, ev, evalBody, callFn, globals, defs, over, macros, lookup, placeOf, tick: () => { if (++steps > 200000) bad('error Too many steps'); } });

  const enter = (text, pt, { name = null, file = null, modified = false, readOnly = false } = {}) => {
    const path = file !== null && !file.startsWith('/') ? `/${file}` : file;
    buf = { text, pt }; info = { name, file: path, own: file === null ? null : lispFileName(file), modified, readOnly, text0: text, obj: null }; match = null;
    globals.set('buffer-file-name', path); globals.set('major-mode', { sym: 'org-mode' }); globals.set('org-version', ORG_VERSION);
    globals.set('default-directory', path === null ? '/' : path.slice(0, path.lastIndexOf('/') + 1)); globals.set('buffer-read-only', readOnly ? true : null); narrow = null;
    for (const [n, v] of Object.entries(org.vars())) globals.set(n, v);
  };
  /** Runs `f` in the whole of another file: in this buffer when it holds that file, else in a buffer of its own, whose text goes back to the files of the run. */
  const visitFile = (name, f) => {
    const kept = { buf, info, match, narrow, marks: [...markers], globals: ['buffer-file-name', 'default-directory', 'buffer-read-only', ...Object.keys(org.vars())].map((n) => [n, globals.get(n)]) };
    if (name === null || name === kept.info.own) { narrow = null; try { return f(); } finally { narrow = kept.narrow; } }
    const text = lispFiles().text(name);
    markers.clear();
    enter(text, 1, { name, file: name });
    try { const r = f(); if (buf.text !== text) lispFiles().write(name, buf.text); return r; } finally {
      ({ buf, info, match, narrow } = kept);
      markers.clear(); for (const m of kept.marks) markers.add(m);
      for (const [n, v] of kept.globals) globals.set(n, v);
    }
  };

  const org = orgLib({
    visit: visitFile, fileNamed: (n) => lispFileName(str(n), info.own), ownFile: () => info.own ?? null, files: () => lispFiles(),
    text: () => buf.text, pt: () => buf.pt, go: (p) => { buf.pt = p; match = null; }, replace: (t) => replaceText(t), edit,
    call: (f, args) => callFn(f, args), run: (form) => ev(form, null), isFn: (x) => truthy(FUNCS.functionp(x)), truthy, fail, show: (x) => show(x, true),
    message: (t) => onMessage(t), now: () => (typeof now === 'function' ? now() : now), narrowed: () => narrow, name: () => info.name ?? '*scratch*',
    get: (name) => dynamic(name), set: (name, value) => globals.set(name, value), tick: () => { if (++steps > 200000) bad('error Too many steps'); },
    keep: (f) => { const m = { p: buf.pt }; markers.add(m); try { return f(); } finally { markers.delete(m); buf.pt = Math.min(m.p, buf.text.length + 1); } },
    mark: (p) => { const m = { p }; markers.add(m); return m; }, unmark: (m) => markers.delete(m),
  });
  for (const [name, f] of Object.entries(org.functions)) FUNCS[name] = f;
  // of the things thing-at-point knows, those the functions of the manual and the wiki ask for
  const THINGS = { line: /[^\n]*\n?/y, word: /[\p{L}\p{N}]+/gu, symbol: /[\p{L}\p{N}_*+\-/<>=!?$%&~^:.@{}|]+/gu, number: /-?\d+(?:\.\d+)?/g };
  Object.assign(FUNCS, { 'thing-at-point': (thing) => {
    const what = thing?.sym;
    if (!Object.hasOwn(THINGS, what)) throw new Error(`thing-at-point has no ${what} here`);
    const at = buf.pt - 1, from = buf.text.lastIndexOf('\n', at - 1) + 1, re = THINGS[what];
    if (what === 'line') { re.lastIndex = from; return re.exec(buf.text)[0]; }
    const nl = buf.text.indexOf('\n', from);
    const m = [...buf.text.slice(from, nl < 0 ? undefined : nl).matchAll(re)].find((x) => from + x.index <= at && at <= from + x.index + x[0].length);
    return m ? (what === 'number' ? Number(m[0]) : m[0]) : null;
  }, 'erase-buffer': () => { narrow = null; edit(1, buf.text.length + 1, ''); buf.pt = 1; return null; }, 'looking-at-p': (p) => { const m = match; const r = FUNCS['looking-at'](p); match = m; return r; }, 'point-at-eol': FUNCS['line-end-position'], 'pos-eol': FUNCS['line-end-position'], 'point-at-bol': FUNCS['line-beginning-position'], 'pos-bol': FUNCS['line-beginning-position'], 'buffer-file-name': () => globals.get('buffer-file-name') ?? null, 'buffer-narrowed-p': () => (narrow ? true : null),
    'org-narrow-to-subtree': () => { const p = FUNCS['org-entry-beginning-position'](); const back = buf.pt; buf.pt = p; const e = FUNCS['org-end-of-subtree'](true, true); buf.pt = back; narrow = [p, e]; return null; } });

  let depth = 0;
  /** Runs `f`, turning a JavaScript stack overflow into Emacs's nesting error. */
  const guard = (f) => { try { return f(); } catch (e) { if (e instanceof RangeError) return fail('excessive-lisp-nesting', 1601); throw e; } };
  function ev(form, env) {
    if (form === null || form === true || typeof form === 'string' || isFlo(form)) return form;
    if (typeof form === 'number') return Number.isInteger(form) ? form : new Flo(form);
    if (typeof form === 'bigint') return norm(form);
    if (isSym(form)) {
      const n = form.sym;
      if (n.startsWith(':')) return form;
      if (/^\?.$/u.test(n)) return n.codePointAt(1);
      if (/^\?\\?[()[\]"';]$/.test(n)) return n.codePointAt(n.length - 1);
      const e = lookup(n, env);
      if (e) return e.vars.get(n);
      if (globals.has(n)) return globals.get(n);
      if (n === 'nil') return null;
      if (n === 'org-agenda-files' && lispFiles()) return lispFiles().agenda;
      return fail('void-variable', form);
    }
    if (form.quote !== undefined) return datum(form.quote);
    if (!Array.isArray(form)) return fail('invalid-function', form);
    if (form.vector) return datum(form);
    if (form.length === 0) return null;
    if (Array.isArray(form[0]) && sym(form[0][0]) === 'lambda') return callFn({ lambda: form[0][1].map(sym), body: form[0].slice(2), env }, form.slice(1).map((x) => ev(x, env)));
    const head = sym(form[0]);
    if (head === null) return fail('invalid-function', form[0]);
    if (++steps > 200000) bad('error Too many steps');
    if (++depth > 1600) { depth--; return fail('excessive-lisp-nesting', 1601); }
    try {
      for (let e = env; e; e = e.up) if (e.funs?.has(head)) return callFn(e.funs.get(head), form.slice(1).map((x) => ev(x, env)));
      const macro = macros.get(head);
      if (macro) return ev(evalBody(macro.body, { vars: macro.bind(form.slice(1).map(datum)), up: null }), env);
      if (SPECIAL[head]) return SPECIAL[head](form.slice(1), env);
      const args = form.slice(1).map((x) => ev(x, env));
      if (over.has(head)) return callFn(over.get(head), args);
      if (FUNCS[head]) return FUNCS[head](...args);
      if (defs.has(head)) return callFn(form[0], args);
      return fail('void-function', form[0]);
    } finally { depth--; }
  }

  return {
    has: (name) => defs.has(name),
    /** A function of the caller's that speaks or sounds, in turn with what Lisp says while the interpreter is held. */
    later,
    /** Keeps the state as it is now: keep() goes on from what was done since, and discard() undoes it all. */
    hold() {
      const kept = copyOf({ sets: [defs, globals, over, macros, specials, markers, FEATURES], buf, info, match, matchString, narrow, visiting });
      const outer = waiting;
      const mine = waiting = [];
      return {
        keep() { waiting = outer; for (const f of mine) if (outer) outer.push(f); else f(); },
        discard() {
          waiting = outer;
          [defs, globals, over, macros, specials, markers, FEATURES].forEach((x, i) => { x.clear(); for (const v of kept.sets[i]) if (x instanceof Map) x.set(...v); else x.add(v); });
          ({ buf, info, match, matchString, narrow, visiting } = kept);
        },
      };
    },
    /** Evaluates one top-level form (setq, defun, add-to-list and the rest) with variables kept between calls. */
    evaluate(form) { steps = 0; depth = 0; return guard(() => ev(form, null)); },
    /** Evaluates forms in order with `vars` (a Map of name to value) bound; the value of the last. Definitions and globals persist. */
    evaluateIn(forms, vars = new Map()) { steps = 0; depth = 0; return guard(() => evalBody(forms, { vars, up: null })); },
    /** Runs a form in a buffer that find-file may switch; returns its value and the file and point it ended at. May throw NeedFile. */
    run(form) { steps = 0; depth = 0; visiting = null; buf = { text: '', pt: 1 }; match = null; const value = guard(() => ev(form, null)); return { value, file: visiting, point: buf.pt, text: buf.text }; },
    /** Puts the document in the buffer a block runs in: its text, the point (1-based), the buffer's name and file, and whether it is modified. */
    setBuffer: enter,
    /** The text of the buffer a block ran in, as the block left it. */
    bufferText: () => buf.text,
    /** The value of a global variable, or undefined when nothing has set it. */
    get: (name) => globals.get(name),
    /** Adds a function under a name, for what only the caller knows (the export functions); the init file's own function of the name wins. */
    define(name, fn) { if (!defs.has(name)) FUNCS[name] = fn; },
    fboundp: (name) => truthy(FUNCS.fboundp({ sym: name })),
    /** Moves point, 1-based. */
    goto(pt) { buf.pt = pt; match = null; },
    /** Calls a function value (a symbol, a lambda or a defun's name) with arguments; throws what the function throws. */
    funcall(fn, args = []) { steps = 0; depth = 0; return guard(() => callFn(fn, args)); },
    /** Calls a function from inside one that is already running. */
    inner: (fn, args = []) => callFn(fn, args),
    point: () => buf.pt,
    /** Runs the functions of a hook variable in order, each with ARGS. */
    runHook(name, args = []) { steps = 0; depth = 0; return guard(() => runHook(name, args)); },
    /** Runs the function NAME, or a lambda (no arguments), in a buffer; returns the new text and where point is, 1-based. */
    call(name, text, pt = 1, where = {}) {
      if (typeof name === 'string' && !defs.has(name)) bad(`void-function ${name}`);
      enter(text, pt, where); match = null; steps = 0; visiting = null;
      evalBody([typeof name === 'string' ? [{ sym: name }] : [{ sym: 'funcall' }, name]], null);
      return { text: buf.text, point: buf.pt, file: visiting }; // `file`: the one find-file went to, if any
    },
  };
}
