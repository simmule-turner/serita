// More functions for the interpreter's Lisp: time decoding, map-*, more of seq-* and cl-*, and string and list helpers.
// Written from the Emacs Lisp manual's descriptions and checked against Emacs 30.1 results; no Emacs source was read.

import { isSym, sym as mkSym } from './lisp-read.js';
import { Flo, isFlo, isInt, isNum, norm, compare, arith, dbl } from './lisp-num.js';
import { Pair, HashTable, truthy, show, fail, equal, eql, eq, cons, car, cdr } from './lisp-lib.js';
import { listParts } from './lisp-forms.js';

const nilIf = (a) => (a.length ? a : null);
const vec = (a) => { a.vector = true; return a; };
const isVec = (x) => Array.isArray(x) && x.vector === true;
const nameOf = (x) => (isSym(x) ? x.sym : null);
const wrong = (pred, x) => fail('wrong-type-argument', mkSym(pred), x);
const elems = (x) => (x === null ? [] : typeof x === 'string' ? [...x].map((c) => c.codePointAt(0)) : Array.isArray(x) ? x : (listParts(x)?.items ?? wrong('sequencep', x)));
const likeSeq = (like, a) => (isVec(like) ? vec(a) : typeof like === 'string' ? String.fromCodePoint(...a) : nilIf(a));
const int = (x) => (isInt(x) ? Number(x) : wrong('integerp', x));

/** Seconds since the epoch for a Lisp time value: nil, a number, (HIGH LOW ...), or (TICKS . HZ). */
export function timeSeconds(t, now) {
  if (t === null || t === undefined) return Math.floor((typeof now === 'function' ? now() : now).getTime() / 1000);
  if (isNum(t)) return dbl(t);
  const p = listParts(t);
  if (p && p.items.length >= 2 && p.tail === null && p.items.every(isInt)) return Number(p.items[0]) * 65536 + Number(p.items[1]) + (p.items[2] !== undefined ? Number(p.items[2]) / 1e6 : 0);
  if (t instanceof Pair && isInt(t.car) && isInt(t.cdr)) return Number(t.car) / Number(t.cdr);
  return wrong('time-value-p', t);
}
const localOffset = (secs) => -new Date(secs * 1000).getTimezoneOffset() * 60;
const standardOffset = (secs) => { const y = new Date(secs * 1000).getFullYear(); return Math.min(-new Date(y, 0, 1).getTimezoneOffset(), -new Date(y, 6, 1).getTimezoneOffset()) * 60; };

/** A Lisp time as an exact fraction of seconds { n, d } and the ticks per second a form t keeps for it; time-convert reads it. */
function exactTime(t, now) {
  if (t === null || t === undefined) return { n: BigInt(timeSeconds(null, now)), d: 1n, hz: 1n };
  if (isFlo(t)) {
    const f = t.f;
    if (!Number.isFinite(f)) return fail('error', 'Invalid time specification');
    let m = f; let e = 0n;
    while (!Number.isInteger(m)) { m *= 2; e++; }
    const n = BigInt(m); const d = 1n << e;
    if (f === 0) return { n: 0n, d: 1n, hz: 1n };
    let ex = Math.floor(Math.log2(Math.abs(f))) + 1;
    while (Math.abs(f) / 2 ** ex >= 1) ex++;
    while (Math.abs(f) / 2 ** ex < 0.5) ex--;
    const hz = ex > 53 ? 1n : 1n << BigInt(53 - ex);
    return { n, d, hz };
  }
  if (isInt(t)) return { n: BigInt(t), d: 1n, hz: 1n };
  if (t instanceof Pair && isInt(t.car) && isInt(t.cdr) && BigInt(t.cdr) > 0n) return { n: BigInt(t.car), d: BigInt(t.cdr), hz: BigInt(t.cdr) };
  const p = listParts(t);
  if (p && p.items.length >= 2 && p.items.length <= 4 && p.tail === null && p.items.every(isInt)) {
    const [hi, lo, us = 0n, ps = 0n] = p.items.map(BigInt);
    const secs = hi * 65536n + lo;
    if (p.items.length === 2) return { n: secs, d: 1n, hz: 1n };
    if (p.items.length === 3) return { n: secs * 1000000n + us, d: 1000000n, hz: 1000000n };
    return { n: secs * 1000000000000n + us * 1000000n + ps, d: 1000000000000n, hz: 1000000000000n };
  }
  return fail('error', 'Invalid time specification');
}
const floorDiv = (a, b) => (a >= 0n ? a / b : -((-a + b - 1n) / b));

/** time-convert: the time as an integer, a (HI LO US PS) list, a (TICKS . HZ) pair, or ticks at a given frequency. */
function timeConvert(t, form, now) {
  const x = exactTime(t, now);
  const name = nameOf(form);
  if (name === 'integer') return norm(floorDiv(x.n, x.d));
  if (name === 'list') {
    const secs = floorDiv(x.n, x.d);
    const rem = x.n - secs * x.d;
    const ps = floorDiv(rem * 1000000000000n, x.d);
    const hi = floorDiv(secs, 65536n);
    return [norm(hi), norm(secs - hi * 65536n), norm(ps / 1000000n), norm(ps % 1000000n)];
  }
  if (form === true) return new Pair(norm(x.n * x.hz / x.d), norm(x.hz));
  if (isInt(form) && BigInt(form) > 0n) return new Pair(norm(floorDiv(x.n * BigInt(form), x.d)), form);
  return fail('error', 'Invalid time frequency', form);
}

let gensymCount = 0;
export function moreLib({ callFn, now }) {
  const call1 = (f, ...a) => callFn(f, a);
  const pred = (f) => (x) => truthy(call1(f, x));
  const sortArr = (arr, less) => [...arr].sort((a, b) => (less(a, b) ? -1 : less(b, a) ? 1 : 0));
  const kwargs = (rest) => { const o = {}; for (let i = 0; i + 1 < rest.length + 1; i += 2) if (isSym(rest[i])) o[rest[i].sym] = rest[i + 1]; return o; };
  const keyOf = (k) => (k === undefined || k === null ? (x) => x : (x) => call1(k, x));
  const testOf = (o) => (o[':test'] ? (a, b) => truthy(call1(o[':test'], a, b)) : eql);
  const find = (item, seq, o) => { const key = keyOf(o[':key']); const test = testOf(o); return elems(seq).findIndex((x) => test(item, key(x))); };

  // ---- time --------------------------------------------------------------------------------------------------------------------------------
  const zoneOffset = (zone, secs) => {
    if (zone === true || nameOf(zone) === 'wall' && false) return { off: 0, dst: null };
    if (zone === null || zone === undefined || nameOf(zone) === 'wall') { const off = localOffset(secs); return { off, dst: off !== standardOffset(secs) ? true : null }; }
    if (isInt(zone)) return { off: Number(zone), dst: null };
    const p = listParts(zone);
    if (p && isInt(p.items[0])) return { off: Number(p.items[0]), dst: null };
    return { off: 0, dst: null };
  };
  const decode = (time, zone, form) => {
    const secs = timeSeconds(time, now); const whole = Math.floor(secs);
    const { off, dst } = zoneOffset(zone, whole);
    const d = new Date((whole + off) * 1000);
    const sec = d.getUTCSeconds() + (isFlo(time) && nameOf(form) !== 'integer' && form !== undefined ? secs - whole : 0);
    return [sec, d.getUTCMinutes(), d.getUTCHours(), d.getUTCDate(), d.getUTCMonth() + 1, d.getUTCFullYear(), d.getUTCDay(), dst, off];
  };
  const field = (i) => (d) => { const p = listParts(d)?.items; return p?.[i] ?? null; };
  const lib = {
    'decode-time': (time, zone, form) => decode(time ?? null, zone, form),
    'decoded-time-second': field(0), 'decoded-time-minute': field(1), 'decoded-time-hour': field(2), 'decoded-time-day': field(3), 'decoded-time-month': field(4),
    'decoded-time-year': field(5), 'decoded-time-weekday': field(6), 'decoded-time-dst': field(7), 'decoded-time-zone': field(8),
    'make-decoded-time': (...kw) => { const o = kwargs(kw); return [o[':second'] ?? null, o[':minute'] ?? null, o[':hour'] ?? null, o[':day'] ?? null, o[':month'] ?? null, o[':year'] ?? null, null, o[':dst'] ?? -1, o[':zone'] ?? null]; },
    'time-add': (a, b) => norm(BigInt(Math.round(timeSeconds(a, now) + timeSeconds(b, now)))), 'time-subtract': (a, b) => norm(BigInt(Math.round(timeSeconds(a, now) - timeSeconds(b, now)))),
    'time-less-p': (a, b) => timeSeconds(a, now) < timeSeconds(b, now), 'time-equal-p': (a, b) => timeSeconds(a, now) === timeSeconds(b, now),
    'time-convert': (t, form) => timeConvert(t, form, now),
    'seconds-to-time': (x) => timeConvert(x, { sym: 'list' }, now),
    'days-to-time': (d) => timeConvert(isFlo(d) ? new Flo(d.f * 86400) : isInt(d) ? BigInt(d) * 86400n : wrong('numberp', d), { sym: 'list' }, now),
    'float-time': (t) => new Flo(timeSeconds(t ?? null, now)), 'time-to-seconds': (t) => new Flo(timeSeconds(t ?? null, now)),
    'date-leap-year-p': (y) => (int(y) % 4 === 0 && int(y) % 100 !== 0) || y % 400 === 0, 'calendar-leap-year-p': (y) => (int(y) % 4 === 0 && int(y) % 100 !== 0) || y % 400 === 0,
    'date-days-in-month': (y, m) => new Date(Date.UTC(int(y), int(m), 0)).getUTCDate(),
    'calendar-day-of-week': (date) => { const [m, d, y] = listParts(date).items.map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); },
    'calendar-last-day-of-month': (m, y) => new Date(Date.UTC(int(y), int(m), 0)).getUTCDate(),

    // ---- functions as values -------------------------------------------------------------------------------------------------------------
    'apply-partially': (f, ...a) => ({ native: (args) => callFn(f, [...a, ...args]) }),
    'cl-constantly': (v) => ({ native: () => v }), always: () => true,
    xor: (a, b) => (truthy(a) ? (truthy(b) ? null : a) : b), 'string-version-lessp': (a, b) => versionLess(str(a), str(b)),
    'char-uppercase-p': (c) => { const s = String.fromCodePoint(int(c)); return s !== s.toLowerCase(); },
    'max-char': (unicode) => (truthy(unicode) ? 0x10ffff : 0x3fffff),
    'ensure-list': (x) => (x === null || (Array.isArray(x) && !x.vector) || x instanceof Pair ? x : [x]),
    'flatten-tree': (tree) => { const out = []; const walk = (x) => { if (x === null) return; const p = Array.isArray(x) && !x.vector ? { items: x, tail: x.tail } : x instanceof Pair ? listParts(x) : null; if (p) { p.items.forEach(walk); if (p.tail !== null && p.tail !== undefined) out.push(p.tail); } else out.push(x); }; walk(tree); return nilIf(out); },
    'assoc-string': (key, list, fold) => { const k = nameOf(key) ?? key; const norm2 = (s) => (truthy(fold) ? String(s).toLowerCase() : String(s)); for (const e of listParts(list)?.items ?? []) { const c = e instanceof Pair || Array.isArray(e) ? car(e) : e; const cs = nameOf(c) ?? c; if (typeof cs === 'string' && norm2(cs) === norm2(k)) return e; } return null; },

    nconc: (...ls) => { const live = ls.filter((l) => l !== null); if (!live.length) return null; const first = live[0]; if (!Array.isArray(first)) return live.length === 1 ? first : cons(first.car, first.cdr); for (const l of live.slice(1)) first.push(...(Array.isArray(l) ? l : [l])); return first; },
    nbutlast: (l, n = 1) => { if (!Array.isArray(l)) return l; const k = Math.max(0, l.length - int(n ?? 1)); l.length = k; return l.length ? l : null; },
    caddr: (l) => car(cdr(cdr(l))), cdddr: (l) => cdr(cdr(cdr(l))), cadar: (l) => car(cdr(car(l))), cddar: (l) => cdr(cdr(car(l))),
    'length=': (s, n) => elems(s).length === int(n), 'length<': (s, n) => elems(s).length < int(n), 'length>': (s, n) => elems(s).length > int(n),
    'string-reverse': (s) => [...str(s)].reverse().join(''), 'string-greaterp': (a, b) => str(a) > str(b), 'string-collate-lessp': (a, b) => str(a).localeCompare(str(b)) < 0,
    'string-limit': (s, n) => [...str(s)].slice(0, int(n)).join(''), 'string-width': (s) => [...str(s)].length,
    'string-clean-whitespace': (s) => str(s).replace(/[ \t\n\r]+/g, ' ').replace(/^ | $/g, ''),
    'string-distance': (a, b) => { const x = [...str(a)]; const y = [...str(b)]; const d = Array.from({ length: x.length + 1 }, (_, i) => [i, ...Array(y.length).fill(0)]); for (let j = 1; j <= y.length; j++) d[0][j] = j; for (let i = 1; i <= x.length; i++) for (let j = 1; j <= y.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1)); return d[x.length][y.length]; },
    'equal-including-properties': (a, b) => equal(a, b), 'truncate-string-to-width': (s, w) => [...str(s)].slice(0, int(w)).join(''),
    'make-symbol': (n) => mkSym(str(n)), gensym: (p) => mkSym(`${p == null ? 'g' : str(p)}${gensymCount++}`), 'bare-symbol': (x) => x, 'current-message': () => null,
    bignump: (x) => isInt(x) && typeof x === 'bigint', fixnump: (x) => isInt(x) && typeof x !== 'bigint', logcount: (x) => { let n = BigInt(int(x)); if (n < 0n) n = ~n; let c = 0; while (n) { c += Number(n & 1n); n >>= 1n; } return c; },
    'assq-delete-all': (k, l) => { if (!Array.isArray(l)) return l; const keep = l.filter((e) => !((e instanceof Pair || Array.isArray(e)) && eq(car(e), k))); l.length = 0; l.push(...keep); return l.length ? l : null; },
    'copy-alist': (l) => nilIf((listParts(l)?.items ?? []).map((e) => (e instanceof Pair ? new Pair(e.car, e.cdr) : Array.isArray(e) ? [...e] : e))),

    // ---- hash tables -------------------------------------------------------------------------------------------------------------------
    'hash-table-test': (h) => mkSym(h.test), 'copy-hash-table': (h) => { const c = new HashTable(h.test); for (const [k, v] of h.map) c.map.set(k, [...v]); return c; },

    // ---- map-*: alists, plists, vectors and hash tables -------------------------------------------------------------------------------------------
    'map-elt': (m, k, d) => mapGet(m, k, d ?? null), 'map-keys': (m) => nilIf(mapPairs(m).map((p) => p[0])), 'map-values': (m) => nilIf(mapPairs(m).map((p) => p[1])), 'map-pairs': (m) => nilIf(mapPairs(m).map(([k, v]) => cons(k, v))),
    'map-length': (m) => mapPairs(m).length, 'map-contains-key': (m, k) => mapPairs(m).some((p) => equal(p[0], k)), 'map-empty-p': (m) => mapPairs(m).length === 0,
    'map-insert': (m, k, v) => (isPlist(m) ? [k, v, ...m] : cons(cons(k, v), m)), 'map-delete': (m, k) => (m instanceof HashTable ? (m.map.delete(hashKeyOf(m, k)), m) : nilIf((listParts(m)?.items ?? []).filter((e) => !(e instanceof Pair ? equal(e.car, k) : Array.isArray(e) && equal(e[0], k))))),
    'map-merge': (type, ...ms) => { const out = []; for (const m of ms) for (const [k, v] of mapPairs(m)) { const i = out.findIndex((p) => equal(p[0], k)); if (i >= 0) out[i] = [k, v]; else out.push([k, v]); } return nilIf(out.map(([k, v]) => cons(k, v))); },
    'map-apply': (f, m) => nilIf(mapPairs(m).map(([k, v]) => callFn(f, [k, v]))), 'map-do': (f, m) => { for (const [k, v] of mapPairs(m)) callFn(f, [k, v]); return null; },
    'map-filter': (f, m) => nilIf(mapPairs(m).filter(([k, v]) => truthy(callFn(f, [k, v]))).map(([k, v]) => cons(k, v))),

    // ---- seq-* -------------------------------------------------------------------------------------------------------------------------------
    'seq-group-by': (f, s) => { const groups = []; for (const x of [...elems(s)].reverse()) { const k = call1(f, x); const g = groups.find((e) => equal(e[0], k)); if (g) g[1].unshift(x); else groups.unshift([k, [x]]); } return nilIf(groups.map(([k, v]) => cons(k, nilIf(v)))); },
    'seq-take-while': (f, s) => { const a = elems(s); const i = a.findIndex((x) => !pred(f)(x)); return likeSeq(s, i < 0 ? [...a] : a.slice(0, i)); },
    'seq-drop-while': (f, s) => { const a = elems(s); const i = a.findIndex((x) => !pred(f)(x)); return likeSeq(s, i < 0 ? [] : a.slice(i)); },
    'seq-split': (s, n) => { const a = elems(s); const out = []; for (let i = 0; i < a.length; i += int(n)) out.push(likeSeq(s, a.slice(i, i + n))); return nilIf(out); },
    'seq-keep': (f, s) => nilIf(elems(s).map((x) => call1(f, x)).filter(truthy)), 'seq-positions': (s, el, f) => nilIf(elems(s).flatMap((x, i) => ((f == null ? equal(el, x) : truthy(call1(f, el, x))) ? [i] : []))),
    'seq-set-equal-p': (a, b) => elems(a).every((x) => elems(b).some((y) => equal(x, y))) && elems(b).every((x) => elems(a).some((y) => equal(x, y))),
    'seq-mapcat': (f, s) => nilIf(elems(s).flatMap((x) => elems(call1(f, x)))), 'seq-map-indexed': (f, s) => nilIf(elems(s).map((x, i) => callFn(f, [x, i]))),
    'seq-do-indexed': (f, s) => { elems(s).forEach((x, i) => callFn(f, [x, i])); return null; }, 'seq-first': (s) => elems(s)[0] ?? null, 'seq-rest': (s) => likeSeq(s, elems(s).slice(1)),
    'seq-random-elt': (s) => { const a = elems(s); if (!a.length) fail('error', 'Sequence cannot be empty'); return a[Math.floor(Math.random() * a.length)]; },
    'seq-union': (a, b) => { const out = []; for (const x of [...elems(a), ...elems(b)]) if (!out.some((y) => equal(x, y))) out.push(x); return nilIf(out); },
    'seq-do': (f, s) => { elems(s).forEach((x) => call1(f, x)); return s; },
    'seq-min': (s) => elems(s).reduce((x, y) => (compare(y, x) === -1 ? y : x)), 'seq-max': (s) => elems(s).reduce((x, y) => (compare(y, x) === 1 ? y : x)),

    // ---- cl-* ----------------------------------------------------------------------------------------------------------------------------------
    'cl-first': (l) => car(l), 'cl-second': (l) => car(cdr(l)), 'cl-third': (l) => car(cdr(cdr(l))), 'cl-rest': (l) => cdr(l), 'cl-list*': (...a) => a.slice(0, -1).reduceRight((acc, x) => cons(x, acc), a[a.length - 1]),
    'cl-copy-list': (l) => (Array.isArray(l) ? [...l] : l), 'cl-endp': (l) => { if (l === null) return true; if (Array.isArray(l) && !l.vector && l.length === 0) return true; if (l instanceof Pair || (Array.isArray(l) && !l.vector)) return null; return wrong('listp', l); },
    'cl-tailp': (sub, l) => { if (sub === null) return true; const p = listParts(l); return !!p && p.items.length > 0 && equal(sub, l); }, 'cl-ldiff': (l) => (Array.isArray(l) ? [...l] : l),
    'cl-remove': (item, seq, ...kw) => { const o = kwargs(kw); const key = keyOf(o[':key']); const test = testOf(o); return likeSeq(seq, elems(seq).filter((x) => !test(item, key(x)))); },
    'cl-remove-duplicates': (seq, ...kw) => { const o = kwargs(kw); const key = keyOf(o[':key']); const test = o[':test'] ? testOf(o) : eql; const a = elems(seq); const out = []; a.forEach((x, i) => { if (!a.slice(i + 1).some((y) => test(key(x), key(y)))) out.push(x); }); return likeSeq(seq, out); },
    'cl-find': (item, seq, ...kw) => { const o = kwargs(kw); const i = find(item, seq, o); return i < 0 ? null : elems(seq)[i]; }, 'cl-position': (item, seq, ...kw) => { const i = find(item, seq, kwargs(kw)); return i < 0 ? null : i; },
    'cl-find-if': (f, seq) => elems(seq).find(pred(f)) ?? null, 'cl-position-if': (f, seq) => { const i = elems(seq).findIndex(pred(f)); return i < 0 ? null : i; },
    'cl-count': (item, seq, ...kw) => { const o = kwargs(kw); const key = keyOf(o[':key']); const test = testOf(o); return elems(seq).filter((x) => test(item, key(x))).length; }, 'cl-count-if': (f, seq) => elems(seq).filter(pred(f)).length,
    'cl-member': (item, l, ...kw) => { const o = kwargs(kw); const a = elems(l); const i = a.findIndex((x) => testOf(o)(item, keyOf(o[':key'])(x))); return i < 0 ? null : nilIf(a.slice(i)); },
    'cl-assoc': (item, l, ...kw) => { const o = kwargs(kw); for (const e of elems(l)) if ((e instanceof Pair || Array.isArray(e)) && testOf(o)(item, keyOf(o[':key'])(car(e)))) return e; return null; },
    'cl-notany': (f, s) => !elems(s).some(pred(f)), 'cl-notevery': (f, s) => !elems(s).every(pred(f)), 'cl-some': (f, s) => { for (const x of elems(s)) { const r = call1(f, x); if (truthy(r)) return r; } return null; }, 'cl-every': (f, s) => elems(s).every(pred(f)),
    'cl-reduce': (f, s, ...kw) => {
      const o = kwargs(kw); const key = keyOf(o[':key']); const a = elems(s).map(key);
      const fromEnd = truthy(o[':from-end']);
      if (o[':initial-value'] !== undefined) return fromEnd ? [...a].reverse().reduce((acc, x) => callFn(f, [x, acc]), o[':initial-value']) : a.reduce((acc, x) => callFn(f, [acc, x]), o[':initial-value']);
      if (!a.length) return callFn(f, []);
      return fromEnd ? [...a].reverse().reduce((acc, x) => callFn(f, [x, acc])) : a.reduce((acc, x) => callFn(f, [acc, x]));
    },
    'cl-sort': (seq, f, ...kw) => { const o = kwargs(kw); const key = keyOf(o[':key']); const sorted = sortArr(elems(seq), (a, b) => truthy(callFn(f, [key(a), key(b)]))); if (Array.isArray(seq)) { sorted.forEach((x, i) => { seq[i] = x; }); return seq; } return likeSeq(seq, sorted); },
    'cl-union': (a, b) => { let l1 = [...elems(a)]; let l2 = elems(b); if (!l1.length) return b; if (!l2.length) return a; if (l1.length < l2.length) [l1, l2] = [l2, l1]; for (const x of l2) if (!l1.some((y) => eql(x, y))) l1.unshift(x); return nilIf(l1); },
    'cl-intersection': (a, b) => { let l1 = elems(a); let l2 = elems(b); if (l1.length < l2.length) [l1, l2] = [l2, l1]; const out = []; for (const x of l2) if (l1.some((y) => eql(x, y))) out.unshift(x); return nilIf(out); },
    'cl-set-difference': (a, b) => nilIf(elems(a).filter((x) => !elems(b).some((y) => eql(x, y)))), 'cl-subsetp': (a, b) => elems(a).every((x) => elems(b).some((y) => eql(x, y))),
    'cl-getf': (pl, k, d) => { const a = elems(pl); for (let i = 0; i + 1 < a.length + 1; i += 2) if (eq(a[i], k)) return a[i + 1] ?? null; return d ?? null; },
    'cl-gcd': (...a) => norm(a.reduce((x, y) => { let p = BigInt(int(x)) < 0n ? -BigInt(x) : BigInt(x); let q = BigInt(int(y)) < 0n ? -BigInt(y) : BigInt(y); while (q) [p, q] = [q, p % q]; return p; }, 0n)),
    'cl-lcm': (...a) => norm(a.reduce((x, y) => { const X = BigInt(int(x)); const Y = BigInt(int(y)); if (X === 0n || Y === 0n) return 0n; let p = X < 0n ? -X : X; let q = Y < 0n ? -Y : Y; const prod = p * q; while (q) [p, q] = [q, p % q]; return prod / p; }, 1n)),
    'cl-isqrt': (x) => { const n = BigInt(int(x)); if (n < 0n) fail('arith-error'); let r = BigInt(Math.floor(Math.sqrt(Number(n)))); while (r * r > n) r--; while ((r + 1n) * (r + 1n) <= n) r++; return norm(r); },
    'cl-signum': (x) => (compare(x, 0) === 1 ? 1 : compare(x, 0) === -1 ? -1 : 0),
    'cl-values': (...a) => nilIf(a), 'cl-parse-integer': (s) => { const t = str(s).trim(); if (!/^[-+]?\d+$/.test(t)) fail('error', `Not an integer string: ‘${s}’`); return norm(BigInt(t)); }, 'cl-digit-char-p': (c) => { const n = int(c) - 48; return n >= 0 && n <= 9 ? n : null; },
    'cl-fill': (seq, item) => { if (Array.isArray(seq)) seq.fill(item); return seq; },
    'cl-coerce': (x, type) => { const t = nameOf(type); if (t === 'list') return nilIf([...elems(x)]); if (t === 'vector' || t === 'array') return vec([...elems(x)]); if (t === 'string') return String.fromCodePoint(...elems(x)); if (t === 'float') return isFlo(x) ? x : new Flo(Number(x)); return x; },
  };
  for (const kind of ['floor', 'ceiling', 'truncate', 'round']) {
    lib[`cl-${kind}`] = (x, y) => { const d = y === undefined || y === null ? 1 : y; const q = callFn({ sym: kind }, [x, d]); return [q, arith('-', x, arith('*', q, d))]; };
  }
  lib['cl-mod'] = (x, y) => callFn({ sym: 'mod' }, [x, y]); lib['cl-rem'] = (x, y) => callFn({ sym: '%' }, [x, y]);
  return lib;
}

const str = (x) => (typeof x === 'string' ? x : wrong('stringp', x));
function hashKeyOf(h, k) { return h.test === 'equal' ? show(k, true) + (typeof k === 'string' ? 's' : '') : h.test === 'eq' || h.test === 'eql' ? (isFlo(k) ? `f${k.f}` : isInt(k) ? `i${k}` : isSym(k) ? `y${k.sym}` : typeof k === 'string' ? `s${k}` : k) : k; }
const isPlist = (m) => Array.isArray(m) && !m.vector && m.length > 0 && m.length % 2 === 0 && isSym(m[0]) && m[0].sym.startsWith(':') && !m.some((e) => e instanceof Pair);
function mapPairs(m) {
  if (m === null) return [];
  if (m instanceof HashTable) return [...m.map.values()].map(([k, v]) => [k, v]);
  if (isVec(m)) return m.map((v, i) => [i, v]);
  if (isPlist(m)) { const out = []; for (let i = 0; i < m.length; i += 2) out.push([m[i], m[i + 1] ?? null]); return out; }
  return (listParts(m)?.items ?? wrong('mapp', m)).map((e) => (e instanceof Pair ? [e.car, e.cdr] : Array.isArray(e) && !e.vector && e.length ? [e[0], e.length > 1 ? e.slice(1) : null] : wrong('consp', e)));
}
function mapGet(m, k, d) {
  if (m instanceof HashTable) { const e = m.map.get(hashKeyOf(m, k)); return e ? e[1] : d; }
  if (isVec(m)) return isInt(k) && k >= 0 && k < m.length ? m[k] : d;
  if (isPlist(m)) { for (let i = 0; i < m.length; i += 2) if (eq(m[i], k)) return m[i + 1] ?? null; return d; }
  for (const e of mapPairs(m)) if (equal(e[0], k)) return e[1];
  return d;
}
/** Compares version strings the way string-version-lessp does: runs of digits as numbers. */
function versionLess(a, b) {
  const re = /(\d+)|(\D+)/g;
  const ta = a.match(re) ?? []; const tb = b.match(re) ?? [];
  for (let i = 0; i < Math.min(ta.length, tb.length); i++) {
    const x = ta[i]; const y = tb[i];
    if (/^\d/.test(x) && /^\d/.test(y)) { const dx = BigInt(x); const dy = BigInt(y); if (dx !== dy) return dx < dy; } else if (x !== y) return x < y;
  }
  return ta.length < tb.length;
}
