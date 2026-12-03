// The Common Lisp and subr-x forms the interpreter's Lisp adds to elisp.js: cl-loop, pcase and its relatives, destructuring, cl-case and
// cl-typecase, local functions, macros, cl-defstruct, threading and the if-let family. Written from the Emacs Lisp and cl-lib manuals'
// descriptions and checked against Emacs 30.1 results; no Emacs source was read.

import { isSym, sym as mkSym } from './lisp-read.js';
import { isFlo, isInt, isNum } from './lisp-num.js';
import { Pair, HashTable, truthy, show, fail, equal, eql, eq, cons, car, cdr, datum } from './lisp-lib.js';

const nameOf = (x) => (isSym(x) ? x.sym : x === null ? 'nil' : x === true ? 't' : null);
const isList = (x) => x === null || (Array.isArray(x) && !x.vector);
const nilIf = (a) => (a.length ? a : null);
/** A list value as its elements and a non-list tail (null for a proper list); null when it is not a list at all. */
export function listParts(v) {
  if (v === null) return { items: [], tail: null };
  if (Array.isArray(v) && !v.vector) return { items: v, tail: null };
  if (v instanceof Pair) {
    const items = []; let r = v;
    while (r instanceof Pair) { items.push(r.car); r = r.cdr; }
    if (isList(r)) { items.push(...(r ?? [])); r = null; }
    return { items, tail: r };
  }
  return null;
}
const seqItems = (v) => (v === null ? [] : typeof v === 'string' ? [...v].map((c) => c.codePointAt(0)) : Array.isArray(v) ? v : (listParts(v)?.items ?? fail('wrong-type-argument', mkSym('sequencep'), v)));

class BlockExit { constructor(name, value) { this.name = name; this.value = value; } }

/** The type predicate cl-typep and cl-typecase use. */
export function typep(x, type) {
  if (Array.isArray(type) && !type.vector) {
    const head = nameOf(type[0]); const args = type.slice(1);
    if (head === 'or') return args.some((t) => typep(x, t));
    if (head === 'and') return args.every((t) => typep(x, t));
    if (head === 'not') return !typep(x, args[0]);
    if (head === 'member' || head === 'cl-member') return args.some((a) => eql(x, datum(a)));
    if (head === 'eql') return eql(x, datum(args[0]));
    if (head === 'integer' || head === 'float' || head === 'number' || head === 'real') {
      if (!typep(x, mkSym(head))) return false;
      const v = isFlo(x) ? x.f : Number(x);
      const lo = args[0]; const hi = args[1];
      return (nameOf(lo) === '*' || lo === undefined || v >= Number(lo)) && (nameOf(hi) === '*' || hi === undefined || v <= Number(hi));
    }
    return false;
  }
  const n = nameOf(type);
  const t = {
    integer: () => isInt(x), fixnum: () => isInt(x) && Math.abs(Number(x)) < 2 ** 61, bignum: () => isInt(x) && Math.abs(Number(x)) >= 2 ** 61, natnum: () => isInt(x) && x >= 0, float: () => isFlo(x), number: () => isNum(x), real: () => isNum(x),
    string: () => typeof x === 'string', symbol: () => x === null || x === true || isSym(x), keyword: () => isSym(x) && x.sym.startsWith(':'), null: () => x === null, boolean: () => x === null || x === true,
    list: () => isList(x) || x instanceof Pair, cons: () => x instanceof Pair || (Array.isArray(x) && !x.vector && x.length > 0), atom: () => !(x instanceof Pair || (Array.isArray(x) && !x.vector && x.length > 0)),
    vector: () => Array.isArray(x) && x.vector === true, sequence: () => isList(x) || x instanceof Pair || Array.isArray(x) || typeof x === 'string', array: () => (Array.isArray(x) && x.vector === true) || typeof x === 'string',
    character: () => isInt(x) && x >= 0 && x <= 0x3fffff, function: () => !!(x && (x.lambda || x.subr || x.native)), 'hash-table': () => x instanceof HashTable, t: () => true, nil: () => false,
  }[n];
  if (t) return t();
  if (x && x.struct === n) return true;
  return fail('error', `Unknown type ${n}`);
}

/** A lambda list with &optional, &rest, &key and &aux, bound to a list of argument values. */
function parseLambdaList(list, owner) {
  const spec = { req: [], opt: [], rest: null, key: [], aux: [], allowOther: false, list: owner ?? list };
  let mode = 'req';
  const items = listParts(list);
  const l = items ? items.items : [list];
  for (const p of l) {
    const n = nameOf(p);
    if (n === '&optional') { mode = 'opt'; continue; }
    if (n === '&rest' || n === '&body') { mode = 'rest'; continue; }
    if (n === '&key') { mode = 'key'; continue; }
    if (n === '&aux') { mode = 'aux'; continue; }
    if (n === '&allow-other-keys') { spec.allowOther = true; continue; }
    if (n === '&whole' || n === '&environment') continue;
    if (mode === 'req') spec.req.push(p);
    else if (mode === 'rest') spec.rest = p;
    else {
      const [target, def, svar] = Array.isArray(p) && !p.vector ? p : [p];
      if (mode === 'opt') spec.opt.push({ pat: target, def, svar });
      else if (mode === 'aux') spec.aux.push({ pat: target, def });
      else {
        const named = Array.isArray(target) && !target.vector;
        const kw = named ? nameOf(target[0]) : `:${nameOf(target)}`;
        spec.key.push({ kw, pat: named ? target[1] : target, def, svar });
      }
    }
  }
  if (items?.tail !== null && items) spec.rest = items.tail;
  return spec;
}

export function installForms(h) {
  const { SPECIAL, FUNCS, PLACES, ev, evalBody, callFn, globals, defs, over, macros, lookup, placeOf, tick } = h;
  const frame = (up, entries = []) => ({ vars: new Map(entries), up });
  const setVar = (name, value, env) => { (lookup(name, env)?.vars ?? globals).set(name, value); };
  const fnValue = (f, env) => (Array.isArray(f) && nameOf(f[0]) === 'function' ? ev(f, env) : f && f.quote !== undefined ? ev(f, env) : ev(f, env));
  const spliceBody = (body) => (body.length === 1 ? body[0] : [mkSym('progn'), ...body]);

  // ---- binding a value to a pattern or lambda list ------------------------------------------------------------------------------------------
  /** Binds the arguments to the lambda list SPEC in VARS. `strict` signals wrong-number-of-arguments as cl-destructuring-bind does. */
  function bindSpec(spec, args, vars, env, strict) {
    const scope = frame(env); scope.vars = vars;
    const evalIn = (form) => ev(form, scope);
    let i = 0;
    const bindOne = (pat, value) => { if (isSym(pat) || pat === null || pat === true) vars.set(nameOf(pat), value); else bindSpec(parseLambdaList(pat), seqItems(value ?? null), vars, env, strict); };
    for (const p of spec.req) {
      if (i >= args.length && strict) fail('wrong-number-of-arguments', spec.list, args.length);
      bindOne(p, i < args.length ? args[i] : null); i++;
    }
    for (const o of spec.opt) {
      const given = i < args.length;
      bindOne(o.pat, given ? args[i] : o.def === undefined ? null : evalIn(o.def));
      if (o.svar !== undefined) vars.set(nameOf(o.svar), given ? true : null);
      i++;
    }
    const rest = args.slice(i);
    if (spec.rest !== null) bindOne(spec.rest, nilIf(rest));
    else if (spec.key.length === 0 && rest.length > 0 && strict) fail('wrong-number-of-arguments', spec.list, args.length);
    if (spec.key.length) {
      for (const k of spec.key) {
        let found = -1;
        for (let j = 0; j + 1 < rest.length + 1; j += 2) if (isSym(rest[j]) && rest[j].sym === k.kw) { found = j; break; }
        const given = found >= 0;
        bindOne(k.pat, given ? rest[found + 1] ?? null : k.def === undefined ? null : evalIn(k.def));
        if (k.svar !== undefined) vars.set(nameOf(k.svar), given ? true : null);
      }
      if (!spec.allowOther && strict) for (let j = 0; j < rest.length; j += 2) if (!spec.key.some((k) => isSym(rest[j]) && rest[j].sym === k.kw)) fail('error', `Keyword argument ${show(rest[j], true)} not one of (${spec.key.map((k) => k.kw).join(' ')})`);
    }
    for (const a of spec.aux) vars.set(nameOf(a.pat), a.def === undefined ? null : evalIn(a.def));
    return vars;
  }
  const binderOf = (list, env) => { const spec = parseLambdaList(list); return (args) => bindSpec(spec, args, new Map(), env, true); };

  // ---- pcase -------------------------------------------------------------------------------------------------------------------------------
  const uncons = (v) => { const p = listParts(v); return p; };
  /** Matches VALUE against a pcase pattern, adding the variables it binds to VARS; `lenient` is pcase-let's: a mismatch binds nil. */
  function match(pat, value, vars, env, lenient = false) {
    const scope = () => frame(env, [...vars]);
    if (pat === null) return value === null;
    if (pat === true) return true;
    if (typeof pat === 'string') return typeof value === 'string' && pat === value;
    if (typeof pat === 'number' || typeof pat === 'bigint' || isFlo(pat)) return isNum(value) && equal(datum(pat), value);
    if (pat && pat.quote !== undefined) return equal(datum(pat.quote), value) || (isSym(pat.quote) && isSym(value) && pat.quote.sym === value.sym);
    if (isSym(pat)) {
      const n = pat.sym;
      if (n === '_') return true;
      if (n.startsWith(':')) return isSym(value) && value.sym === n;
      vars.set(n, value); return true;
    }
    if (!Array.isArray(pat)) return false;
    const head = nameOf(pat[0]);
    if (head === 'quote') return equal(datum(pat[1]), value) || (isSym(pat[1]) && isSym(value) && pat[1].sym === value.sym);
    if (head === '`') return qmatch(pat[1], value, vars, env, lenient);
    if (head === 'pred') {
      let f = pat[1]; let negate = false;
      if (Array.isArray(f) && nameOf(f[0]) === 'not') { negate = true; f = f[1]; }
      const r = truthy(callPat(f, value, scope()));
      return negate ? !r : r;
    }
    if (head === 'guard') return truthy(ev(pat[1], scope()));
    if (head === 'and') { for (const p of pat.slice(1)) if (!match(p, value, vars, env, lenient)) return false; return true; }
    if (head === 'or') {
      for (const p of pat.slice(1)) { const tmp = new Map(vars); if (match(p, value, tmp, env, lenient)) { for (const [k, v] of tmp) vars.set(k, v); return true; } }
      return false;
    }
    if (head === 'app') return match(pat[2], callPat(pat[1], value, scope()), vars, env, lenient);
    if (head === 'cl-type') return typep(value, pat[1]);
    if (head === 'let') return match(pat[1], ev(pat[2], scope()), vars, env, lenient);
    return fail('error', `Unknown pattern ‘${show(datum(pat), true)}’`);
  }
  /** Calls the function a pred or app pattern names: a symbol, a lambda, or a call with the value as its last argument. */
  function callPat(f, value, scope) {
    if (isSym(f)) return callFn(f, [value]);
    if (f && f.quote !== undefined) return callFn(datum(f.quote), [value]);
    if (Array.isArray(f) && nameOf(f[0]) === 'lambda') return callFn(ev(f, scope), [value]);
    if (Array.isArray(f) && nameOf(f[0]) === 'function') return callFn(ev(f, scope), [value]);
    if (Array.isArray(f)) return callFn(f[0], [...f.slice(1).map((x) => ev(x, scope)), value]);
    return fail('error', 'Unknown pred');
  }
  function qmatch(q, value, vars, env, lenient) {
    if (Array.isArray(q) && !q.vector) {
      if (nameOf(q[0]) === ',' && q.length === 2) return match(q[1], value, vars, env, lenient);
      const parts = listParts(value);
      if (!parts) return lenient;
      const items = parts.items;
      const hasTail = q.tail !== undefined;
      if (!lenient && !hasTail && items.length !== q.length) return false;
      if (!lenient && hasTail && items.length < q.length) return false;
      for (let i = 0; i < q.length; i++) if (!qmatch(q[i], i < items.length ? items[i] : null, vars, env, lenient) && !lenient) return false;
      if (hasTail) {
        const restItems = items.slice(q.length);
        const rest = parts.tail !== null ? (restItems.length ? restItems.reduceRight((acc, x) => cons(x, acc), parts.tail) : parts.tail) : nilIf(restItems);
        return qmatch(q.tail, rest, vars, env, lenient);
      }
      return true;
    }
    if (Array.isArray(q) && q.vector) {
      if (!(Array.isArray(value) && value.vector)) return lenient;
      if (!lenient && value.length !== q.length) return false;
      for (let i = 0; i < q.length; i++) if (!qmatch(q[i], i < value.length ? value[i] : null, vars, env, lenient) && !lenient) return false;
      return true;
    }
    if (q && q.quote !== undefined) return equal(datum(q), value);
    if (isSym(q)) return isSym(value) && value.sym === q.sym;
    if (q === null) return value === null;
    return equal(datum(q), value) || lenient;
  }
  SPECIAL.pcase = (a, env) => {
    const value = ev(a[0], env);
    for (const clause of a.slice(1)) {
      const vars = new Map();
      if (match(clause[0], value, vars, env)) return evalBody(clause.slice(1), frame(env, [...vars]));
    }
    return null;
  };
  SPECIAL['pcase-exhaustive'] = (a, env) => {
    const value = ev(a[0], env);
    for (const clause of a.slice(1)) { const vars = new Map(); if (match(clause[0], value, vars, env)) return evalBody(clause.slice(1), frame(env, [...vars])); }
    return fail('error', `No clause matching ‘${show(value, true)}’`);
  };
  SPECIAL['pcase-let*'] = (a, env) => {
    let scope = env;
    for (const [pat, init] of a[0]) { const vars = new Map(); match(pat, ev(init, scope), vars, scope, true); scope = frame(scope, [...vars]); }
    return evalBody(a.slice(1), scope);
  };
  SPECIAL['pcase-let'] = (a, env) => {
    const vars = new Map();
    for (const [pat, init] of a[0]) match(pat, ev(init, env), vars, env, true);
    return evalBody(a.slice(1), frame(env, [...vars]));
  };
  SPECIAL['pcase-dolist'] = (a, env) => {
    const [pat, list] = a[0];
    for (const x of seqItems(ev(list, env))) { const vars = new Map(); match(pat, x, vars, env, true); evalBody(a.slice(1), frame(env, [...vars])); }
    return null;
  };
  SPECIAL['pcase-setq'] = (a, env) => {
    for (let i = 0; i < a.length; i += 2) { const vars = new Map(); match(a[i], ev(a[i + 1], env), vars, env, true); for (const [k, v] of vars) setVar(k, v, env); }
    return null;
  };
  SPECIAL['pcase-lambda'] = (a, env) => {
    const params = a[0];
    return { lambda: params.map((p) => nameOf(p) ?? '_'), body: a.slice(1), env, bind: (args) => {
      const vars = new Map(); let i = 0; let rest = false;
      for (const p of params) {
        const n = nameOf(p);
        if (n === '&optional') continue;
        if (n === '&rest') { rest = true; continue; }
        if (rest) { vars.set(nameOf(p), nilIf(args.slice(i))); break; }
        if (n !== null) vars.set(n, args[i] ?? null); else match(p, args[i] ?? null, vars, env, true);
        i++;
      }
      return vars;
    } };
  };

  // ---- destructuring and sequences ------------------------------------------------------------------------------------------------------------
  SPECIAL['cl-destructuring-bind'] = (a, env) => {
    const spec = parseLambdaList(a[0]);
    const value = ev(a[1], env);
    const parts = listParts(value);
    if (!parts) fail('wrong-type-argument', mkSym('listp'), value);
    return evalBody(a.slice(2), { vars: bindSpec(spec, parts.items, new Map(), env, true), up: env });
  };
  SPECIAL['seq-let'] = (a, env) => {
    const names = a[0]; const items = seqItems(ev(a[1], env));
    const vars = new Map(); let i = 0;
    for (let k = 0; k < names.length; k++) {
      const n = nameOf(names[k]);
      if (n === '&rest') { vars.set(nameOf(names[k + 1]), nilIf(items.slice(i))); break; }
      if (isSym(names[k])) vars.set(n, items[i] ?? null); else match(names[k], items[i] ?? null, vars, env, true);
      i++;
    }
    return evalBody(a.slice(2), frame(env, [...vars]));
  };
  SPECIAL['seq-doseq'] = (a, env) => { const [v, seq] = a[0]; const s = ev(seq, env); for (const x of seqItems(s)) evalBody(a.slice(1), frame(env, [[nameOf(v), x]])); return s; };
  SPECIAL['cl-multiple-value-bind'] = (a, env) => {
    const items = seqItems(ev(a[1], env)); const vars = new Map();
    a[0].forEach((n, i) => vars.set(nameOf(n), items[i] ?? null));
    return evalBody(a.slice(2), frame(env, [...vars]));
  };
  SPECIAL['let-alist'] = (a, env) => {
    const alist = ev(a[0], env);
    const names = new Set();
    const scan = (f) => {
      if (isSym(f)) { if (/^\.[^.\s]/.test(f.sym)) names.add(f.sym); } else if (Array.isArray(f)) { for (const x of f) scan(x); if (f.tail !== undefined) scan(f.tail); } else if (f && f.quote !== undefined) scan(f.quote);
    };
    for (const f of a.slice(1)) scan(f);
    const look = (list, key) => { for (const e of listParts(list)?.items ?? []) if ((e instanceof Pair || (Array.isArray(e) && !e.vector && e.length)) && eq(car(e), mkSym(key))) return cdr(e); return null; };
    const vars = new Map();
    for (const n of names) vars.set(n, n.slice(1).split('.').reduce((acc, key) => look(acc, key), alist));
    return evalBody(a.slice(1), frame(env, [...vars]));
  };

  // ---- case and typecase ---------------------------------------------------------------------------------------------------------------------
  const caseKeys = (k) => (Array.isArray(k) && !k.vector ? k.map(datum) : k === null ? [] : [datum(k)]);
  const caseLike = (exhaustive) => (a, env) => {
    const key = ev(a[0], env);
    const all = [];
    for (const c of a.slice(1)) {
      const dflt = nameOf(c[0]) === 't' || nameOf(c[0]) === 'otherwise';
      if (dflt) return evalBody(c.slice(1), env);
      const ks = caseKeys(c[0]); all.push(...ks);
      if (ks.some((k) => eql(k, key))) return evalBody(c.slice(1), env);
    }
    return exhaustive ? fail('error', `cl-ecase failed: ${show(key, true)}, ${show(nilIf(all), true)}`) : null;
  };
  SPECIAL['cl-case'] = caseLike(false); SPECIAL['cl-ecase'] = caseLike(true);
  const typecaseLike = (exhaustive) => (a, env) => {
    const key = ev(a[0], env); const types = [];
    for (const c of a.slice(1)) {
      if (nameOf(c[0]) === 't' || nameOf(c[0]) === 'otherwise') return evalBody(c.slice(1), env);
      types.push(c[0]);
      if (typep(key, c[0])) return evalBody(c.slice(1), env);
    }
    return exhaustive ? fail('error', `cl-etypecase failed: ${show(key, true)}, ${show(datum(nilIf(types)), true)}`) : null;
  };
  SPECIAL['cl-typecase'] = typecaseLike(false); SPECIAL['cl-etypecase'] = typecaseLike(true);
  FUNCS['cl-typep'] = (x, type) => typep(x, datum(type));
  SPECIAL['cl-check-type'] = (a, env) => { const v = ev(a[0], env); return typep(v, a[1]) ? null : fail('wrong-type-argument', a[1], v, datum(a[0])); };
  SPECIAL['cl-the'] = (a, env) => ev(a[1], env);

  // ---- blocks, local functions, places ------------------------------------------------------------------------------------------------------
  const block = (name, body, env) => { try { return evalBody(body, env); } catch (e) { if (e instanceof BlockExit && e.name === name) return e.value; throw e; } };
  SPECIAL['cl-block'] = (a, env) => block(nameOf(a[0]), a.slice(1), env);
  SPECIAL['cl-return'] = (a, env) => { throw new BlockExit('nil', a.length ? ev(a[0], env) : null); };
  SPECIAL['cl-return-from'] = (a, env) => { throw new BlockExit(nameOf(a[0]), a.length > 1 ? ev(a[1], env) : null); };
  SPECIAL['cl-dolist'] = (a, env) => block('nil', [[mkSym('dolist'), ...a]], env);
  SPECIAL['cl-dotimes'] = (a, env) => block('nil', [[mkSym('dotimes'), ...a]], env);
  // cl-do: initialize all variables in parallel, test, run the body, then step them in parallel
  SPECIAL['cl-do'] = (a, env) => {
    const specs = a[0]; const [test, ...result] = a[1];
    let scope = frame(env, specs.map((s) => [nameOf(Array.isArray(s) ? s[0] : s), Array.isArray(s) && s[1] !== undefined ? ev(s[1], env) : null]));
    try {
      for (;;) {
        tick();
        if (truthy(ev(test, scope))) return evalBody(result, scope);
        evalBody(a.slice(2), scope);
        const next = specs.filter((s) => Array.isArray(s) && s.length > 2).map((s) => [nameOf(s[0]), ev(s[2], scope)]);
        scope = frame(env, [...scope.vars]); for (const [k, v] of next) scope.vars.set(k, v);
      }
    } catch (e) { if (e instanceof BlockExit && e.name === 'nil') return e.value; throw e; }
  };
  const localFns = (a, env, recursive) => {
    const scope = { vars: new Map(), up: env, funs: new Map() };
    for (const f of a[0]) {
      const name = nameOf(f[0]);
      const params = f[1].map(nameOf);
      scope.funs.set(name, { lambda: params, body: f.slice(2), env: recursive ? scope : env, name });
    }
    return evalBody(a.slice(1), scope);
  };
  SPECIAL['cl-flet'] = (a, env) => localFns(a, env, false);
  SPECIAL['cl-labels'] = (a, env) => localFns(a, env, true);
  SPECIAL['cl-letf'] = (a, env) => {
    const saved = [];
    try {
      for (const [place, value] of a[0]) {
        const p = placeOf(place, env); const old = (() => { try { return p.get(); } catch { return null; } })();
        saved.push([p, old]);
        p.set(value === undefined ? old : ev(value, env));
      }
      return evalBody(a.slice(1), env);
    } finally { for (const [p, old] of saved.reverse()) p.set(old); }
  };
  SPECIAL['cl-letf*'] = SPECIAL['cl-letf'];
  SPECIAL['cl-pushnew'] = (a, env) => { const v = ev(a[0], env); const p = placeOf(a[1], env); const cur = p.get() ?? null; return (listParts(cur)?.items ?? []).some((x) => eql(x, v)) ? cur : p.set(cons(v, cur)); };
  SPECIAL['cl-callf'] = (a, env) => { const p = placeOf(a[1], env); const f = a[0]; const rest = a.slice(2).map((x) => ev(x, env)); return p.set(isSym(f) ? callFn(f, [p.get() ?? null, ...rest]) : callFn(ev(f, env), [p.get() ?? null, ...rest])); };
  SPECIAL['cl-rotatef'] = (a, env) => { const ps = a.map((x) => placeOf(x, env)); const vs = ps.map((p) => p.get() ?? null); ps.forEach((p, i) => p.set(vs[(i + 1) % vs.length])); return null; };
  SPECIAL['cl-shiftf'] = (a, env) => { const ps = a.map((x) => placeOf(x, env)); const vs = ps.map((p) => p.get() ?? null); ps.slice(0, -1).forEach((p, i) => p.set(vs[i + 1])); return vs[0]; };
  SPECIAL['cl-psetq'] = (a, env) => { const vs = []; for (let i = 0; i < a.length; i += 2) vs.push([a[i], ev(a[i + 1], env)]); for (const [n, v] of vs) setVar(nameOf(n), v, env); return null; };
  SPECIAL.psetq = SPECIAL['cl-psetq'];
  SPECIAL['with-memoization'] = (a, env) => { const p = placeOf(a[0], env); const cur = p.get() ?? null; return truthy(cur) ? cur : p.set(evalBody(a.slice(1), env)); };
  SPECIAL.dlet = (a, env) => {
    const saved = [];
    try {
      const vals = a[0].map((b) => [nameOf(Array.isArray(b) ? b[0] : b), Array.isArray(b) && b[1] !== undefined ? ev(b[1], env) : null]);
      for (const [n, v] of vals) { saved.push([n, globals.has(n), globals.get(n)]); globals.set(n, v); }
      return evalBody(a.slice(1), env);
    } finally { for (const [n, had, v] of saved.reverse()) { if (had) globals.set(n, v); else globals.delete(n); } }
  };
  SPECIAL.letrec = (a, env) => {
    const scope = frame(env);
    for (const b of a[0]) scope.vars.set(nameOf(Array.isArray(b) ? b[0] : b), null);
    for (const b of a[0]) if (Array.isArray(b) && b[1] !== undefined) scope.vars.set(nameOf(b[0]), ev(b[1], scope));
    return evalBody(a.slice(1), scope);
  };
  SPECIAL.defcustom = (a, env) => { const n = nameOf(a[0]); if (!globals.has(n)) globals.set(n, ev(a[1], env)); return a[0]; };
  SPECIAL['defvar-local'] = SPECIAL.defcustom;
  SPECIAL['thread-first'] = (a, env) => { let form = a[0]; for (const step of a.slice(1)) form = Array.isArray(step) ? [step[0], form, ...step.slice(1)] : [step, form]; return ev(form, env); };
  SPECIAL['thread-last'] = (a, env) => { let form = a[0]; for (const step of a.slice(1)) form = Array.isArray(step) ? [...step, form] : [step, form]; return ev(form, env); };
  SPECIAL['ignore-error'] = (a, env) => { try { return evalBody(a.slice(1), env); } catch (e) { if (e && e.cond !== undefined && (nameOf(a[0]) === e.cond || nameOf(a[0]) === 'error')) return null; throw e; } };
  SPECIAL['with-demoted-errors'] = (a, env) => {
    try { return evalBody(a.slice(1), env); } catch (e) {
      if (!e || e.cond === undefined) throw e;
      const fmt = typeof a[0] === 'string' ? a[0] : 'Error: %S';
      FUNCS.message(fmt, [{ sym: e.cond }, ...(e.data ?? [])]); return null;
    }
  };

  // ---- if-let and friends ---------------------------------------------------------------------------------------------------------------------
  // A binding list is ((VAR VALUE) ...); a single (VAR VALUE) with a symbol first stands for ((VAR VALUE)).
  const letSpecs = (spec) => (Array.isArray(spec) && spec.length === 2 && isSym(spec[0]) ? [spec] : spec ?? []);
  const letStar = (spec, env, ifFail, ifPass, single) => {
    const scope = frame(env);
    let last = true;
    for (const b of single ? [spec] : letSpecs(spec)) {
      let v;
      if (Array.isArray(b) && b.length >= 2) { v = ev(b[1], scope); if (truthy(v)) scope.vars.set(nameOf(b[0]), v); }
      else { v = ev(Array.isArray(b) ? b[0] : b, scope); }
      if (!truthy(v)) return ifFail();
      last = v;
    }
    return ifPass(scope, last);
  };
  for (const n of ['if-let', 'if-let*']) SPECIAL[n] = (a, env) => letStar(a[0], env, () => evalBody(a.slice(2), env), (scope) => ev(a[1], scope));
  for (const n of ['when-let', 'when-let*']) SPECIAL[n] = (a, env) => letStar(a[0], env, () => null, (scope) => evalBody(a.slice(1), scope));
  SPECIAL['and-let*'] = (a, env) => letStar(a[0], env, () => null, (scope, last) => (a.length > 1 ? evalBody(a.slice(1), scope) : last));
  SPECIAL['while-let'] = (a, env) => { for (;;) { tick(); const r = letStar(a[0], env, () => undefined, (scope) => { evalBody(a.slice(1), scope); return true; }); if (r === undefined) return null; } };

  // ---- macros ---------------------------------------------------------------------------------------------------------------------------------
  SPECIAL.defmacro = (a, env) => { macros.set(nameOf(a[0]), { bind: binderOf(a[1], env), body: a.slice(2).filter((x, i) => !(i === 0 && typeof x === 'string' && a.length > 3)), params: a[1] }); return a[0]; };
  SPECIAL['cl-defmacro'] = SPECIAL.defmacro;
  const expandOnce = (form, env) => {
    if (!Array.isArray(form) || form.vector || form.length === 0 || !isSym(form[0])) return { form, done: true };
    const n = form[0].sym; const args = form.slice(1);
    const m = macros.get(n);
    if (m) return { form: datum(evalBody(m.body, { vars: m.bind(args.map(datum)), up: null })), done: false };
    const b = BUILTIN_MACROS[n];
    return b ? { form: b(args), done: false } : { form, done: true };
  };
  const sy = mkSym;
  const BUILTIN_MACROS = {
    when: (a) => [sy('if'), a[0], [sy('progn'), ...a.slice(1)]],
    unless: (a) => [sy('if'), a[0], null, ...a.slice(1)],
    push: (a) => [sy('setq'), a[1], [sy('cons'), a[0], a[1]]],
    dolist: (a) => [sy('let'), [[sy('tail'), a[0][1]]], [sy('while'), sy('tail'), [sy('let'), [[a[0][0], [sy('car'), sy('tail')]]], ...a.slice(1), [sy('setq'), sy('tail'), [sy('cdr'), sy('tail')]]]]],
  };
  FUNCS.macroexpand = (form) => { let f = form; for (let i = 0; i < 100; i++) { const r = expandOnce(f, null); if (r.done) return f; f = r.form; } return f; };
  FUNCS['macroexpand-1'] = (form) => expandOnce(form, null).form;
  FUNCS['macroexpand-all'] = (form) => { const walk = (f) => { const e = FUNCS.macroexpand(f); return Array.isArray(e) && !e.vector ? e.map((x, i) => (i === 0 ? x : walk(x))) : e; }; return walk(form); };

  // ---- functions as values ---------------------------------------------------------------------------------------------------------------------
  const SPECIAL_FORMS = new Set(['quote', 'function', 'progn', 'if', 'cond', 'and', 'or', 'let', 'let*', 'setq', 'while', 'catch', 'unwind-protect', 'condition-case', 'save-excursion', 'save-restriction', 'defvar', 'defconst', 'prog1', 'prog2', 'setq-default']);
  const isMacroName = (n) => macros.has(n) || (SPECIAL[n] !== undefined && !SPECIAL_FORMS.has(n));
  const exists = (n) => over.has(n) || defs.has(n) || FUNCS[n] !== undefined || SPECIAL[n] !== undefined || macros.has(n);
  FUNCS['default-boundp'] = (x) => globals.has(nameOf(x));
  FUNCS['intern-soft'] = (x) => { const n = typeof x === 'string' ? x : nameOf(x); return globals.has(n) || exists(n) ? mkSym(n) : null; };
  FUNCS['special-form-p'] = (x) => isSym(x) && SPECIAL_FORMS.has(x.sym);
  FUNCS['macrop'] = (x) => isSym(x) && isMacroName(x.sym) && !SPECIAL_FORMS.has(x.sym);
  FUNCS['subrp'] = (x) => !!(x && x.subr);
  FUNCS.functionp = (x) => (x && (x.lambda || x.subr || x.native) ? true : isSym(x) ? (over.has(x.sym) || defs.has(x.sym) || FUNCS[x.sym] !== undefined) && !isMacroName(x.sym) : false);
  FUNCS.fboundp = (x) => isSym(x) && exists(x.sym);
  FUNCS['symbol-function'] = (x) => {
    const n = nameOf(x);
    if (over.has(n)) return over.get(n);
    const d = defs.get(n);
    if (d) return { lambda: d.params ?? [], body: d.body, env: d.env ?? null, name: n, bind: d.bind, doc: d.doc, defun: true };
    if (macros.has(n)) return null;
    if (FUNCS[n] !== undefined || SPECIAL[n] !== undefined) return { subr: n };
    return null;
  };
  FUNCS['indirect-function'] = (x) => (isSym(x) ? FUNCS['symbol-function'](x) : x);
  FUNCS.fset = (name, def) => { over.set(nameOf(name), def); return def; };
  FUNCS.fmakunbound = (name) => { over.delete(nameOf(name)); defs.delete(nameOf(name)); return name; };
  FUNCS.documentation = (name) => { const d = defs.get(nameOf(name)); return d?.doc ?? null; };
  FUNCS['func-arity'] = (f) => {
    const fn = isSym(f) ? FUNCS['symbol-function'](f) : f;
    if (!fn || !fn.lambda) return fail('error', 'func-arity is only known for functions defined in Lisp');
    const spec = fn.bind ? null : fn.lambda;
    const list = spec ?? [];
    let min = 0; let max = 0; let mode = 'req';
    for (const p of list) { if (p === '&optional') { mode = 'opt'; continue; } if (p === '&rest') { max = mkSym('many'); break; } if (mode === 'req') min++; max++; }
    return cons(min, max);
  };
  PLACES['symbol-function'] = (args, env) => { const n = ev(args[0], env); return { get: () => FUNCS['symbol-function'](n), set: (v) => FUNCS.fset(n, v) }; };
  PLACES['symbol-value'] = (args, env) => { const n = nameOf(ev(args[0], env)); return { get: () => (globals.has(n) ? globals.get(n) : fail('void-variable', mkSym(n))), set: (v) => { globals.set(n, v); return v; } }; };
  PLACES['map-elt'] = (args, env) => {
    const holder = placeOf(args[0], env); const k = ev(args[1], env);
    return { get: () => FUNCS['map-elt'](holder.get() ?? null, k), set: (v) => {
      const m = holder.get() ?? null;
      if (m instanceof HashTable) FUNCS.puthash(k, v, m);
      else if (Array.isArray(m) && m.vector) m[k] = v;
      else { const e = (listParts(m)?.items ?? []).find((x) => (x instanceof Pair && equal(x.car, k)) || (Array.isArray(x) && !x.vector && x.length && equal(x[0], k))); if (e instanceof Pair) e.cdr = v; else if (e) { e.length = 1; e.push(...(isList(v) ? v ?? [] : [v])); } else holder.set(cons(cons(k, v), m)); }
      return v;
    } };
  };
  PLACES.elt = (args, env) => { const s = ev(args[0], env); const i = ev(args[1], env); return { get: () => FUNCS.elt(s, i), set: (v) => { if (Array.isArray(s)) s[i] = v; else fail('wrong-type-argument', mkSym('sequencep'), s); return v; } }; };
  PLACES.cadr = (args, env) => { const c = ev(args[0], env); return { get: () => FUNCS.cadr(c), set: (v) => { FUNCS.setcar(cdr(c), v); return v; } }; };
  PLACES['plist-get'] = (args, env) => {
    const holder = placeOf(args[0], env); const k = ev(args[1], env);
    return { get: () => FUNCS['plist-get'](holder.get() ?? null, k), set: (v) => { holder.set(FUNCS['plist-put'](holder.get() ?? null, k, v)); return v; } };
  };

  // ---- cl-defun and cl-defstruct ---------------------------------------------------------------------------------------------------------------
  SPECIAL['cl-defun'] = (a, env) => {
    const n = nameOf(a[0]);
    const body = a.slice(2); const doc = typeof body[0] === 'string' && body.length > 1 ? body[0] : undefined;
    defs.set(n, { params: [], bind: binderOf(a[1], env), body: doc === undefined ? body : body.slice(1), env, doc });
    return a[0];
  };
  class Struct { constructor(type, names, values) { this.struct = type; this.names = names; this.values = values; } }
  SPECIAL['cl-defstruct'] = (a) => {
    const head = a[0]; const name = nameOf(Array.isArray(head) ? head[0] : head);
    const opts = Array.isArray(head) ? head.slice(1) : [];
    const slots = a.slice(1).filter((s) => !(typeof s === 'string')).map((s) => (Array.isArray(s) ? { name: nameOf(s[0]), def: s[1] } : { name: nameOf(s), def: undefined }));
    const names = slots.map((s) => s.name);
    const ctors = opts.filter((o) => Array.isArray(o) && nameOf(o[0]) === ':constructor');
    const keyArgs = parseLambdaList([sy('&key'), ...slots.map((s) => (s.def === undefined ? sy(s.name) : [sy(s.name), s.def]))]);
    const custom = ctors.filter((c) => c.length > 1);
    const plain = ctors.filter((c) => c.length === 1);
    const makerNames = plain.length ? plain.map((c) => nameOf(c[0])) : custom.length ? [] : [`make-${name}`];
    const defineCtor = (ctorName, spec) => {
      FUNCS[ctorName] = (...args) => {
        const vars = bindSpec(spec, args, new Map(), null, true);
        const values = slots.map((s) => (vars.has(s.name) ? vars.get(s.name) : s.def === undefined ? null : ev(s.def, frame(null, [...vars]))));
        return new Struct(name, names, values);
      };
    };
    for (const c of custom) defineCtor(nameOf(c[1]), parseLambdaList(c[2] ?? [sy('&key'), ...names.map(sy)]));
    for (const m of makerNames) defineCtor(m, keyArgs);
    FUNCS[`${name}-p`] = (x) => !!(x && x.struct === name);
    FUNCS[`copy-${name}`] = (x) => new Struct(name, names, [...x.values]);
    names.forEach((slot, i) => {
      const acc = `${name}-${slot}`;
      FUNCS[acc] = (x) => (x && x.struct === name ? x.values[i] : fail('wrong-type-argument', mkSym(name), x));
      PLACES[acc] = (args, env) => { const x = ev(args[0], env); return { get: () => FUNCS[acc](x), set: (v) => { if (!(x && x.struct === name)) fail('wrong-type-argument', mkSym(name), x); x.values[i] = v; return v; } }; };
    });
    return a[0];
  };

  // ---- cl-loop ---------------------------------------------------------------------------------------------------------------------------------
  function runLoop(clauses, env) {
    const scope = frame(env);
    let i = 0;
    const word = () => (isSym(clauses[i]) ? clauses[i].sym : null);
    const take = () => clauses[i++];
    const items = []; // the loop's steps in the order written
    const inits = []; // with clauses and initially forms
    const finals = []; let finalReturn;
    let hasFinalReturn = false;
    const bindPattern = (pat, value) => {
      if (isSym(pat) || pat === null) { if (pat !== null) scope.vars.set(pat.sym, value); return; }
      if (Array.isArray(pat)) {
        const parts = listParts(value) ?? { items: [], tail: null };
        pat.forEach((p, k) => bindPattern(p, parts.items[k] ?? null));
        if (pat.tail !== undefined) bindPattern(pat.tail, nilIf(parts.items.slice(pat.length)) ?? parts.tail);
      }
    };
    const evalHere = (f) => ev(f, scope);
    const parseClause = () => {
      const w = word();
      if (w === 'do' || w === 'doing') { take(); const forms = []; while (i < clauses.length && !isSym(clauses[i])) forms.push(take()); return { t: 'do', forms }; }
      if (['collect', 'collecting', 'append', 'appending', 'nconc', 'nconcing', 'concat', 'vconcat', 'sum', 'summing', 'count', 'counting', 'maximize', 'maximizing', 'minimize', 'minimizing'].includes(w)) {
        take(); const form = take(); let into = null;
        if (word() === 'into') { take(); into = take().sym; }
        return { t: 'acc', kind: w.replace(/ing$/, '').replace(/^(collect|append|nconc|sum|count|maximize|minimize)$/, '$1'), form, into };
      }
      if (w === 'when' || w === 'if' || w === 'unless') {
        take(); const test = take(); const then = [parseClause()];
        while (word() === 'and') { take(); then.push(parseClause()); }
        let other = [];
        if (word() === 'else') { take(); other = [parseClause()]; while (word() === 'and') { take(); other.push(parseClause()); } }
        if (word() === 'end') take();
        return { t: 'cond', test, neg: w === 'unless', then, other };
      }
      if (w === 'until' || w === 'while' || w === 'always' || w === 'never' || w === 'thereis') { take(); return { t: w, form: take() }; }
      if (w === 'return') { take(); return { t: 'return', form: take() }; }
      return fail('error', `Expected a cl-loop keyword, found ${show(datum(clauses[i]), false)}`);
    };
    let named = null;
    while (i < clauses.length) {
      const w = word();
      if (w === 'named') { take(); named = take().sym; continue; }
      if (w === 'with') {
        take();
        for (;;) { const pat = take(); let init = null; if (word() === '=') { take(); init = take(); } inits.push({ pat, init }); if (word() === 'and') { take(); continue; } break; }
        continue;
      }
      if (w === 'initially') { take(); if (word() === 'do') take(); const forms = []; while (i < clauses.length && !isSym(clauses[i])) forms.push(take()); inits.push({ forms }); continue; }
      if (w === 'finally') {
        take();
        if (word() === 'return') { take(); finalReturn = take(); hasFinalReturn = true; continue; }
        if (word() === 'do' || word() === 'doing') take();
        while (i < clauses.length && !isSym(clauses[i])) finals.push(take());
        continue;
      }
      if (w === 'repeat') { take(); const n = take(); items.push({ t: 'repeat', n, left: null }); continue; }
      if (w === 'for' || w === 'as') {
        take();
        for (;;) { items.push(parseFor()); if (word() === 'and') { take(); continue; } break; }
        continue;
      }
      items.push(parseClause());
    }
    function parseFor() {
      const pat = take(); const kind = word();
      if (kind === 'in' || kind === 'on') { take(); const form = take(); let by = null; if (word() === 'by') { take(); by = take(); } return { t: 'for-list', pat, on: kind === 'on', form, by }; }
      if (kind === 'across') { take(); return { t: 'for-seq', pat, form: take() }; }
      if (kind === 'in-ref' || kind === 'across-ref') return fail('error', `cl-loop: ${kind} is not supported`);
      if (kind === '=') { take(); const init = take(); let then; if (word() === 'then') { take(); then = take(); } return { t: 'for-eq', pat, init, then, hasThen: then !== undefined }; }
      if (kind === 'being') {
        take(); if (word() === 'the' || word() === 'each') take();
        const what = take().sym; if (word() === 'of' || word() === 'in') take(); const form = take();
        let using = null;
        if (word() === 'using') { take(); using = take(); }
        return { t: 'for-hash', pat, what, form, using };
      }
      // numeric: from/upfrom/downfrom, to/upto/below/downto/above, by
      const spec = { t: 'for-num', pat, from: undefined, to: undefined, by: undefined, down: false, excl: false };
      for (;;) {
        const k = word();
        if (k === 'from' || k === 'upfrom') { take(); spec.from = take(); } else if (k === 'downfrom') { take(); spec.from = take(); spec.down = true; }
        else if (k === 'to' || k === 'upto') { take(); spec.to = take(); } else if (k === 'below') { take(); spec.to = take(); spec.excl = true; }
        else if (k === 'downto') { take(); spec.to = take(); spec.down = true; } else if (k === 'above') { take(); spec.to = take(); spec.down = true; spec.excl = true; }
        else if (k === 'by') { take(); spec.by = take(); break; } else break;
      }
      return spec;
    }

    // run
    const acc = { list: [], any: false, kind: null, value: null, str: '', vec: [] };
    void named;
    const state = new Map();
    const bindInto = (name, value) => scope.vars.set(name, value);
    const accumulate = (c) => {
      const v = ev(c.form, scope);
      const kind = c.kind;
      const cur = c.into ? (scope.vars.get(c.into) ?? (kind === 'sum' || kind === 'count' ? 0 : null)) : null;
      const out = (x) => { if (c.into) bindInto(c.into, x); };
      if (kind === 'collect') { if (c.into) out(nilIf([...(listParts(cur)?.items ?? []), v])); else { acc.list.push(v); acc.kind ??= 'list'; } } else if (kind === 'append' || kind === 'nconc') {
        const add = listParts(v)?.items ?? (v === null ? [] : [v]);
        if (c.into) out(nilIf([...(listParts(cur)?.items ?? []), ...add])); else { acc.list.push(...add); acc.kind ??= 'list'; }
      } else if (kind === 'concat') { if (c.into) out((cur ?? '') + v); else { acc.str += v; acc.kind ??= 'str'; } } else if (kind === 'vconcat') {
        const add = seqItems(v);
        if (c.into) { const r = [...(cur ?? []), ...add]; r.vector = true; out(r); } else { acc.vec.push(...add); acc.kind ??= 'vec'; }
      } else if (kind === 'sum') { const next = FUNCS['+'](c.into ? cur : acc.value ?? 0, v); if (c.into) out(next); else { acc.value = next; acc.kind ??= 'num'; } } else if (kind === 'count') {
        const next = truthy(v) ? FUNCS['1+'](c.into ? cur : acc.value ?? 0) : (c.into ? cur : acc.value ?? 0);
        if (c.into) out(next); else { acc.value = next; acc.kind ??= 'num'; }
      } else if (kind === 'maximize' || kind === 'minimize') {
        const base = c.into ? scope.vars.get(c.into) ?? null : acc.value;
        const next = base === null || base === undefined ? v : FUNCS[kind === 'maximize' ? 'max' : 'min'](base, v);
        if (c.into) out(next); else { acc.value = next; acc.kind ??= 'num'; }
      }
    };
    class Stop { constructor(v) { this.v = v; } }
    class Done { constructor(v, early) { this.v = v; this.early = early; } }
    let flagged = null; // always/never/thereis result
    const exec = (c) => {
      if (c.t === 'do') { for (const f of c.forms) ev(f, scope); return; }
      if (c.t === 'acc') { accumulate(c); return; }
      if (c.t === 'cond') { const t = truthy(ev(c.test, scope)); const run = c.neg ? !t : t; for (const x of run ? c.then : c.other) exec(x); return; }
      if (c.t === 'until') { if (truthy(ev(c.form, scope))) throw new Stop(); return; }
      if (c.t === 'while') { if (!truthy(ev(c.form, scope))) throw new Stop(); return; }
      if (c.t === 'always') { if (!truthy(ev(c.form, scope))) throw new Done(null, true); flagged = true; return; }
      if (c.t === 'never') { if (truthy(ev(c.form, scope))) throw new Done(null, true); flagged = true; return; }
      if (c.t === 'thereis') { const v = ev(c.form, scope); if (truthy(v)) throw new Done(v, true); flagged = null; return; }
      if (c.t === 'return') throw new Done(ev(c.form, scope), true);
    };
    const forStep = (it, first) => {
      const key = it;
      if (it.t === 'repeat') { if (first) state.set(key, evalHere(it.n)); const left = state.get(key); if (left <= 0) throw new Stop(); state.set(key, left - 1); return; }
      if (it.t === 'for-list') {
        if (first) state.set(key, evalHere(it.form));
        const cur = state.get(key);
        const parts = listParts(cur);
        if (cur !== null && !parts) fail('wrong-type-argument', mkSym('listp'), cur);
        if (cur === null || parts.items.length === 0) throw new Stop();
        bindPattern(it.pat, it.on ? cur : parts.items[0]);
        state.set(key, it.by ? callFn(ev(it.by, scope), [cur]) : cdr(cur));
        return;
      }
      if (it.t === 'for-seq') {
        if (first) state.set(key, { seq: seqItems(evalHere(it.form)), at: 0 });
        const s = state.get(key); if (s.at >= s.seq.length) throw new Stop();
        bindPattern(it.pat, s.seq[s.at++]); return;
      }
      if (it.t === 'for-eq') {
        bindPattern(it.pat, first || !it.hasThen ? evalHere(it.init) : evalHere(it.then)); return;
      }
      if (it.t === 'for-hash') {
        if (first) {
          const h2 = evalHere(it.form);
          const entries = h2 instanceof HashTable ? [...h2.map.values()] : [];
          const keys = it.what.startsWith('hash-key') || it.what === 'hash-keys';
          state.set(key, { entries, at: 0, keys });
        }
        const s = state.get(key); if (s.at >= s.entries.length) throw new Stop();
        const [k, v] = s.entries[s.at++];
        bindPattern(it.pat, s.keys ? k : v);
        if (it.using) bindPattern(it.using[1], s.keys ? v : k);
        return;
      }
      if (it.t === 'for-num') {
        if (first) {
          const from = it.from === undefined ? 0 : evalHere(it.from);
          state.set(key, { cur: from, to: it.to === undefined ? undefined : evalHere(it.to), by: it.by === undefined ? 1 : evalHere(it.by), started: false });
        }
        const s = state.get(key);
        if (s.started) s.cur = it.down ? FUNCS['-'](s.cur, s.by) : FUNCS['+'](s.cur, s.by);
        s.started = true;
        if (s.to !== undefined) {
          const beyond = it.down ? (it.excl ? FUNCS['<='](s.cur, s.to) : FUNCS['<'](s.cur, s.to)) : (it.excl ? FUNCS['>='](s.cur, s.to) : FUNCS['>'](s.cur, s.to));
          if (beyond) throw new Stop();
        }
        bindPattern(it.pat, s.cur);
      }
    };
    const result = () => {
      if (hasFinalReturn) return ev(finalReturn, scope);
      if (flagged !== null || items.some((x) => x.t === 'always' || x.t === 'never')) return items.some((x) => x.t === 'always' || x.t === 'never') ? true : null;
      if (acc.kind === 'list') return nilIf(acc.list);
      if (acc.kind === 'str') return acc.str;
      if (acc.kind === 'vec') { const r = [...acc.vec]; r.vector = true; return r; }
      if (acc.kind === 'num') return acc.value;
      return null;
    };
    try {
      for (const w of inits) { if (w.forms) for (const f of w.forms) ev(f, scope); else bindPattern(w.pat, w.init === null ? null : ev(w.init, scope)); }
      let first = true;
      try {
        for (;;) {
          tick();
          for (const it of items) { if (it.t.startsWith('for') || it.t === 'repeat') forStep(it, first); else exec(it); }
          first = false;
        }
      } catch (e) {
        if (e instanceof Done) return e.v;
        if (!(e instanceof Stop)) throw e;
      }
      for (const f of finals) ev(f, scope);
      return result();
    } catch (e) {
      if (e instanceof Done) return e.v;
      throw e;
    }
  }
  SPECIAL['cl-loop'] = (a, env) => { try { return runLoop(a, env); } catch (e) { if (e instanceof BlockExit && e.name === 'nil') return e.value; throw e; } };
}
