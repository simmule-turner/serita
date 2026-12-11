// Emacs Lisp numbers for the interpreter: an integer is a JavaScript number (a BigInt once it outgrows 2^53) and a float is a Flo,
// so 1 and 1.0 stay different as they do in Emacs. Arithmetic, rounding, the float functions and the way a float prints
// (the shortest text that reads back as the same float, with ".0" added) live here. Written from the Emacs Lisp manual's
// description of numbers and checked against Emacs 30.1 results; no Emacs source was read.

/** A float; `neg` marks a NaN with its sign bit set, as the machine makes one from an invalid operation. */
export class Flo { constructor(f, neg = false) { this.f = f; this.neg = neg; } }
/** A float from a computation: a NaN made out of numbers that were not NaN carries the sign bit, which Emacs prints as -0.0e+NaN. */
export const made = (v, ...inputs) => (Number.isNaN(v) && inputs.every((x) => !Number.isNaN(x)) ? new Flo(NaN, true) : new Flo(v));

export const isFlo = (x) => x instanceof Flo;
export const isInt = (x) => typeof x === 'number' || typeof x === 'bigint';
export const isNum = (x) => isInt(x) || isFlo(x);
/** The value as a JavaScript double. */
export const dbl = (x) => (isFlo(x) ? x.f : Number(x));
/** An integer result: a number when it is safe, else a BigInt. */
export const norm = (b) => (b >= BigInt(Number.MIN_SAFE_INTEGER) && b <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(b) : b);
const big = (x) => BigInt(x);

/** An error the interpreter signals: `cond` names the condition and `data` is what goes with it. */
export class ElispError extends Error {}
/** An arithmetic error the interpreter reports as Emacs does: (arith-error). */
export class ArithError extends ElispError { constructor() { super('arith-error'); this.cond = 'arith-error'; this.data = []; } }

/** Adds, subtracts or multiplies: an integer when both are integers, else a float. */
export function arith(op, a, b) {
  if (isFlo(a) || isFlo(b)) {
    const x = dbl(a); const y = dbl(b);
    return made(op === '+' ? x + y : op === '-' ? x - y : x * y, x, y);
  }
  const x = big(a); const y = big(b);
  return norm(op === '+' ? x + y : op === '-' ? x - y : x * y);
}

/** One division step: integers truncate toward zero, a float on either side divides exactly. */
export function divide(a, b) {
  if (isFlo(a) || isFlo(b)) return made(dbl(a) / dbl(b), dbl(a), dbl(b));
  if (big(b) === 0n) throw new ArithError();
  return norm(big(a) / big(b));
}

/** `%`: the remainder, with the sign of the dividend. */
export function remainder(a, b) {
  if (big(b) === 0n) throw new ArithError();
  return norm(big(a) % big(b));
}

/** `mod`: the result takes the sign of the divisor; floats are allowed. */
export function modulo(a, b) {
  if (isFlo(a) || isFlo(b)) { const y = dbl(b); const r = dbl(a) % y; return new Flo(r !== 0 && (r < 0) !== (y < 0) ? r + y : r); }
  if (big(b) === 0n) throw new ArithError();
  const r = big(a) % big(b);
  return norm(r !== 0n && (r < 0n) !== (big(b) < 0n) ? r + big(b) : r);
}

/** Compares two numbers exactly when both are integers: -1, 0 or 1 (NaN compares as 2). */
export function compare(a, b) {
  if (isInt(a) && isInt(b)) { const x = big(a); const y = big(b); return x < y ? -1 : x > y ? 1 : 0; }
  const x = dbl(a); const y = dbl(b);
  return Number.isNaN(x) || Number.isNaN(y) ? 2 : x < y ? -1 : x > y ? 1 : 0;
}

const roundEven = (x) => { const f = Math.floor(x); const d = x - f; return d < 0.5 ? f : d > 0.5 ? f + 1 : f % 2 === 0 ? f : f + 1; };
const ROUNDERS = { floor: Math.floor, ceiling: Math.ceil, truncate: Math.trunc, round: roundEven };
/** floor, ceiling, truncate and round, with one argument or a divisor; the result is an integer. */
export function rounding(kind, a, b) {
  const fn = ROUNDERS[kind];
  if (b === undefined || b === null) {
    if (isInt(a)) return a;
    const v = fn(a.f);
    if (!Number.isFinite(v)) throw Object.assign(new Error('overflow-error'), { cond: 'overflow-error' });
    return Number.isSafeInteger(v) ? v : norm(BigInt(v));
  }
  if (isInt(a) && isInt(b)) {
    const x = big(a); const y = big(b);
    if (y === 0n) throw new ArithError();
    const q = x / y; const r = x % y;
    if (r === 0n) return norm(q);
    const neg = (x < 0n) !== (y < 0n);
    if (kind === 'truncate') return norm(q);
    if (kind === 'floor') return norm(neg ? q - 1n : q);
    if (kind === 'ceiling') return norm(neg ? q : q + 1n);
    const twice = (r < 0n ? -r : r) * 2n; const ay = y < 0n ? -y : y;
    const away = neg ? q - 1n : q + 1n;
    return norm(twice > ay ? away : twice < ay ? q : q % 2n === 0n ? q : away);
  }
  const y = dbl(b);
  if (y === 0) throw new ArithError();
  return rounding(kind, new Flo(dbl(a) / y));
}

/** `%g`-style text for a double with `p` significant digits (trailing zeros dropped), as C prints it. */
function gText(x, p, keepZeros = false) {
  if (x === 0) return Object.is(x, -0) ? '-0' : '0';
  const e = x.toExponential(p - 1);
  const [mant, ex] = e.split('e');
  const exp = Number(ex);
  const strip = (s) => (keepZeros || !s.includes('.') ? s : s.replace(/0+$/, '').replace(/\.$/, ''));
  if (exp < -4 || exp >= p) return `${strip(mant)}e${exp < 0 ? '-' : '+'}${String(Math.abs(exp)).padStart(2, '0')}`;
  return strip(x.toPrecision(p));
}
export { gText };

/** How Emacs prints a float: the fewest digits (at least 15) that read back as the same number; whole numbers get ".0". */
export function floatText(x, neg = false) {
  if (Number.isNaN(x)) return `${neg ? '-' : ''}0.0e+NaN`;
  if (!Number.isFinite(x)) return `${x < 0 ? '-' : ''}1.0e+INF`;
  let s = '';
  for (let p = 15; p <= 17; p++) { s = gText(x, p); if (Number(s) === x) break; }
  return /[.e]/.test(s) ? s : `${s}.0`;
}

/** True when |x| * 10^digits is exactly halfway between two integers, which only an exact calculation can tell. */
function isTie(x, digits) {
  const dv = new DataView(new ArrayBuffer(8)); dv.setFloat64(0, Math.abs(x));
  const bits = dv.getBigUint64(0); const ex = Number((bits >> 52n) & 0x7ffn);
  const frac = bits & ((1n << 52n) - 1n);
  const m = ex === 0 ? frac : frac | (1n << 52n); const e = (ex === 0 ? 1 : ex) - 1075; // |x| = m * 2^e
  if (e >= 0) return false;
  const num = m * 10n ** BigInt(digits) * 2n; const sh = BigInt(-e);
  return num % (1n << sh) === 0n && (num >> sh) % 2n === 1n;
}

/** %f with C's rounding: an exact tie goes to the even digit. */
export function fixedText(x, digits) {
  if (digits <= 20 && Number.isFinite(x) && Math.abs(x) < 1e21 && isTie(x, digits)) {
    const down = (BigInt(Math.floor(Math.abs(x) * 10 ** digits)));
    const k = down % 2n === 0n ? down : down + 1n;
    let t = k.toString().padStart(digits + 1, '0');
    if (digits > 0) t = `${t.slice(0, -digits)}.${t.slice(-digits)}`;
    return x < 0 ? `-${t}` : t;
  }
  return x.toFixed(digits);
}

/** The number as `number-to-string` and `format "%s"` print it. */
export const numberText = (x) => (isFlo(x) ? floatText(x.f, x.neg) : String(x));

/** Reads the text of a number the way `string-to-number` does: an optional sign, digits, a fraction and an exponent; 0 when there are none. */
export function parseNumber(s, base = 10) {
  if (base !== 10) {
    const m = /^\s*([-+]?)([0-9a-z]+)/i.exec(s);
    if (!m) return 0;
    let n = 0n; let any = false;
    for (const ch of m[2].toLowerCase()) { const d = parseInt(ch, 36); if (Number.isNaN(d) || d >= base) break; n = n * BigInt(base) + BigInt(d); any = true; }
    return any ? norm(m[1] === '-' ? -n : n) : 0;
  }
  const m = /^\s*([-+]?)(\d+\.?\d*(?:e[-+]?\d+)?|\.\d+(?:e[-+]?\d+)?)/i.exec(s);
  if (!m) return 0;
  const body = m[2];
  if (/^\d+$/.test(body)) return norm(BigInt(m[1] === '-' ? `-${body}` : body));
  if (/^\d+\.$/.test(body)) return norm(BigInt(m[1] === '-' ? `-${body.slice(0, -1)}` : body.slice(0, -1)));
  const v = Number(body);
  return new Flo(m[1] === '-' ? -v : v);
}
