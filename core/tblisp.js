// The Emacs Lisp a '(...) table formula can use: arithmetic and comparison, strings, format, conditionals, and times.
// A small evaluator over core/lisp-read.js; integers are BigInt, floats are numbers, nil is null and t is true.
// A function it does not have is an error, which the table shows as #ERROR.

import { readForms, isSym } from './lisp-read.js';
import { emacsRegexp } from './regexp.js';

class LispError extends Error {}
const bad = (m) => { throw new LispError(m); };

const isInt = (x) => typeof x === 'bigint';
const isNum = (x) => isInt(x) || typeof x === 'number';
const num = (x) => (isInt(x) ? Number(x) : x);
const need = (x) => (isNum(x) ? x : bad('wrong-type-argument number-or-marker-p'));
const str = (x) => (typeof x === 'string' ? x : bad('wrong-type-argument stringp'));
const truthy = (x) => x !== null && x !== false;
const isTime = (x) => x !== null && typeof x === 'object' && !Array.isArray(x) && 'time' in x;

const arith = (op, xs) => {
  xs = xs.map(need);
  if (!xs.length) return op === '*' ? 1n : op === '/' ? bad('wrong-number-of-arguments') : 0n;
  const floats = xs.some((x) => !isInt(x));
  if (!floats) {
    const f = { '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => (b === 0n ? bad('arith-error') : a / b) };
    if (op === '-' && xs.length === 1) return -xs[0];
    if (op === '/' && xs.length === 1) return xs[0] === 0n ? bad('arith-error') : 1n / xs[0];
    return xs.reduce(f[op]);
  }
  const f = { '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b };
  const ns = xs.map(num);
  if (op === '-' && ns.length === 1) return -ns[0];
  if (op === '/' && ns.length === 1) return 1 / ns[0];
  return ns.reduce(f[op]);
};
const compare = (op, xs) => {
  const ns = xs.map((x) => num(need(x)));
  for (let i = 0; i + 1 < ns.length; i++) {
    const [a, b] = [ns[i], ns[i + 1]];
    const t = { '<': a < b, '>': a > b, '<=': a <= b, '>=': a >= b, '=': a === b, '/=': a !== b }[op];
    if (!t) return null;
  }
  return true;
};
/** floor, ceiling, truncate and round, with an optional divisor; round goes to the even neighbor on a tie. */
const divide = (kind, a, b) => {
  need(a);
  if (b !== undefined && b !== null) {
    need(b);
    if (isInt(a) && isInt(b)) {
      if (b === 0n) bad('arith-error');
      const q = a / b; const r = a % b; const neg = (r < 0n) !== (b < 0n);
      if (kind === 'truncate' || r === 0n) return q;
      if (kind === 'floor') return neg ? q - 1n : q;
      if (kind === 'ceiling') return neg ? q : q + 1n;
      const twice = (r < 0n ? -r : r) * 2n; const babs = b < 0n ? -b : b;
      const away = twice > babs || (twice === babs && q % 2n !== 0n);
      return away ? (neg ? q - 1n : q + 1n) : q;
    }
    if (num(b) === 0) bad('arith-error');
    a = num(a) / num(b);
  }
  const v = num(a);
  if (!Number.isFinite(v)) bad('overflow-error');
  const r = kind === 'floor' ? Math.floor(v) : kind === 'ceiling' ? Math.ceil(v) : kind === 'truncate' ? Math.trunc(v) : (Math.abs(v % 1) === 0.5 ? 2 * Math.round(v / 2) : Math.round(v));
  return BigInt(r);
};

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** A time (seconds since 1970) from the text of a date: 2026-11-26, 2026-11-26 13:45[:10], with or without <> and a day name. Local time. */
function dateToTime(s) {
  const m = /^\s*[<[]?(\d{4})-(\d{1,2})-(\d{1,2})(?:\s+[A-Za-z]+\.?)?(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?[>\]]?\s*$/.exec(s);
  if (!m) bad('error Invalid date');
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0), Number(m[6] ?? 0));
  return { time: Math.floor(d.getTime() / 1000) };
}
/** The seconds of a time value: a date-to-time result, an integer or a float. */
const secondsOf = (t) => (isTime(t) ? t.time : num(need(t)));
/** What time-add and time-subtract give: whole seconds are an integer, as Emacs prints them; a fraction stays a float. */
const timeNumber = (v) => (Number.isInteger(v) ? BigInt(v) : v);

/** C's %g: precision p, the exponent form for an exponent below -4 or at least p, trailing zeros dropped unless kept. */
function gfmt(x, p, keep = false) {
  if (p === 0) p = 1;
  if (x === 0) return Object.is(x, -0) ? '-0' : '0';
  const [m0, e0] = x.toExponential(p - 1).split('e');
  const exp = Number(e0);
  if (exp < -4 || exp >= p) {
    const m = keep || !m0.includes('.') ? m0 : m0.replace(/\.?0+$/, '');
    return `${m}e${exp < 0 ? '-' : '+'}${String(Math.abs(exp)).padStart(2, '0')}`;
  }
  const f = x.toFixed(Math.max(0, p - 1 - exp));
  return keep || !f.includes('.') ? f : f.replace(/\.?0+$/, '');
}
/** C's %.Nf: toFixed rounds a tie up, where printf goes to the even digit. */
function ffmt(x, prec) {
  const s = x.toFixed(prec);
  const a = Math.abs(x);
  if (prec > 70 || a >= 1e21) return s;
  const long = a.toFixed(prec + 30);
  if (/^50*$/.test(long.slice(long.length - 30)) && !/[13579]$/.test(long.slice(0, long.length - 30).replace('.', ''))) return (x < 0 ? '-' : '') + long.slice(0, long.length - 30).replace(/\.$/, '');
  return s;
}
/** How Lisp prints a float: the shortest %g from 15 digits that reads back, with .0 if it would look like an integer. */
function floatText(x) {
  if (Number.isNaN(x)) return '-0.0e+NaN';
  if (!Number.isFinite(x)) return x < 0 ? '-1.0e+INF' : '1.0e+INF';
  if (x === 0) return Object.is(x, -0) ? '-0.0' : '0.0';
  let s;
  for (let p = 15; p <= 17; p++) { s = gfmt(x, p); if (Number(s) === x) break; }
  return /[.e]/.test(s) ? s : `${s}.0`;
}

/** The text princ (quote false) or prin1 (quote true) gives for a value; a list is printed in parentheses. */
function printed(x, quote) {
  if (x === null) return 'nil';
  if (x === true) return 't';
  if (isInt(x)) return x.toString();
  if (typeof x === 'number') return floatText(x);
  if (typeof x === 'string') return quote ? `"${x.replace(/["\\]/g, '\\$&')}"` : x;
  if (isSym(x)) return x.sym;
  if (Array.isArray(x)) return `(${x.map((e) => printed(e, quote)).join(' ')})`;
  return bad('a value that has no printed form');
}

/** The conversions of format; the width, flags and precision apply to the text each one makes. */
function format(fmt, args) {
  let i = 0;
  return str(fmt).replace(/%([-+ 0#]*)(\d*)(?:\.(\d+))?([\s\S]?)/gu, (all, fl, width, precision, conv) => {
    if (!'sSdfxXoecg%'.includes(conv) || conv === '') bad('error Invalid format operation');
    if (conv === '%') return '%';
    if (i >= args.length) bad('error Not enough arguments for format string');
    const a = args[i++];
    const prec = precision === undefined ? undefined : Number(precision);
    let body;
    if (conv === 's' || conv === 'S') { body = printed(a, conv === 'S'); if (prec !== undefined && conv === 's') body = [...body].slice(0, prec).join(''); }
    else if (conv === 'd') body = String(isInt(a) ? a : BigInt(Math.trunc(num(need(a)))));
    else if (conv === 'f') body = ffmt(num(need(a)), prec ?? 6);
    else if (conv === 'e') body = num(need(a)).toExponential(prec ?? 6).replace(/e([-+])(\d)$/, 'e$10$2');
    else if (conv === 'g') body = gfmt(num(need(a)), prec ?? 6);
    else if (conv === 'c') body = String.fromCodePoint(Number(a));
    else { const n = BigInt(Math.trunc(num(need(a)))); body = (n < 0n ? -n : n).toString(conv === 'o' ? 8 : 16); if (conv === 'X') body = body.toUpperCase(); if (n < 0n) body = `-${body}`; }
    if (fl.includes('+') && !body.startsWith('-') && 'dfeg'.includes(conv)) body = `+${body}`;
    else if (fl.includes(' ') && !body.startsWith('-') && 'dfeg'.includes(conv)) body = ` ${body}`;
    const w = Number(width || 0);
    if (body.length < w) body = fl.includes('-') ? body.padEnd(w) : fl.includes('0') && !'sSc'.includes(conv) ? (/^[-+ ]/.test(body) ? body[0] + body.slice(1).padStart(w - 1, '0') : body.padStart(w, '0')) : body.padStart(w);
    return body;
  });
}

/** format-time-string: the conversions of strftime with the flags - _ 0 ^ #, a width, and %N with its digits. */
function formatTime(fmt, t, utc) {
  const exact = t === null ? Date.now() / 1000 : secondsOf(t);
  const secs = Math.floor(exact);
  const frac = exact - secs;
  const d = new Date(secs * 1000);
  const g = utc ? { y: d.getUTCFullYear(), mo: d.getUTCMonth(), day: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds(), wd: d.getUTCDay() }
    : { y: d.getFullYear(), mo: d.getMonth(), day: d.getDate(), h: d.getHours(), mi: d.getMinutes(), s: d.getSeconds(), wd: d.getDay() };
  const yday = Math.round((Date.UTC(g.y, g.mo, g.day) - Date.UTC(g.y, 0, 1)) / 86400000) + 1;
  const week = (first) => Math.floor((yday - 1 + 7 - ((g.wd - first + 7) % 7)) / 7);
  const offset = utc ? 0 : -d.getTimezoneOffset();
  // The ISO 8601 week: the week with the year's first Thursday is week 1.
  const thursday = new Date(Date.UTC(g.y, g.mo, g.day + 3 - ((g.wd + 6) % 7)));
  const isoYear = thursday.getUTCFullYear();
  const isoWeek = Math.floor((Date.UTC(isoYear, thursday.getUTCMonth(), thursday.getUTCDate()) - Date.UTC(isoYear, 0, 1)) / 86400000 / 7) + 1;
  const zone = utc ? 'UTC' : (new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(d).find((p) => p.type === 'timeZoneName')?.value ?? '');
  // [text, number-pad-character, number-width]
  const num2 = (n, ch = '0', w = 2) => [String(n), ch, w];
  const out = {
    Y: num2(g.y, '0', 1), C: num2(Math.floor(g.y / 100)), y: num2(g.y % 100), G: num2(isoYear, '0', 1), m: num2(g.mo + 1), d: num2(g.day), e: num2(g.day, ' '),
    H: num2(g.h), k: num2(g.h, ' '), I: num2(g.h % 12 || 12), l: num2(g.h % 12 || 12, ' '), M: num2(g.mi), S: num2(g.s), j: num2(yday, '0', 3),
    u: num2(g.wd || 7, '0', 1), w: num2(g.wd, '0', 1), U: num2(week(0)), W: num2(week(1)), V: num2(isoWeek), s: num2(secs, '0', 1),
    a: [DAYS[g.wd].slice(0, 3)], A: [DAYS[g.wd]], b: [MONTHS[g.mo].slice(0, 3)], B: [MONTHS[g.mo]], h: [MONTHS[g.mo].slice(0, 3)], p: [g.h < 12 ? 'AM' : 'PM'], P: [g.h < 12 ? 'am' : 'pm'],
    Z: [zone], '%': ['%'], n: ['\n'], t: ['\t'],
  };
  const two = (n) => String(n).padStart(2, '0');
  const comp = {
    F: `${g.y}-${two(g.mo + 1)}-${two(g.day)}`, T: `${two(g.h)}:${two(g.mi)}:${two(g.s)}`, R: `${two(g.h)}:${two(g.mi)}`,
    z: `${offset < 0 ? '-' : '+'}${two(Math.floor(Math.abs(offset) / 60))}${two(Math.abs(offset) % 60)}`,
  };
  return str(fmt).replace(/%([-_0^#]*)(\d*)([A-Za-z%])/g, (all, fl, width, c) => {
    if (c === 'N') return String(Math.floor(frac * 1e9)).padStart(9, '0').slice(0, width ? Number(width) : 9).padEnd(width ? Number(width) : 9, '0');
    let text; let ch = ' '; let w = 0;
    if (c in comp) text = comp[c];
    else if (c in out) { [text, ch = ' ', w = 0] = out[c]; if (out[c][1] !== undefined) ch = out[c][1]; } else return all;
    if (out[c] && out[c][1] === undefined) { ch = ' '; w = 0; }
    if (fl.includes('^')) text = text.toUpperCase();
    if (fl.includes('#')) text = text === text.toUpperCase() ? text.toLowerCase() : text.toUpperCase();
    if (fl.includes('-')) return text;
    const pad = fl.includes('_') ? ' ' : fl.includes('0') ? '0' : ch;
    return text.padStart(width ? Number(width) : w, pad);
  });
}

/** How Lisp prints a value, as a table cell shows it; a list has no cell form. */
export function print(x) {
  if (Array.isArray(x)) return bad('a value a field cannot show');
  return printed(x, false);
}

const toNumber = (s, base) => {
  if (base !== undefined && base !== null) { const b = Number(base); const m = new RegExp(`^\\s*([-+]?[0-9a-z]+)`, 'i').exec(s); if (!m) return 0n; let digits = ''; for (const c of m[1].replace(/^[-+]/, '')) { if (parseInt(c, 36) >= b) break; digits += c; } if (!digits) return 0n; let n = 0n; for (const c of digits) n = n * BigInt(b) + BigInt(parseInt(c, 36)); return m[1][0] === '-' ? -n : n; }
  const m = /^\s*([-+]?(?:\d+\.\d+|\d+|\.\d+)(?:e[-+]?\d+)?)\.?/i.exec(s);
  if (!m) return 0n;
  return /[.e]/i.test(m[1]) ? Number(m[1]) : BigInt(m[1]);
};

/** capitalize: each word starts with a capital and goes on in lower case; letters, digits and the apostrophe make a word. */
const capitalize = (s) => { let inWord = false; let out = ''; for (const c of str(s)) { const w = /[\p{L}\p{N}']/u.test(c); out += w ? (inWord ? c.toLowerCase() : c.toUpperCase()) : c; inWord = w; } return out; };
const trimWith = (s, left = '[ \t\n\r]+', right = '[ \t\n\r]+') => {
  let t = str(s);
  const l = new RegExp(`^(?:${emacsRegexp(str(left), false).source})`, 'u').exec(t);
  if (l) t = t.slice(l[0].length);
  const r = new RegExp(`(?:${emacsRegexp(str(right), false).source})$`, 'u').exec(t);
  return r ? t.slice(0, r.index) : t;
};
const equal = (a, b) => (Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => equal(x, b[i])) : isSym(a) && isSym(b) ? a.sym === b.sym : a === b);
const name = (x) => (isSym(x) ? x.sym : str(x));
const listOf = (x) => (x === null ? [] : Array.isArray(x) ? x : bad('wrong-type-argument listp'));
const lst = (a) => (a.length ? a : null);
const midnight = (t) => { const d = new Date(secondsOf(t) * 1000); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); };

const FUNCS = {
  __proto__: null, // a name every object has, such as constructor, is no function
  '+': (a) => arith('+', a), '-': (a) => arith('-', a), '*': (a) => arith('*', a), '/': (a) => arith('/', a),
  '<': (a) => compare('<', a), '>': (a) => compare('>', a), '<=': (a) => compare('<=', a), '>=': (a) => compare('>=', a), '=': (a) => compare('=', a), '/=': (a) => compare('/=', a),
  '1+': ([a]) => arith('+', [a, 1n]), '1-': ([a]) => arith('-', [a, 1n]),
  mod: ([a, b]) => (isInt(a) && isInt(b) ? (b === 0n ? bad('arith-error') : ((a % b) + b) % b) : num(a) - num(b) * Math.floor(num(a) / num(b))),
  '%': ([a, b]) => (isInt(a) && isInt(b) ? (b === 0n ? bad('arith-error') : a % b) : bad('wrong-type-argument integer-or-marker-p')),
  abs: ([a]) => (isInt(need(a)) ? (a < 0n ? -a : a) : Math.abs(a)),
  max: (a) => a.map(need).reduce((p, c) => (num(c) > num(p) ? c : p)), min: (a) => a.map(need).reduce((p, c) => (num(c) < num(p) ? c : p)),
  floor: ([a, b]) => divide('floor', a, b), ceiling: ([a, b]) => divide('ceiling', a, b), truncate: ([a, b]) => divide('truncate', a, b), round: ([a, b]) => divide('round', a, b),
  float: ([a]) => num(need(a)), sqrt: ([a]) => Math.sqrt(num(need(a))), expt: ([a, b]) => (isInt(a) && isInt(b) && b >= 0n ? a ** b : num(a) ** num(b)),
  concat: (a) => a.map((x) => (x === null ? '' : str(x))).join(''), upcase: ([s]) => str(s).toUpperCase(), downcase: ([s]) => str(s).toLowerCase(), capitalize: ([s]) => capitalize(s),
  length: ([s]) => BigInt(typeof s === 'string' ? [...s].length : Array.isArray(s) ? s.length : s === null ? 0 : bad('wrong-type-argument sequencep')),
  substring: ([s, from, to]) => {
    const cs = [...str(s)]; const n = cs.length;
    let f = Number(from ?? 0n); let t = to === undefined || to === null ? n : Number(to);
    if (f < 0) f += n;
    if (t < 0) t += n;
    if (f < 0 || t > n || f > t) bad('args-out-of-range');
    return cs.slice(f, t).join('');
  },
  'string-to-number': ([s, base]) => toNumber(str(s), base), 'number-to-string': ([n]) => print(need(n)), 'string-trim': ([s, l, r]) => trimWith(s, l ?? undefined, r ?? undefined),
  'string=': ([a, b]) => name(a) === name(b) || null, equal: ([a, b]) => equal(a, b) || null,
  'string-prefix-p': ([p, s, fold]) => (truthy(fold ?? null) ? str(s).toLowerCase().startsWith(str(p).toLowerCase()) : str(s).startsWith(str(p))) || null,
  identity: ([a]) => a, list: (a) => lst(a), format: ([f, ...a]) => format(f, a), not: ([a]) => (truthy(a) ? null : true), null: ([a]) => (a === null ? true : null),
  'type-of': (args) => { if (args.length !== 1) bad('wrong-number-of-arguments'); const [a] = args; return { sym: a === null ? 'symbol' : a === true ? 'symbol' : isInt(a) ? 'integer' : typeof a === 'number' ? 'float' : typeof a === 'string' ? 'string' : isSym(a) ? 'symbol' : Array.isArray(a) ? 'cons' : 'function' }; },
  car: ([a]) => listOf(a)[0] ?? null, cdr: ([a]) => lst(listOf(a).slice(1)), nth: ([n, a]) => listOf(a)[Number(n)] ?? null,
  apply: ([f, ...a]) => callFn(f, [...a.slice(0, -1), ...listOf(a.at(-1))]), funcall: ([f, ...a]) => callFn(f, a), mapcar: ([f, a]) => lst(listOf(a).map((x) => callFn(f, [x]))),
  'date-to-time': ([s]) => dateToTime(str(s)), 'time-add': ([a, b]) => timeNumber(secondsOf(a) + secondsOf(b)), 'time-subtract': ([a, b]) => timeNumber(secondsOf(a) - secondsOf(b)),
  'time-less-p': ([a, b]) => secondsOf(a) < secondsOf(b) || null, 'time-equal-p': ([a, b]) => secondsOf(a) === secondsOf(b) || null,
  'float-time': ([t]) => (t === undefined || t === null ? Date.now() / 1000 : Number(secondsOf(t))), 'current-time': () => ({ time: Math.floor(Date.now() / 1000) }),
  'format-time-string': ([f, t, utc]) => formatTime(f, t ?? null, truthy(utc ?? null)),
  'org-time-string-to-time': ([s]) => dateToTime(str(s)), 'time-to-days': ([t]) => BigInt(midnight(t) + 719163),
  'days-between': ([a, b]) => BigInt(midnight(dateToTime(str(a))) - midnight(dateToTime(str(b)))),
};

const scope = (parent) => ({ vars: new Map(), parent });
const find = (env, n) => { for (let e = env; e; e = e.parent) if (e.vars.has(n)) return e; return null; };

function callFn(f, args) {
  if (isSym(f)) { const fn = FUNCS[f.sym]; return fn ? fn(args) : bad(`void-function ${f.sym}`); }
  if (f && !Array.isArray(f) && f.lambda) {
    const sc = scope(f.env);
    f.lambda.forEach((p, i) => sc.vars.set(p.sym, args[i] ?? null));
    return f.body.reduce((_, b) => evalForm(b, sc), null);
  }
  return bad('invalid-function');
}

/** Data written with a quote: a symbol stays a symbol, a list stays a list, and an empty list is nil. */
const quoted = (q) => (q === null || (Array.isArray(q) && !q.length) ? null : q);

function evalForm(x, env) {
  if (typeof x === 'bigint' || typeof x === 'number' || typeof x === 'string' || x === true || x === null) return x;
  if (x === false) return null;
  if (isSym(x)) {
    if (x.sym === 'nil') return null;
    if (x.sym === 't') return true;
    const e = find(env, x.sym);
    return e ? e.vars.get(x.sym) : bad(`void-variable ${x.sym}`);
  }
  if (x && !Array.isArray(x) && 'quote' in x) return quoted(x.quote);
  if (!Array.isArray(x)) return bad('invalid form');
  if (!x.length) return null;
  const head = x[0];
  if (!isSym(head)) return bad('invalid-function');
  const body = (forms, e) => forms.reduce((_, f) => evalForm(f, e), null);
  switch (head.sym) {
    case 'quote': return quoted(x[1] ?? null);
    case 'function': return x[1] && x[1].quote !== undefined ? x[1].quote : evalForm(x[1], env);
    case 'lambda': return { lambda: x[1] ?? [], body: x.slice(2), env };
    case 'if': if (x.length < 3) return bad('wrong-number-of-arguments'); return truthy(evalForm(x[1], env)) ? evalForm(x[2], env) : body(x.slice(3), env);
    case 'when': return truthy(evalForm(x[1], env)) ? body(x.slice(2), env) : null;
    case 'unless': return truthy(evalForm(x[1], env)) ? null : body(x.slice(2), env);
    case 'progn': return body(x.slice(1), env);
    case 'prog1': { const v = evalForm(x[1], env); body(x.slice(2), env); return v; }
    case 'and': { let v = true; for (const f of x.slice(1)) { v = evalForm(f, env); if (!truthy(v)) return null; } return v; }
    case 'or': { for (const f of x.slice(1)) { const v = evalForm(f, env); if (truthy(v)) return v; } return null; }
    case 'cond': { for (const clause of x.slice(1)) { const v = evalForm(clause[0], env); if (truthy(v)) return clause.length > 1 ? body(clause.slice(1), env) : v; } return null; }
    case 'let': case 'let*': {
      const inner = scope(env);
      for (const b of x[1] ?? []) { const at = x[0].sym === 'let*' ? inner : env; if (Array.isArray(b)) inner.vars.set(b[0].sym, evalForm(b[1], at)); else inner.vars.set(b.sym, null); }
      return body(x.slice(2), inner);
    }
    case 'setq': { let v = null; for (let i = 1; i < x.length; i += 2) { v = evalForm(x[i + 1], env); (find(env, x[i].sym) ?? { vars: env.vars }).vars.set(x[i].sym, v); } return v; }
    default: {
      const f = FUNCS[head.sym];
      if (!f) return bad(`void-function ${head.sym}`);
      return f(x.slice(1).map((a) => evalForm(a, env)));
    }
  }
}

/** Evaluates the text of a Lisp form and returns the text a field shows. Throws on an error. */
export function evalLisp(src) {
  const forms = readForms(src, { integers: true });
  if (forms.length !== 1) bad('one form expected');
  return print(evalForm(forms[0], scope(null)));
}
