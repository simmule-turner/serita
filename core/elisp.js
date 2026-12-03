// A small Emacs Lisp for the functions an init file defines for capture: finding where an entry goes (file+function) and tidying
// the captured text (:prepare-finalize). It runs over a buffer (text and point) and has what those functions use: let, setq, dolist,
// conditionals, format, searching and inserting. A function or form it does not have is an error that names it.
// Written from the Emacs Lisp manual's description; no Emacs source was read.

import { isSym } from './lisp-read.js';
import { emacsRegexp, hasUpper } from './regexp.js';
import { analyze } from './outline.js';

export class ElispError extends Error {}
/** find-file for a file whose text the caller has not given yet; the caller reads it and runs the form again. */
export class NeedFile extends Error { constructor(file) { super(`Need ${file}`); this.file = file; } }
const bad = (m) => { throw new ElispError(m); };
const truthy = (x) => x !== null && x !== false;
const sym = (x) => (isSym(x) ? x.sym : null);
const two = (n) => String(n).padStart(2, '0');
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** format-time-string for the usual conversions; `now` is a Date whose UTC fields are the local time. */
function strftime(fmt, d) {
  const f = { Y: d.getUTCFullYear(), y: two(d.getUTCFullYear() % 100), m: two(d.getUTCMonth() + 1), d: two(d.getUTCDate()), e: String(d.getUTCDate()).padStart(2), H: two(d.getUTCHours()), M: two(d.getUTCMinutes()), S: two(d.getUTCSeconds()),
    a: DAYS[d.getUTCDay()].slice(0, 3), A: DAYS[d.getUTCDay()], b: MONTHS[d.getUTCMonth()].slice(0, 3), B: MONTHS[d.getUTCMonth()], '%': '%' };
  f.F = `${f.Y}-${f.m}-${f.d}`; f.T = `${f.H}:${f.M}:${f.S}`;
  return fmt.replace(/%(.)/g, (all, c) => (c in f ? String(f[c]) : all));
}

const fnum = (x) => (typeof x === 'number' ? x : bad(`wrong-type-argument number-or-marker-p ${show(x, true)}`));
/** format: %s %S %d %o %x %X %c %e %f %g and %% with the - + space 0 flags, a width and a precision. */
function format(fmt, args) {
  if (typeof fmt !== 'string') bad('wrong-type-argument stringp');
  let n = 0;
  const exp = (v, d) => v.toExponential(d).replace(/e([+-])(\d)$/, 'e$10$2');
  return fmt.replace(/%([-+ 0#]*)(\d*)(?:\.(\d+))?([sSdoxXcefg%])/g, (all, flags, width, prec, c) => {
    if (c === '%') return '%';
    if (n >= args.length) bad('error Not enough arguments for format string');
    const a = args[n++];
    const numeric = 'doxXefg'.includes(c);
    let s;
    if (c === 's') s = typeof a === 'string' ? a : show(a, false);
    else if (c === 'S') s = show(a, true);
    else if (c === 'c') s = String.fromCodePoint(fnum(a));
    else {
      const v = fnum(a);
      const mag = Math.abs(v);
      if (c === 'd') s = String(Math.trunc(mag));
      else if (c === 'o') s = Math.trunc(mag).toString(8);
      else if (c === 'x') s = Math.trunc(mag).toString(16);
      else if (c === 'X') s = Math.trunc(mag).toString(16).toUpperCase();
      else if (c === 'e') s = exp(mag, prec === undefined ? 6 : +prec);
      else if (c === 'f') s = mag.toFixed(prec === undefined ? 6 : +prec);
      else s = String(Number(mag.toPrecision(prec === undefined ? 6 : Math.max(1, +prec))));
      const sign = v < 0 ? '-' : flags.includes('+') ? '+' : flags.includes(' ') ? ' ' : '';
      const w = Number(width) || 0;
      if (flags.includes('0') && !flags.includes('-')) s = sign + s.padStart(Math.max(0, w - sign.length), '0');
      else s = sign + s;
    }
    if (!numeric && prec !== undefined && c !== 'c') s = s.slice(0, +prec);
    const w = Number(width) || 0;
    return flags.includes('-') ? s.padEnd(w) : s.padStart(w);
  });
}
const show = (x, quote) => (x === null ? 'nil' : x === true ? 't' : typeof x === 'string' ? (quote ? JSON.stringify(x) : x) : Array.isArray(x) ? `(${x.map((y) => show(y, quote)).join(' ')})` : isSym(x) ? x.sym : String(x));
const regexpQuote = (s) => s.replace(/[[*.\\?+^$]/g, (c) => `\\${c}`);

/**
 * An interpreter over one buffer.
 * @param {string} source the init file text's forms, already read (defuns are taken from them)
 * @param {{ text: string, now?: Date }} init the buffer text; `now` (a Date, or a function that gives one) for format-time-string
 */
/** The local date and time as a Date whose UTC fields hold them. */
const localNow = () => { const n = new Date(); return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate(), n.getHours(), n.getMinutes(), n.getSeconds())); };

export function makeLisp(forms, { now = localNow, files = new Map() } = {}) {
  const defs = new Map();
  let visiting = null; // the file find-file opened
  for (const f of forms) if (Array.isArray(f) && sym(f[0]) === 'defun') defs.set(sym(f[1]), { params: f[2].map(sym), body: f.slice(3) });
  const globals = new Map();
  let buf = { text: '', pt: 1 };
  let match = null; // [[start, end], ...] 1-based, end exclusive
  let matchString = null; // the string string-match matched, which match-string then reads
  let narrow = null; // [start, end] of narrow-to-region
  let steps = 0;
  const specials = new Map(); // variables bound dynamically by let (case-fold-search)
  const DYNAMIC = new Set(['case-fold-search']);
  const dynamic = (n) => (specials.has(n) ? specials.get(n) : globals.get(n));

  const at = (p) => buf.text.length + 1 < p || p < 1 ? bad('args-out-of-range') : p - 1;
  const lineStart = (p) => buf.text.lastIndexOf('\n', p - 2) + 2;
  const lineEnd = (p) => { const i = buf.text.indexOf('\n', p - 1); return (i < 0 ? buf.text.length : i) + 1; };
  const num = (x) => (typeof x === 'number' ? x : bad(`wrong-type-argument number-or-marker-p ${show(x, true)}`));
  const str = (x) => (typeof x === 'string' ? x : bad('wrong-type-argument stringp'));
  const edit = (from, to, s) => { buf.text = buf.text.slice(0, from - 1) + s + buf.text.slice(to - 1); };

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
      match = [[found.s, found.e]];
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

  const FUNCS = {
    '+': (...a) => a.reduce((x, y) => num(x) + num(y), 0), '*': (...a) => a.reduce((x, y) => num(x) * num(y), 1),
    '-': (...a) => (a.length === 1 ? -num(a[0]) : a.reduce((x, y) => num(x) - num(y))), '/': (...a) => a.reduce((x, y) => Math.trunc(num(x) / num(y))),
    '1+': (a) => num(a) + 1, '1-': (a) => num(a) - 1,
    '=': (a, b) => num(a) === num(b), '<': (a, b) => num(a) < num(b), '>': (a, b) => num(a) > num(b), '<=': (a, b) => num(a) <= num(b), '>=': (a, b) => num(a) >= num(b), '/=': (a, b) => num(a) !== num(b),
    not: (a) => !truthy(a), null: (a) => !truthy(a), equal: (a, b) => show(a, true) === show(b, true), eq: (a, b) => (isSym(a) && isSym(b) ? a.sym === b.sym : a === b), 'string=': (a, b) => str(a) === str(b),
    cons: (a, b) => (b === null ? [a] : Array.isArray(b) ? [a, ...b] : bad('error Improper lists are not supported')),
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
    funcall: (f, ...a) => callFn(f, a), apply: (f, ...a) => callFn(f, [...a.slice(0, -1), ...(a[a.length - 1] ?? [])]),
    mapcar: (f, l) => (l ?? []).map((x) => callFn(f, [x])), mapconcat: (f, l, sep = '') => (l ?? []).map((x) => str(callFn(f, [x]))).join(sep), identity: (x) => x, ignore: () => null,
    substring: (t, from = 0, to = null) => { const x = str(t); const n = [...x].length; const f = from < 0 ? n + from : from; const e = to === null ? n : to < 0 ? n + to : to; if (f < 0 || e > n || f > e) bad(`args-out-of-range ${show(t, true)} ${from} ${to}`); return [...x].slice(f, e).join(''); },
    'string-match': (re, t, start = 0) => { const r0 = emacsRegexp(str(re), folding()); const r = new RegExp(r0.source, `${r0.flags}d`); r.lastIndex = start ?? 0; const m = r.exec(str(t)); if (!m) { match = null; return null; } match = [[m.index + 1, m.index + 1 + m[0].length], ...m.indices.slice(1).map((g) => (g ? [g[0] + 1, g[1] + 1] : null))]; matchString = t; return m.index; },
    capitalize: (t) => str(t).toLowerCase().replace(/(^|[^\p{L}\p{N}])(\p{L})/gu, (all, p, c) => p + c.toUpperCase()), 'string-to-number': (t) => { const m = /^\s*[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/i.exec(str(t)); return m ? Number(m[0]) : 0; }, 'number-to-string': (n) => String(num(n)),
    'symbol-name': (x) => (isSym(x) ? x.sym : bad(`wrong-type-argument symbolp ${show(x, true)}`)), intern: (t) => ({ sym: str(t) }),
    'string-trim': (t) => str(t).replace(/^[ \t\n\r]+|[ \t\n\r]+$/g, ''), 'string-prefix-p': (p, t) => str(t).startsWith(str(p)), 'string-suffix-p': (p, t) => str(t).endsWith(str(p)), 'string-join': (l, sep = '') => (l ?? []).map(str).join(sep),
    'split-string': (t, sep = null, omit = null) => { const x = str(t); const re = new RegExp(sep === null ? '[ \\f\\t\\n\\r\\v]+' : emacsRegexp(str(sep)).source, 'u'); const parts = x.split(re); const keep = sep === null || truthy(omit) ? parts.filter((p) => p !== '') : parts; return keep; },
    numberp: (x) => typeof x === 'number', stringp: (x) => typeof x === 'string', listp: (x) => x === null || Array.isArray(x), symbolp: (x) => x === null || x === true || isSym(x), consp: (x) => Array.isArray(x) && x.length > 0, zerop: (x) => num(x) === 0,
    cadr: (a) => (Array.isArray(a) ? a[1] ?? null : null), cddr: (a) => (Array.isArray(a) ? a.slice(2) : null), reverse: (a) => [...(a ?? [])].reverse(), append: (...l) => l.flat(), min: (...a) => Math.min(...a.map(num)), max: (...a) => Math.max(...a.map(num)), abs: (a) => Math.abs(num(a)), mod: (a, b) => ((num(a) % num(b)) + num(b)) % num(b), '%': (a, b) => num(a) % num(b),
    'encode-time': (...a) => { const l = a.length === 1 && Array.isArray(a[0]) ? a[0] : a; return Date.UTC(l[5], l[4] - 1, l[3], l[2], l[1], l[0]) / 1000; }, 'current-time': () => Math.floor((typeof now === 'function' ? now() : now).getTime() / 1000),
    'buffer-string': () => buf.text.slice((narrow?.[0] ?? 1) - 1, (narrow?.[1] ?? buf.text.length + 1) - 1), 'narrow-to-region': (x, y) => { narrow = [Math.min(x, y), Math.max(x, y)]; return null; }, widen: () => { narrow = null; return null; },
    error: (f, ...a) => bad(`error ${format(f, a)}`), 'user-error': (f, ...a) => bad(`user-error ${format(f, a)}`), signal: (name, data) => bad(`${sym(name)} ${(data ?? []).map((x) => show(x, false)).join(' ')}`.trim()),
    list: (...a) => a, car: (a) => (a === null ? null : Array.isArray(a) ? a[0] ?? null : bad(`wrong-type-argument listp ${show(a, true)}`)), cdr: (a) => (a === null ? null : Array.isArray(a) ? a.slice(1) : bad(`wrong-type-argument listp ${show(a, true)}`)), nth: (n, a) => a?.[n] ?? null, length: (a) => (typeof a === 'string' || Array.isArray(a) ? a.length : 0),
    concat: (...a) => a.map(str).join(''), format: (f, ...a) => format(f, a), 'regexp-quote': (s) => regexpQuote(str(s)), 'make-string': (n, c) => String.fromCodePoint(num(c)).repeat(num(n)),
    'format-time-string': (f, t = null) => strftime(str(f), t === null ? (typeof now === 'function' ? now() : now) : new Date(num(t) * 1000)), upcase: (s) => str(s).toUpperCase(), downcase: (s) => str(s).toLowerCase(), 'string-empty-p': (s) => str(s) === '',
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
    'looking-at': (p) => { const re0 = emacsRegexp(str(p), folding()); const re = new RegExp(re0.source, `${re0.flags.replace('g', '')}yd`); re.lastIndex = buf.pt - 1; const m = re.exec(buf.text); if (m) { match = [[buf.pt, buf.pt + m[0].length]]; return true; } return null; },
    'match-beginning': (n) => match?.[n]?.[0] ?? null, 'match-end': (n) => match?.[n]?.[1] ?? null,
    'match-string': (n, t = null) => (match?.[n] ? (t !== null ? str(t) : matchString !== null ? matchString : buf.text).slice(match[n][0] - 1, match[n][1] - 1) : null),
    'replace-match': (s, fixed = null, literal = null) => { if (!match) bad('error replace-match called before any match found'); const [a, b] = match[0]; const src = buf.text; const r = truthy(literal) ? str(s) : str(s).replace(/\\(&|\d|\\)/g, (all, c) => (c === '\\' ? '\\' : c === '&' ? src.slice(a - 1, b - 1) : match[+c] ? src.slice(match[+c][0] - 1, match[+c][1] - 1) : '')); edit(a, b, r); buf.pt = a + r.length; match = [[a, a + r.length]]; return null; },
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
    if (fn && fn.lambda) {
      const vars = new Map(); let mode = 'req'; let k = 0;
      for (const p of fn.lambda) { if (p === '&optional' || p === '&rest') { mode = p; continue; } if (mode === '&rest') { vars.set(p, args.slice(k).length ? args.slice(k) : null); k = args.length; } else vars.set(p, args[k++] ?? null); }
      return evalBody(fn.body, { vars, up: fn.env });
    }
    const name = sym(fn);
    if (name === null) return bad(`invalid-function ${show(fn, true)}`);
    if (FUNCS[name]) return FUNCS[name](...args);
    const d = defs.get(name);
    if (d) return callFn({ lambda: d.params, body: d.body.filter((x, i) => !(i === 0 && typeof x === 'string' && d.body.length > 1)), env: null }, args);
    return bad(`void-function ${name}`);
  };
  const errorParts = (e) => { const m = String(e.message); const i = m.indexOf(' '); return i < 0 ? [{ sym: m }] : [{ sym: m.slice(0, i) }, m.slice(i + 1)]; };
  const SPECIAL = {
    quote: (a) => a[0], progn: (a, env) => evalBody(a, env),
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
    function: (a, env) => (Array.isArray(a[0]) && sym(a[0][0]) === 'lambda' ? { lambda: a[0][1].map(sym), body: a[0].slice(2), env } : a[0]),
    dotimes: (a, env) => { const [v, count, result] = a[0]; const n = num(ev(count, env)); for (let i = 0; i < n; i++) evalBody(a.slice(1), { vars: new Map([[sym(v), i]]), up: env }); return result === undefined ? null : ev(result, { vars: new Map([[sym(v), n]]), up: env }); },
    'ignore-errors': (a, env) => { try { return evalBody(a, env); } catch (e) { if (e instanceof ElispError) return null; throw e; } },
    'condition-case': (a, env) => {
      const v = sym(a[0]);
      try { return ev(a[1], env); } catch (e) {
        if (!(e instanceof ElispError)) throw e;
        const parts = errorParts(e);
        for (const h of a.slice(2)) {
          const conds = Array.isArray(h[0]) ? h[0].map(sym) : [sym(h[0])];
          if (conds.includes('t') || conds.includes('error') || conds.includes(parts[0].sym)) return evalBody(h.slice(1), { vars: new Map(v && v !== 'nil' ? [[v, parts]] : []), up: env });
        }
        throw e;
      }
    },
    'save-excursion': (a, env) => { const pt = buf.pt; try { return evalBody(a, env); } finally { buf.pt = Math.min(pt, buf.text.length + 1); } },
    'save-restriction': (a, env) => { const n = narrow; try { return evalBody(a, env); } finally { narrow = n; } }, 'save-match-data': (a, env) => evalBody(a, env),
    defun: (a) => { defs.set(sym(a[0]), { params: a[1].map(sym), body: a.slice(2) }); return a[0]; },
    defvar: (a, env) => { const n = sym(a[0]); if (a.length > 1 && !globals.has(n)) globals.set(n, ev(a[1], env)); return a[0]; },
    'add-to-list': (a, env) => {
      const n = sym(ev(a[0], env)); const el = ev(a[1], env); const append = a[2] === undefined ? null : ev(a[2], env);
      const cur = globals.get(n) ?? null;
      if (cur !== null && !Array.isArray(cur)) bad('wrong-type-argument listp');
      const same = (x) => JSON.stringify(x) === JSON.stringify(el);
      const next = (cur ?? []).some(same) ? cur : truthy(append) ? [...(cur ?? []), el] : [el, ...(cur ?? [])];
      globals.set(n, next);
      return next;
    },
  };
  SPECIAL['setq-default'] = SPECIAL.setq;
  // easy-menu-define SYMBOL MAPS DOC MENU: the menu is kept as data; it is not attached to a keymap
  // Features the app implements load silently; any other feature is reported as not supported
  const FEATURES = new Set(['org', 'org-capture', 'org-agenda', 'org-clock', 'org-table', 'org-element', 'ol', 'cl-lib', 'subr-x', 'seq', 'easymenu']);
  SPECIAL.require = (a, env) => { const f = sym(ev(a[0], env)); if (!FEATURES.has(f)) throw new Error(`void-function ${f === 'transient' ? 'require transient' : `require ${f}`}`); return ev(a[0], env); };
  SPECIAL['easy-menu-define'] = (a, env) => { const n = sym(a[0]); globals.set(n, ev(a[3], env)); return a[0]; };

  function ev(form, env) {
    if (form === null || form === true || typeof form === 'number' || typeof form === 'string') return form;
    if (isSym(form)) {
      const n = form.sym;
      if (n.startsWith(':')) return form;
      if (/^\?.$/u.test(n)) return n.codePointAt(1);
      const e = lookup(n, env);
      if (e) return e.vars.get(n);
      if (globals.has(n)) return globals.get(n);
      if (n === 'nil') return null;
      return bad(`void-variable ${n}`);
    }
    if (form.quote !== undefined) return form.quote;
    if (!Array.isArray(form)) return bad('invalid-function');
    if (Array.isArray(form[0]) && sym(form[0][0]) === 'lambda') return callFn({ lambda: form[0][1].map(sym), body: form[0].slice(2), env }, form.slice(1).map((x) => ev(x, env)));
    const head = sym(form[0]);
    if (head === null) return bad('invalid-function');
    if (++steps > 200000) bad('error Too many steps');
    if (SPECIAL[head]) return SPECIAL[head](form.slice(1), env);
    const args = form.slice(1).map((x) => ev(x, env));
    if (FUNCS[head]) return FUNCS[head](...args);
    const d = defs.get(head);
    if (d) {
      const vars = new Map(); let mode = 'req'; let k = 0;
      for (const p of d.params) { if (p === '&optional' || p === '&rest') { mode = p; continue; } if (mode === '&rest') { vars.set(p, args.slice(k).length ? args.slice(k) : null); k = args.length; } else vars.set(p, args[k++] ?? null); }
      const frame = { vars, up: null };
      return evalBody(d.body.filter((x, i) => !(i === 0 && typeof x === 'string' && d.body.length > 1)), frame);
    }
    return bad(`void-function ${head}`);
  }

  return {
    has: (name) => defs.has(name),
    /** Evaluates one top-level form (setq, defun, add-to-list and the rest) with variables kept between calls. */
    evaluate(form) { steps = 0; return ev(form, null); },
    /** Runs a form in a buffer that find-file may switch; returns its value and the file and point it ended at. May throw NeedFile. */
    run(form) { steps = 0; visiting = null; buf = { text: '', pt: 1 }; match = null; const value = ev(form, null); return { value, file: visiting, point: buf.pt, text: buf.text }; },
    /** The value of a global variable, or undefined when nothing has set it. */
    get: (name) => globals.get(name),
    /** Runs the function NAME (no arguments) in a buffer; returns the new text and where point is, 1-based. */
    call(name, text, pt = 1) {
      if (!defs.has(name)) bad(`void-function ${name}`);
      buf = { text, pt }; match = null; steps = 0;
      evalBody([[{ sym: name }]], null);
      return { text: buf.text, point: buf.pt };
    },
  };
}
