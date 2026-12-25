// The data and functions of the interpreter's Lisp that do not touch a buffer: how values print, conses and vectors, lists, sequences,
// strings, numbers and hash tables. elisp.js adds the forms that need its environment and the buffer functions.
// Written from the Emacs Lisp manual's descriptions and checked against Emacs 30.1 results; no Emacs source was read.

import { isSym } from './lisp-read.js';
import { emacsRegexp } from './regexp.js';
import { Flo, made, isFlo, isInt, isNum, dbl, norm, arith, divide, remainder, modulo, compare, rounding, numberText, parseNumber, gText, fixedText, ArithError, ElispError } from './lisp-num.js';

export { ElispError };
/** An improper cons: a first element and a rest that is not a list. */
export class Pair { constructor(car, cdr) { this.car = car; this.cdr = cdr; } }
export class HashTable { constructor(test) { this.test = test; this.map = new Map(); } }

const sym = (x) => (isSym(x) ? x.sym : null);
const isVec = (x) => Array.isArray(x) && x.vector === true;
const isList = (x) => x === null || (Array.isArray(x) && !x.vector);
export const truthy = (x) => x !== null && x !== undefined && x !== false && !(Array.isArray(x) && !x.vector && x.length === 0);
const vec = (a) => { a.vector = true; return a; };
const nilIf = (a) => (a.length ? a : null);

/** How a value prints: `quote` gives prin1 (strings in quotes), otherwise princ. */
export function show(x, quote = true) {
  if (x === null || x === false) return 'nil';
  if (x === true) return 't';
  if (typeof x === 'string') return quote ? `"${x.replace(/[\\"]/g, (c) => `\\${c}`)}"` : x;
  if (isNum(x)) return numberText(x);
  if (isSym(x)) return x.sym;
  if (x instanceof Pair) { const parts = [show(x.car, quote)]; let r = x.cdr; while (r instanceof Pair) { parts.push(show(r.car, quote)); r = r.cdr; } return `(${parts.join(' ')}${r === null ? '' : ` . ${show(r, quote)}`})`; }
  if (isVec(x)) return `[${x.map((y) => show(y, quote)).join(' ')}]`;
  if (Array.isArray(x) && x.length === 0 && x.tail === undefined) return 'nil';
  if (Array.isArray(x)) {
    const mark = x.length === 2 && isSym(x[0]) ? QUOTES[x[0].sym] : undefined;
    if (mark !== undefined && x.tail === undefined) return mark + show(x[1], quote);
    return `(${x.map((y) => show(y, quote)).join(' ')})`;
  }
  if (x instanceof HashTable) return showTable(x, quote);
  if (x && x.buffer !== undefined) return `#<buffer ${x.buffer}>`;
  if (x && x.quote !== undefined) return `'${show(x.quote, quote)}`;
  if (x && x.subr) return `#<subr ${x.subr}>`;
  if (x && x.native) return '#<function>';
  if (x && x.lambda) return showClosure(x, quote);
  if (x && x.struct) return `#s(${x.struct}${x.values.map((v) => ` ${show(v, quote)}`).join('')})`;
  return String(x);
}
const QUOTES = { quote: "'", function: "#'", '`': '`', ',': ',', ',@': ',@' };
function showTable(h, quote) {
  const data = [...h.map.values()].map(([k, v]) => `${show(k, quote)} ${show(v, quote)}`).join(' ');
  return `#s(hash-table${h.test === 'eql' ? '' : ` test ${h.test}`}${data ? ` data (${data})` : ''})`;
}
/** A lambda prints as an interpreted closure: its parameters, its body and the lexical variables it captured. */
function showClosure(fn, quote) {
  const params = fn.bind ? null : fn.lambda.map((n) => ({ sym: n }));
  const used = new Set();
  const walk = (f) => { if (isSym(f)) used.add(f.sym); else if (Array.isArray(f)) { if (isSym(f[0]) && f[0].sym === 'quote') return; f.forEach(walk); if (f.tail !== undefined) walk(f.tail); } };
  fn.body.forEach(walk);
  for (const p of fn.lambda) used.delete(p);
  const captured = [];
  for (let e = fn.env; e; e = e.up) for (const [k, v] of e.vars) if (used.has(k) && !captured.some((c) => c[0] === k)) captured.push([k, v]);
  const env = captured.length ? `(${captured.map(([k, v]) => show(cons({ sym: k }, v), quote)).join(' ')})` : '(t)';
  const body = `(${fn.body.map((f) => show(datum(f), quote)).join(' ')})`;
  const doc = fn.doc !== undefined ? ` nil ${show(fn.doc, true)}` : '';
  return `#[${params === null ? '(&rest args)' : show(params.length ? params : null, quote)} ${body} ${env}${doc}]`;
}

/** Signals an error as Emacs does: a condition name and its data; the message reads "condition data...". */
export function fail(cond, ...data) {
  const e = new ElispError(cond === 'error' || cond === 'user-error' ? `${cond} ${show(data[0], false)}` : [cond, ...data.map((d) => show(d, true))].join(' '));
  e.cond = cond; e.data = data;
  throw e;
}
const wrongType = (pred, x) => fail('wrong-type-argument', { sym: pred }, x);

/** The message `error-message-string` gives for a signaled error. */
export function errorMessage(e) {
  if (e instanceof ArithError) return 'Arithmetic error';
  let cond = e.cond; let data = e.data;
  if (cond === undefined) { const m = String(e.message); const i = m.indexOf(' '); cond = i < 0 ? m : m.slice(0, i); data = i < 0 ? [] : [m.slice(i + 1)]; if (cond === 'error' || cond === 'user-error') return data[0] ?? ''; }
  const d = (data ?? []).map((x) => show(x, true));
  if (cond === 'error' || cond === 'user-error') return data?.length ? show(data[0], false) + (data.length > 1 ? `: ${data.slice(1).map((x) => show(x, true)).join(', ')}` : '') : '';
  const table = { 'wrong-type-argument': 'Wrong type argument', 'args-out-of-range': 'Args out of range', 'wrong-number-of-arguments': 'Wrong number of arguments', 'void-function': 'Symbol’s function definition is void',
    'void-variable': 'Symbol’s value as variable is void', 'arith-error': 'Arithmetic error', 'no-catch': 'No catch for tag', 'search-failed': 'Search failed', 'end-of-file': 'End of file during parsing',
    'excessive-lisp-nesting': 'Lisp nesting exceeds ‘max-lisp-eval-depth’', 'cl-assertion-failed': 'Assertion failed', 'overflow-error': 'Arithmetic overflow error', 'invalid-function': 'Invalid function', 'setting-constant': 'Attempt to set a constant symbol' };
  if (table[cond] === undefined && cond !== 'error' && cond !== 'user-error') return `peculiar error${d.length ? `: ${d.join(', ')}` : ''}`;
  const label = table[cond];
  return d.length ? `${label}: ${d.join(', ')}` : label;
}

// ---- equality and sequences -----------------------------------------------------------------------------------------------------------------
export function equal(a, b) {
  if (a === b) return true;
  if (isFlo(a) && isFlo(b)) return a.f === b.f || (Number.isNaN(a.f) && Number.isNaN(b.f));
  if (isInt(a) && isInt(b)) return BigInt(a) === BigInt(b);
  if (isSym(a) && isSym(b)) return a.sym === b.sym;
  if (a instanceof Pair && b instanceof Pair) return equal(a.car, b.car) && equal(a.cdr, b.cdr);
  if (Array.isArray(a) && Array.isArray(b)) return !!a.vector === !!b.vector && a.length === b.length && a.every((x, i) => equal(x, b[i]));
  return false;
}
export const eql = (a, b) => (isNum(a) && isNum(b) ? isFlo(a) === isFlo(b) && equal(a, b) : eq(a, b));
export const eq = (a, b) => (isSym(a) && isSym(b) ? a.sym === b.sym : isInt(a) && isInt(b) ? BigInt(a) === BigInt(b) : a === b);

const chars = (s) => [...s].map((c) => c.codePointAt(0));
/** The elements of a list, vector or string (nil is empty). */
function items(x) {
  if (x === null) return [];
  if (typeof x === 'string') return chars(x);
  if (Array.isArray(x)) return x;
  if (x instanceof Pair) return wrongType('listp', x);
  return wrongType('sequencep', x);
}
const listItems = (x) => (x === null || (Array.isArray(x) && !x.vector) ? x ?? [] : wrongType('listp', x));
const intArg = (x) => (isInt(x) ? Number(x) : wrongType('integerp', x));
const numArg = (x) => (isNum(x) ? x : wrongType('number-or-marker-p', x));
/** A string, or a symbol, which counts as its name: nil is "nil". */
const nameArg = (x) => (x === null ? 'nil' : x === true ? 't' : isSym(x) ? x.sym : strArg(x));
const strArg = (x) => (typeof x === 'string' ? x : wrongType('stringp', x));
const fromSeqLike = (like, a) => (isVec(like) ? vec(a) : typeof like === 'string' ? String.fromCodePoint(...a) : nilIf(a));

/** cons: a list stays a list; anything else makes an improper pair. */
export const cons = (a, b) => (b === null ? [a] : Array.isArray(b) && !b.vector ? [a, ...b] : new Pair(a, b));
export const car = (x) => (x === null ? null : x instanceof Pair ? x.car : isList(x) ? x[0] : wrongType('listp', x));
export const cdr = (x) => (x === null ? null : x instanceof Pair ? x.cdr : isList(x) ? nilIf(x.slice(1)) : wrongType('listp', x));

/** Reader data into runtime values: a dotted tail becomes a Pair and a whole-valued float stays a float. */
export function datum(x) {
  if (Array.isArray(x)) {
    const a = x.map(datum); if (x.vector) a.vector = true;
    if (x.tail !== undefined) { let r = datum(x.tail); for (let i = a.length - 1; i >= 0; i--) r = cons(a[i], r); return r; }
    return a;
  }
  if (typeof x === 'number' && !Number.isInteger(x)) return new Flo(x);
  if (typeof x === 'bigint') return norm(x);
  if (x && x.quote !== undefined) return [{ sym: 'quote' }, datum(x.quote)];
  return x;
}

// ---- format ------------------------------------------------------------------------------------------------------------------------------------
const exponent = (v, d) => v.toExponential(d).replace(/e([+-])(\d)$/, 'e$10$2');
/** format: %s %S %d %o %x %X %c %e %f %g and %% with the - + space 0 flags, a width and a precision. */
export function format(fmt, args) {
  if (typeof fmt !== 'string') wrongType('stringp', fmt);
  let n = 0;
  return fmt.replace(/%(\d+\$)?([-+ 0#]*)(\d*)(?:\.(\d+))?([sSdoxXcefg%])/g, (all, field, flags, width, prec, c) => {
    if (c === '%') return '%';
    if (field) n = Number.parseInt(field, 10) - 1;
    if (n >= args.length) fail('error', 'Not enough arguments for format string');
    const a = args[n++];
    const numeric = 'doxXefg'.includes(c);
    let s;
    if (c === 's') s = a && a.buffer !== undefined ? a.buffer : show(a, false);
    else if (c === 'S') s = show(a, true);
    else if (c === 'c') s = isInt(a) ? String.fromCodePoint(Number(a)) : fail('error', 'Format specifier doesn’t match argument type');
    else {
      if (!isNum(a)) fail('error', 'Format specifier doesn’t match argument type');
      const v = dbl(a); const mag = Math.abs(v);
      if (c === 'd') s = isInt(a) ? (BigInt(a) < 0n ? -BigInt(a) : BigInt(a)).toString() : String(Math.trunc(mag));
      else if (c === 'o' || c === 'x' || c === 'X') {
        const k = isInt(a) ? (BigInt(a) < 0n ? -BigInt(a) : BigInt(a)) : BigInt(Math.trunc(mag));
        s = k.toString(c === 'o' ? 8 : 16); if (c === 'X') s = s.toUpperCase();
        if (flags.includes('#') && k !== 0n) s = (c === 'o' ? '0' : c === 'x' ? '0x' : '0X') + s;
      } else if (c === 'e') s = exponent(mag, prec === undefined ? 6 : +prec);
      else if (c === 'f') s = fixedText(mag, prec === undefined ? 6 : +prec);
      else s = gText(mag, prec === undefined ? 6 : Math.max(1, +prec));
      const sign = (v < 0 || Object.is(v, -0)) && !('dox'.includes(c) && /^0*$/.test(s)) ? '-' : flags.includes('+') ? '+' : flags.includes(' ') ? ' ' : '';
      const w = Number(width) || 0;
      if (flags.includes('0') && !flags.includes('-')) s = sign + s.padStart(Math.max(0, w - sign.length), '0');
      else s = sign + s;
    }
    if (!numeric && prec !== undefined && c !== 'c') s = s.slice(0, +prec);
    const w = Number(width) || 0;
    return flags.includes('-') ? s.padEnd(w) : s.padStart(w);
  });
}

const upcaseFirst = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const capitalize = (t) => t.toLowerCase().replace(/(^|[^\p{L}\p{N}])(\p{L})/gu, (all, p, c) => p + c.toUpperCase());

/**
 * The functions. `callFn(f, args)` calls a Lisp function value.
 * @param {{ callFn: (f: any, args: any[]) => any, folding: () => boolean }} env
 */
export function makeLib({ callFn, folding }) {
  const call1 = (f, ...a) => callFn(f, a);
  const pred = (f) => (x) => truthy(call1(f, x));
  const testFn = (f) => (f == null || f === false ? equal : (a, b) => truthy(call1(f, a, b)));
  const lt = (a, b) => (isNum(a) && isNum(b) ? compare(a, b) === -1 : typeof a === 'string' && typeof b === 'string' ? a < b : wrongType('number-or-marker-p', b));
  const sortArr = (arr, f) => {
    const less = f === undefined || f === null ? lt : (a, b) => truthy(call1(f, a, b));
    return [...arr].sort((a, b) => (less(a, b) ? -1 : less(b, a) ? 1 : 0));
  };
  const reMatchAll = (re, s) => { const g = new RegExp(re.source, `${re.flags.replace(/[gd]/g, '')}gd`); const out = []; let m; while ((m = g.exec(s))) { out.push(m); if (m[0] === '') g.lastIndex++; } return out; };

  const cmp = (test) => (...a) => {
    a.forEach(numArg);
    for (let i = 0; i + 1 < a.length; i++) { const c = compare(a[i], a[i + 1]); if (!test(c)) return false; }
    return true;
  };
  const trig = (f, fresh = true) => (x) => (fresh ? made(f(dbl(numArg(x))), dbl(x)) : new Flo(f(dbl(numArg(x)))));
  const rounder = (kind) => (a, b) => rounding(kind, numArg(a), b);
  const floatRounder = (kind) => (a) => new Flo(dbl(numArg(a)) === Infinity ? Infinity : dbl(rounding(kind, a)));
  const trimRe = (re, anchor) => new RegExp(anchor === 'l' ? `^(?:${emacsRegexp(re).source})` : `(?:${emacsRegexp(re).source})$`);
  const caseOf = (f) => (x) => (typeof x === 'string' ? f(x) : isInt(x) ? f(String.fromCodePoint(Number(x))).codePointAt(0) : wrongType('char-or-string-p', x));

  const seqOf = (x) => items(x);
  const memGeneric = (test) => (el, l) => { const a = listItems(l); const i = a.findIndex((y) => test(el, y)); return i < 0 ? null : nilIf(a.slice(i)); };
  const assocGeneric = (test) => (k, l) => { for (const e of listItems(l)) if ((Array.isArray(e) && e.length) || e instanceof Pair) { if (test(k, car(e))) return e; } return null; };

  const lib = {
    // numbers
    '+': (...a) => a.reduce((x, y) => arith('+', x, numArg(y)), 0), '*': (...a) => a.reduce((x, y) => arith('*', x, numArg(y)), 1),
    '-': (...a) => (a.length === 0 ? 0 : a.length === 1 ? arith('-', 0, numArg(a[0])) : a.slice(1).reduce((x, y) => arith('-', x, numArg(y)), numArg(a[0]))),
    '/': (...a) => (a.length === 1 ? divide(1, numArg(a[0])) : a.slice(1).reduce((x, y) => divide(x, numArg(y)), numArg(a[0]))),
    '1+': (a) => arith('+', numArg(a), 1), '1-': (a) => arith('-', numArg(a), 1),
    '%': (a, b) => remainder(intArg(a), intArg(b)), mod: (a, b) => modulo(numArg(a), numArg(b)),
    '=': cmp((c) => c === 0), '<': cmp((c) => c === -1), '>': cmp((c) => c === 1), '<=': cmp((c) => c === -1 || c === 0), '>=': cmp((c) => c === 1 || c === 0), '/=': (a, b) => compare(numArg(a), numArg(b)) !== 0,
    abs: (a) => (isFlo(numArg(a)) ? new Flo(Math.abs(a.f)) : norm(BigInt(a) < 0n ? -BigInt(a) : BigInt(a))),
    min: (...a) => a.map(numArg).reduce((x, y) => (compare(y, x) === -1 ? y : x)), max: (...a) => a.map(numArg).reduce((x, y) => (compare(y, x) === 1 ? y : x)),
    float: (a) => (isFlo(numArg(a)) ? a : new Flo(Number(a))), truncate: rounder('truncate'), floor: rounder('floor'), ceiling: rounder('ceiling'), round: rounder('round'),
    ffloor: floatRounder('floor'), fceiling: floatRounder('ceiling'), ftruncate: floatRounder('truncate'), fround: floatRounder('round'),
    sqrt: trig(Math.sqrt), exp: trig(Math.exp), sin: trig(Math.sin), cos: trig(Math.cos), tan: trig(Math.tan), asin: trig(Math.asin, false), acos: trig(Math.acos, false),
    atan: (y, x) => made(x === undefined || x === null ? Math.atan(dbl(numArg(y))) : Math.atan2(dbl(numArg(y)), dbl(numArg(x)))),
    log: (x, b) => made(b === undefined || b === null ? Math.log(dbl(numArg(x))) : dbl(numArg(b)) === 10 ? Math.log10(dbl(numArg(x))) : dbl(numArg(b)) === 2 ? Math.log2(dbl(numArg(x))) : Math.log(dbl(numArg(x))) / Math.log(dbl(numArg(b))), dbl(x)),
    expt: (a, b) => {
      numArg(a); numArg(b);
      if (isInt(a) && isInt(b) && BigInt(b) >= 0n) return norm(BigInt(a) ** BigInt(b));
      return made(dbl(a) ** dbl(b), dbl(a), dbl(b));
    },
    isnan: (a) => (isFlo(a) ? Number.isNaN(a.f) : wrongType('floatp', a)),
    'number-to-string': (a) => numberText(numArg(a)), 'string-to-number': (s, base) => parseNumber(strArg(s), base == null ? 10 : Number(base)),
    numberp: isNum, integerp: isInt, floatp: isFlo, natnump: (x) => isInt(x) && BigInt(x) >= 0n, zerop: (x) => compare(numArg(x), 0) === 0,
    'cl-plusp': (x) => compare(numArg(x), 0) === 1, 'cl-minusp': (x) => compare(numArg(x), 0) === -1, 'cl-evenp': (x) => BigInt(intArg(x)) % 2n === 0n, 'cl-oddp': (x) => BigInt(intArg(x)) % 2n !== 0n,
    logand: (...a) => norm(a.reduce((x, y) => x & BigInt(intArg(y)), -1n)), logior: (...a) => norm(a.reduce((x, y) => x | BigInt(intArg(y)), 0n)), logxor: (...a) => norm(a.reduce((x, y) => x ^ BigInt(intArg(y)), 0n)),
    lsh: (a, n) => norm(Number(n) >= 0 ? BigInt(intArg(a)) << BigInt(n) : BigInt(intArg(a)) >> BigInt(-Number(n))), random: (n) => (isInt(n) && n > 0 ? Math.floor(Math.random() * Number(n)) : Math.floor(Math.random() * 2 ** 30)),
    'string-bytes': (s) => new TextEncoder().encode(strArg(s)).length, 'seq-concatenate': (type, ...ss) => lib['seq-into'](ss.flatMap((x) => seqOf(x)), type),
    lognot: (a) => norm(~BigInt(intArg(a))), ash: (a, n) => norm(Number(n) >= 0 ? BigInt(intArg(a)) << BigInt(n) : BigInt(intArg(a)) >> BigInt(-Number(n))),

    // equality and types
    equal, eql, eq, identity: (x) => x, ignore: () => null, always: () => true,
    not: (x) => !truthy(x), null: (x) => !truthy(x),
    stringp: (x) => typeof x === 'string', symbolp: (x) => x === null || x === true || isSym(x), listp: (x) => isList(x) || x instanceof Pair, consp: (x) => x instanceof Pair || (isList(x) && x !== null && x.length > 0),
    atom: (x) => !(x instanceof Pair || (isList(x) && x !== null && x.length > 0)), vectorp: isVec, keywordp: (x) => isSym(x) && x.sym.startsWith(':'), 'proper-list-p': (x) => (isList(x) ? (x ?? []).length : null),
    functionp: (x) => !!(x && x.lambda) || isSym(x), 'char-or-string-p': (x) => typeof x === 'string' || isInt(x), characterp: (x) => isInt(x) && x >= 0 && x <= 0x3fffff, 'hash-table-p': (x) => x instanceof HashTable,
    'type-of': (x) => (x && x.struct ? { sym: x.struct } : { sym: x === null ? 'symbol' : x === true ? 'symbol' : isInt(x) ? 'integer' : isFlo(x) ? 'float' : typeof x === 'string' ? 'string' : isSym(x) ? 'symbol' : isVec(x) ? 'vector' : x instanceof Pair || Array.isArray(x) ? 'cons' : x instanceof HashTable ? 'hash-table' : 'interpreted-function' }),

    // conses and lists
    cons, car, cdr, 'car-safe': (x) => (x instanceof Pair || (Array.isArray(x) && !x.vector && x.length) ? car(x) : null), 'cdr-safe': (x) => (x instanceof Pair || (Array.isArray(x) && !x.vector && x.length) ? cdr(x) : null),
    cadr: (x) => car(cdr(x)), cddr: (x) => cdr(cdr(x)), caar: (x) => car(car(x)), cdar: (x) => cdr(car(x)),
    list: (...a) => nilIf(a), 'make-list': (n, x) => nilIf(Array(intArg(n)).fill(x)),
    setcar: (c, v) => { if (c instanceof Pair) c.car = v; else if (isList(c) && c !== null && c.length) c[0] = v; else wrongType('consp', c); return v; },
    setcdr: (c, v) => { if (c instanceof Pair) c.cdr = v; else if (isList(c) && c !== null && c.length) { const rest = v === null ? [] : isList(v) ? v : wrongType('listp', v); c.length = 1; c.push(...rest); } else wrongType('consp', c); return v; },
    length: (x) => (x === null ? 0 : typeof x === 'string' ? [...x].length : Array.isArray(x) ? x.length : wrongType('sequencep', x)), 'safe-length': (x) => (Array.isArray(x) ? x.length : 0), 'string-width': (s) => [...strArg(s)].length,
    nth: (n, l) => { const a = listItems(l); return a[Math.max(0, intArg(n))] ?? null; }, nthcdr: (n, l) => { const a = listItems(l); return nilIf(a.slice(Math.max(0, intArg(n)))); },
    elt: (s, n) => { const a = seqOf(s); if (intArg(n) >= a.length || n < 0) fail('args-out-of-range', s, n); return a[n]; },
    last: (l, n = 1) => { const a = listItems(l); return nilIf(a.slice(Math.max(0, a.length - intArg(n)))); }, butlast: (l, n = 1) => { const a = listItems(l); return nilIf(a.slice(0, Math.max(0, a.length - intArg(n)))); },
    take: (n, l) => nilIf(listItems(l).slice(0, Math.max(0, intArg(n)))), ntake: (n, l) => nilIf(listItems(l).slice(0, Math.max(0, intArg(n)))),
    reverse: (x) => (typeof x === 'string' ? [...x].reverse().join('') : fromSeqLike(x, [...seqOf(x)].reverse())), nreverse: (x) => (typeof x === 'string' ? [...x].reverse().join('') : fromSeqLike(x, [...seqOf(x)].reverse())),
    append: (...a) => {
      if (a.length === 0) return null;
      const last = a[a.length - 1];
      const head = a.slice(0, -1).flatMap((x) => seqOf(x));
      if (last === null) return nilIf(head);
      if (isList(last)) return nilIf([...head, ...last]);
      let r = last; for (let i = head.length - 1; i >= 0; i--) r = cons(head[i], r);
      return r;
    },
    vconcat: (...a) => vec(a.flatMap((x) => seqOf(x))), vector: (...a) => vec(a), 'make-vector': (n, x) => vec(Array(intArg(n)).fill(x)),
    aref: (v, i) => { if (typeof v === 'string') { const c = chars(v); if (i < 0 || i >= c.length) fail('args-out-of-range', v, i); return c[i]; } if (!isVec(v)) wrongType('arrayp', v); if (intArg(i) < 0 || i >= v.length) fail('args-out-of-range', v, i); return v[i]; },
    aset: (v, i, x) => { if (!isVec(v)) wrongType('arrayp', v); if (intArg(i) < 0 || i >= v.length) fail('args-out-of-range', v, i); v[i] = x; return x; },
    'copy-sequence': (x) => (typeof x === 'string' || x === null ? x : Array.isArray(x) ? Object.assign([...x], x.vector ? { vector: true } : {}) : x), 'copy-tree': (x) => datum(JSON.parse(JSON.stringify(x))),
    member: memGeneric(equal), memq: memGeneric(eq), memql: memGeneric(eql),
    assoc: (k, l, f) => assocGeneric(testFn(f))(k, l), assq: assocGeneric(eq), rassq: (k, l) => { for (const e of listItems(l)) if (e instanceof Pair && eq(k, e.cdr)) return e; return null; },
    rassoc: (k, l) => { for (const e of listItems(l)) if (e instanceof Pair && equal(k, e.cdr)) return e; return null; },
    'alist-get': (k, l, d, remove, f) => { const e = assocGeneric(f == null ? eq : testFn(f))(k, l); return e === null ? d ?? null : cdr(e); },
    'assoc-default': (k, l, f, d) => { for (const e of listItems(l)) { const key = e instanceof Pair || Array.isArray(e) ? car(e) : e; if (f == null ? equal(key, k) : truthy(call1(f, key, k))) return e instanceof Pair ? e.cdr : d ?? null; } return null; },
    delete: (el, l) => (typeof l === 'string' || l === null ? l : fromSeqLike(l, seqOf(l).filter((y) => !equal(el, y)))), remove: (el, l) => fromSeqLike(l, seqOf(l).filter((y) => !equal(el, y))),
    delq: (el, l) => nilIf(listItems(l).filter((y) => !eq(el, y))), remq: (el, l) => nilIf(listItems(l).filter((y) => !eq(el, y))),
    'delete-dups': (l) => { const out = []; for (const x of listItems(l)) if (!out.some((y) => equal(x, y))) out.push(x); return nilIf(out); },
    'plist-get': (pl, k) => { const a = Array.isArray(pl) && !pl.vector ? pl : []; for (let i = 0; i < a.length; i += 2) if (eq(a[i], k)) return a[i + 1] ?? null; return null; },
    'plist-put': (pl, k, v) => { const a = [...listItems(pl)]; for (let i = 0; i < a.length; i += 2) if (eq(a[i], k)) { a[i + 1] = v; return a; } return [...a, k, v]; },
    'plist-member': (pl, k) => { const a = listItems(pl); for (let i = 0; i < a.length; i += 2) if (eq(a[i], k)) return nilIf(a.slice(i)); return null; },
    'number-sequence': (from, to, inc) => {
      if (to == null) return [from];
      const step = inc == null ? 1 : inc;
      if (compare(step, 0) === 0) fail('error', 'The increment can not be zero');
      const out = []; const up = compare(step, 0) === 1;
      for (let n = 0; ; n++) { const v = n === 0 ? from : arith('+', from, arith('*', n, step)); const c = compare(v, to); if (up ? c === 1 : c === -1) break; out.push(v); if (out.length > 1e6) fail('error', 'Too many elements'); }
      return nilIf(out);
    },
    sort: (seq, ...rest) => {
      if (seq === null) return null;
      if (typeof seq === 'string') wrongType('list-or-vector-p', seq);
      if (rest.length && isSym(rest[0]) && rest[0].sym.startsWith(':')) {
        const o = {}; for (let i = 0; i + 1 < rest.length; i += 2) o[rest[i].sym] = rest[i + 1];
        const key = o[':key'] == null ? (x) => x : (x) => call1(o[':key'], x);
        const less = o[':lessp'] == null ? lt : (a, b) => truthy(call1(o[':lessp'], a, b));
        const arr = sortArr(seqOf(seq), { native: ([a, b]) => (truthy(o[':reverse']) ? less(key(b), key(a)) : less(key(a), key(b))) });
        if (truthy(o[':in-place'])) { arr.forEach((x, i) => { seq[i] = x; }); return seq; }
        return fromSeqLike(seq, arr);
      }
      const arr = sortArr(seqOf(seq), rest[0]);
      arr.forEach((x, i) => { seq[i] = x; });
      return seq;
    },

    // mapping and sequence functions
    mapcar: (f, s) => nilIf(seqOf(s).map((x) => call1(f, x))), mapc: (f, s) => { seqOf(s).forEach((x) => call1(f, x)); return s; },
    mapcan: (f, s) => nilIf(seqOf(s).flatMap((x) => items(call1(f, x)))), mapconcat: (f, s, sep = '') => seqOf(s).map((x) => strArg(call1(f, x))).join(sep ?? ''),
    'cl-mapcar': (f, ...ls) => { const a = ls.map(seqOf); const n = Math.min(...a.map((x) => x.length)); return nilIf(Array.from({ length: n }, (_, i) => callFn(f, a.map((x) => x[i])))); },
    'seq-mapn': (f, ...ls) => lib['cl-mapcar'](f, ...ls), 'seq-map': (f, s) => lib.mapcar(f, s),
    'seq-filter': (f, s) => nilIf(seqOf(s).filter(pred(f))), 'seq-remove': (f, s) => nilIf(seqOf(s).filter((x) => !pred(f)(x))),
    'cl-remove-if': (f, s) => fromSeqLike(s, seqOf(s).filter((x) => !pred(f)(x))), 'cl-remove-if-not': (f, s) => fromSeqLike(s, seqOf(s).filter(pred(f))),
    'seq-reduce': (f, s, init) => seqOf(s).reduce((acc, x) => call1(f, acc, x), init),
    'cl-reduce': (f, s, ...kw) => { const a = [...seqOf(s)]; const k = kw.findIndex((x) => sym(x) === ':initial-value'); if (k >= 0) return a.reduce((acc, x) => call1(f, acc, x), kw[k + 1]); if (a.length === 0) return callFn(f, []); return a.slice(1).reduce((acc, x) => call1(f, acc, x), a[0]); },
    'seq-take': (s, n) => fromSeqLike(s, seqOf(s).slice(0, Math.max(0, intArg(n)))), 'seq-drop': (s, n) => fromSeqLike(s, seqOf(s).slice(Math.max(0, intArg(n)))),
    'seq-subseq': (s, a, b) => { const x = seqOf(s); const n = x.length; const f = a < 0 ? n + a : a; const e = b == null ? n : b < 0 ? n + b : b; if (f < 0 || e > n || f > e) fail('args-out-of-range', s, a, b); return fromSeqLike(s, x.slice(f, e)); },
    'cl-subseq': (s, a, b) => lib['seq-subseq'](s, a, b), 'seq-length': (s) => seqOf(s).length, 'seq-elt': (s, n) => lib.elt(s, n), 'seq-reverse': (s) => lib.reverse(s), 'seq-empty-p': (s) => seqOf(s).length === 0,
    'seq-uniq': (s) => lib['delete-dups'](s), 'seq-contains-p': (s, el, f) => seqOf(s).some((y) => testFn(f)(el, y)), 'seq-position': (s, el) => { const i = seqOf(s).findIndex((y) => equal(el, y)); return i < 0 ? null : i; },
    'cl-position': (el, s) => { const i = seqOf(s).findIndex((y) => eql(el, y)); return i < 0 ? null : i; }, 'cl-find': (el, s) => { const a = seqOf(s); const i = a.findIndex((y) => eql(el, y)); return i < 0 ? null : a[i]; },
    'seq-find': (f, s, d) => { const a = seqOf(s); const i = a.findIndex(pred(f)); return i < 0 ? d ?? null : a[i]; }, 'seq-count': (f, s) => seqOf(s).filter(pred(f)).length,
    'seq-some': (f, s) => { for (const x of seqOf(s)) { const r = call1(f, x); if (truthy(r)) return r; } return null; }, 'cl-some': (f, s) => lib['seq-some'](f, s),
    'seq-every-p': (f, s) => seqOf(s).every(pred(f)), 'cl-every': (f, s) => seqOf(s).every(pred(f)),
    'seq-sort': (f, s) => fromSeqLike(s, sortArr(seqOf(s), f)), 'seq-max': (s) => lib.max(...seqOf(s)), 'seq-min': (s) => lib.min(...seqOf(s)),
    'seq-difference': (a, b) => nilIf(seqOf(a).filter((x) => !seqOf(b).some((y) => equal(x, y)))), 'seq-intersection': (a, b) => nilIf(seqOf(a).filter((x) => seqOf(b).some((y) => equal(x, y)))),
    'seq-partition': (s, n) => { const a = seqOf(s); const out = []; for (let i = 0; i < a.length; i += intArg(n)) out.push(fromSeqLike(s, a.slice(i, i + n))); return nilIf(out); },
    'seq-into': (s, type) => (sym(type) === 'list' ? nilIf([...seqOf(s)]) : sym(type) === 'vector' ? vec([...seqOf(s)]) : sym(type) === 'string' ? String.fromCodePoint(...seqOf(s)) : fail('error', 'Not a sequence type name', type)),

    // characters and strings
    concat: (...a) => a.map((x) => (typeof x === 'string' ? x : x === null ? '' : String.fromCodePoint(...items(x)))).join(''),
    'substring-no-properties': (...a) => lib.substring(...a),
    substring: (t, from = 0, to = null) => {
      const x = typeof t === 'string' ? [...t] : wrongType('stringp', t); const n = x.length;
      const f = from === null ? 0 : from < 0 ? n + from : from; const e = to === null ? n : to < 0 ? n + to : to;
      if (f < 0 || e > n || f > e) fail('args-out-of-range', t, from, to);
      return x.slice(f, e).join('');
    },
    string: (...c) => String.fromCodePoint(...c.map(intArg)), 'char-to-string': (c) => String.fromCodePoint(intArg(c)), 'string-to-char': (s) => (strArg(s) === '' ? 0 : s.codePointAt(0)), 'make-string': (n, c) => String.fromCodePoint(intArg(c)).repeat(intArg(n)),
    'string-to-list': (s) => nilIf(chars(strArg(s))), 'string-to-vector': (s) => vec(chars(strArg(s))),
    upcase: caseOf((s) => s.toUpperCase()), downcase: caseOf((s) => s.toLowerCase()), capitalize: caseOf(capitalize), 'upcase-initials': caseOf((s) => s.replace(/(^|[^\p{L}\p{N}])(\p{L})/gu, (all, p, c) => p + c.toUpperCase())),
    'string=': (a, b) => nameArg(a) === nameArg(b), 'string-equal': (a, b) => nameArg(a) === nameArg(b), 'string<': (a, b) => strArg(a) < strArg(b), 'string-lessp': (a, b) => strArg(a) < strArg(b), 'string>': (a, b) => { const y = strArg(b); return strArg(a) > y; }, 'string-greaterp': (a, b) => { const y = strArg(b); return strArg(a) > y; }, // string> is string< with the arguments turned round, so a wrong second argument is the one that is named
    'string-equal-ignore-case': (a, b) => strArg(a).toLowerCase() === strArg(b).toLowerCase(), 'char-equal': (a, b) => String.fromCodePoint(a).toLowerCase() === String.fromCodePoint(b).toLowerCase(),
    'string-prefix-p': (p, t, ic) => (truthy(ic) ? strArg(t).toLowerCase().startsWith(strArg(p).toLowerCase()) : strArg(t).startsWith(strArg(p))), 'string-suffix-p': (p, t, ic) => (truthy(ic) ? strArg(t).toLowerCase().endsWith(strArg(p).toLowerCase()) : strArg(t).endsWith(strArg(p))),
    'string-search': (needle, hay, start = 0) => { const i = strArg(hay).indexOf(strArg(needle), start ?? 0); return i < 0 ? null : [...hay.slice(0, i)].length; },
    'string-empty-p': (s) => strArg(s) === '', 'string-blank-p': (s) => /^[ \t\n\r]*$/.test(strArg(s)) ? 0 : null,
    'string-trim': (s, l, r) => { let x = strArg(s); x = x.replace(trimRe(l ?? '[ \t\n\r]+', 'l'), ''); return x.replace(trimRe(r ?? '[ \t\n\r]+', 'r'), ''); },
    'string-trim-left': (s, l) => strArg(s).replace(trimRe(l ?? '[ \t\n\r]+', 'l'), ''), 'string-trim-right': (s, r) => strArg(s).replace(trimRe(r ?? '[ \t\n\r]+', 'r'), ''),
    'string-join': (l, sep = '') => seqOf(l).map(strArg).join(sep ?? ''), 'string-replace': (from, to, s) => { if (strArg(from) === '') fail('wrong-length-argument', 0); return strArg(s).split(from).join(strArg(to)); },
    'string-pad': (s, n, pad, start) => { const x = strArg(s); const len = x.length; if (len >= n) return x; const c = pad == null ? ' ' : String.fromCodePoint(pad); return truthy(start) ? c.repeat(n - len) + x : x + c.repeat(n - len); },
    'string-remove-prefix': (p, s) => (strArg(s).startsWith(strArg(p)) ? s.slice(p.length) : s), 'string-remove-suffix': (p, s) => (strArg(s).endsWith(strArg(p)) && p !== '' ? s.slice(0, -p.length) : s),
    'string-lines': (s) => { const x = strArg(s); return x === '' ? [''] : nilIf(x.replace(/\n$/, '').split('\n')); }, 'string-chop-newline': (s) => strArg(s).replace(/\n$/, ''),
    'symbol-name': (x) => (isSym(x) ? x.sym : x === null ? 'nil' : x === true ? 't' : wrongType('symbolp', x)), intern: (t) => (strArg(t) === 'nil' ? null : strArg(t) === 't' ? true : { sym: t }),
    'split-string': (t, sep = null, omit = null, trim = null) => {
      const s = strArg(t); const n = s.length;
      const re = emacsRegexp(sep === null ? '[ \f\t\n\r\v]+' : strArg(sep), folding());
      const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
      const keepNulls = sep === null ? false : !truthy(omit);
      const out = [];
      const push = (a, b) => {
        let x = s.slice(a, b);
        if (trim !== null) x = x.replace(trimRe(trim, 'l'), '').replace(trimRe(trim, 'r'), '');
        if (keepNulls || x !== '') out.push(x);
      };
      let start = 0; let prevBeg = -1; let first = true;
      for (;;) {
        g.lastIndex = !first && start === prevBeg && start < n ? start + 1 : start;
        const m = g.exec(s);
        if (!m || start >= n) break;
        first = false; push(start, m.index); prevBeg = m.index; start = m.index + m[0].length;
      }
      push(start, n);
      return nilIf(out);
    },
    'replace-regexp-in-string': (rx, rep, s, fixedcase, literal, subexp, start = 0) => {
      const str = strArg(s); const re = emacsRegexp(strArg(rx), folding());
      const sub = subexp == null ? 0 : Number(subexp);
      let out = ''; let pos = start ?? 0;
      for (const m of reMatchAll(re, str.slice(start ?? 0))) {
        const idx = m.index + (start ?? 0);
        let r;
        if (typeof rep === 'string') {
          r = truthy(literal) ? rep : rep.replace(/\\(&|\d|\\)/g, (all, c) => (c === '&' ? m[0] : c === '\\' ? '\\' : m[Number(c)] ?? ''));
          if (!truthy(fixedcase) && folding() && /\p{Lu}/u.test(m[0]) && !/\p{Ll}/u.test(m[0])) r = r.toUpperCase();
          else if (!truthy(fixedcase) && folding() && /^\p{Lu}/u.test(m[0]) && m[0].length > 1 && !/\p{Lu}/u.test(m[0].slice(1))) r = upcaseFirst(r);
        } else r = strArg(call1(rep, m[0]));
        const g = sub > 0 ? m.indices[sub] : null;
        if (sub > 0 && !g) continue;
        if (g) { out += str.slice(pos, g[0] + (start ?? 0)) + r; pos = g[1] + (start ?? 0); continue; }
        out += str.slice(pos, idx) + r;
        pos = idx + m[0].length;
      }
      return out + str.slice(pos);
    },
    'regexp-opt': (strings) => `\\(?:${seqOf(strings).map((x) => x.replace(/[[*.\\?+^$]/g, (c) => `\\${c}`)).join('\\|')}\\)`,
    'prin1-to-string': (x, noescape) => show(x, !truthy(noescape)), 'format-message': (f, ...a) => format(f, a).replace(/`([^`']*)'/g, '‘$1’'), format: (f, ...a) => format(f, a),

    // hash tables
    'make-hash-table': (...kw) => { const k = kw.findIndex((x) => sym(x) === ':test'); return new HashTable(k >= 0 ? sym(kw[k + 1]) : 'eql'); },
    puthash: (k, v, h) => { h.map.set(hashKey(h, k), [k, v]); return v; }, gethash: (k, h, d) => (h.map.get(hashKey(h, k)) ? h.map.get(hashKey(h, k))[1] : d ?? null), remhash: (k, h) => { h.map.delete(hashKey(h, k)); return null; },
    'hash-table-count': (h) => h.map.size, maphash: (f, h) => { for (const [k, v] of [...h.map.values()]) callFn(f, [k, v]); return null; },
    'hash-table-keys': (h) => nilIf([...h.map.values()].map((e) => e[0]).reverse()), 'hash-table-values': (h) => nilIf([...h.map.values()].map((e) => e[1]).reverse()), clrhash: (h) => { h.map.clear(); return h; },
  };
  const hashKey = (h, k) => (h.test === 'equal' ? show(k, true) + (typeof k === 'string' ? 's' : '') : h.test === 'eq' || h.test === 'eql' ? (isFlo(k) ? `f${k.f}` : isInt(k) ? `i${k}` : isSym(k) ? `y${k.sym}` : typeof k === 'string' ? `s${k}` : show(k, true)) : show(k, true));
  return lib;
}

/** Variables every Lisp has. */
export const CONSTANTS = { 'float-pi': new Flo(Math.PI), pi: new Flo(Math.PI), 'most-positive-fixnum': 2305843009213693951n, 'most-negative-fixnum': -2305843009213693952n };
