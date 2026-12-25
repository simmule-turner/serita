// C-c ^ f: the key function and the compare function of a table sort, as Emacs Lisp: a name (upcase), a quoted or sharp-quoted name ('f, #'f) or a lambda.
// What the sort does follows the answers Emacs 30.1 gave in conformance 0.1.165 (the first comparison is made with the second row first, a key function that returns nil
// leaves the key as the text of the row from the field to the end of the line, the default compare is < for numbers and string< for text, a capital F asks the other way round).
// No Emacs source was read.

import { makeLisp, ElispError } from './elisp.js';
import { isSym, readForms } from './lisp-read.js';
import { errorMessage, cons, truthy, Pair } from './lisp-lib.js';

const FUNCALL = { sym: 'funcall' };
const FUNCTION = { sym: 'function' };

/** The form a function prompt's answer names: a bare name is the function of that name, anything else is read as Lisp. */
function functionForm(text) {
  const t = text.trim();
  if (/^[^\s()'#"`,;]+$/.test(t)) return [FUNCTION, { sym: t }];
  const forms = readForms(t);
  if (forms.length !== 1) throw new Error('Invalid read syntax: expected one expression');
  return forms[0];
}

/** Sorts `items` with `lessp` the way Emacs's sort does: stable, and the first thing it asks is whether the second item goes before the first. */
export function emacsSort(items, lessp) {
  const a = items.slice();
  const n = a.length;
  if (n < 2) return a;
  const minRun = (m) => { let r = 0; while (m >= 64) { r |= m & 1; m >>= 1; } return m + r; };
  /** Lengthens the sorted run a[lo..start) to a[lo..hi) by inserting each next item where a binary search puts it. */
  const insertion = (lo, hi, start) => {
    for (let i = start; i < hi; i++) {
      const pivot = a[i];
      let l = lo; let r = i;
      while (l < r) { const p = l + ((r - l) >> 1); if (lessp(pivot, a[p])) r = p; else l = p + 1; }
      for (let k = i; k > l; k--) a[k] = a[k - 1];
      a[l] = pivot;
    }
  };
  /** The length of the run that starts at lo: ascending, or strictly descending (which is turned round). */
  const countRun = (lo, hi) => {
    if (lo + 1 === hi) return 1;
    let run = 2;
    if (lessp(a[lo + 1], a[lo])) {
      for (let i = lo + 2; i < hi && lessp(a[i], a[i - 1]); i++) run++;
      for (let l = lo, r = lo + run - 1; l < r; l++, r--) [a[l], a[r]] = [a[r], a[l]];
    } else for (let i = lo + 2; i < hi && !lessp(a[i], a[i - 1]); i++) run++;
    return run;
  };
  const min = minRun(n);
  const runs = [];
  for (let lo = 0; lo < n;) {
    let run = countRun(lo, n);
    if (run < min) { const forced = Math.min(min, n - lo); insertion(lo, lo + forced, lo + run); run = forced; }
    runs.push([lo, lo + run]);
    lo += run;
  }
  while (runs.length > 1) {
    const next = [];
    for (let i = 0; i < runs.length; i += 2) {
      if (i + 1 === runs.length) { next.push(runs[i]); continue; }
      const [lo, mid] = runs[i]; const hi = runs[i + 1][1];
      const left = a.slice(lo, mid); const right = a.slice(mid, hi);
      let l = 0; let r = 0; let k = lo;
      while (l < left.length && r < right.length) a[k++] = lessp(right[r], left[l]) ? right[r++] : left[l++];
      while (l < left.length) a[k++] = left[l++];
      while (r < right.length) a[k++] = right[r++];
      next.push([lo, hi]);
    }
    runs.length = 0;
    runs.push(...next);
  }
  return a;
}

const isNumber = (x) => typeof x === 'number' || typeof x === 'bigint' || (x !== null && typeof x === 'object' && 'f' in x);

/**
 * The function of org-agenda-cmp-user-defined from its setting's text (a name, a quoted name, or a lambda; names the init file defines with defun work too),
 * as (a, b) => -1, 0 or 1 for the text of two lines. Emacs treats a function result of nil as a tie; a number below zero puts the first line first.
 * @param {string} text
 * @param {string} [functions] the init file's defuns
 */
export function userCompare(text, functions = '') {
  const key = `${functions}\u0000${text}`;
  if (compiled.has(key)) return compiled.get(key);
  let form;
  try { form = functionForm(text); } catch (e) { throw new Error(e.message); }
  if (form && form.quote !== undefined) form = form.quote; // 'f or '(lambda ...)
  if (isSym(form)) form = [FUNCTION, form];
  const lisp = makeLisp(readForms(functions));
  // The setting's value is evaluated once, as setq does: a closure over a let variable keeps that variable between calls and between agenda rebuilds
  // (conformance 0.1.177: a counter in the let went on counting through the whole sort, and the closure printed as #[(a b) body ((n . 6))]).
  const setq = { sym: 'setq' }; const name = { sym: '--f--' }; // a variable, so that holding the interpreter holds the closure's own variables
  try { lisp.evaluateIn([[setq, name, form]], new Map()); } catch (e) { if (e instanceof ElispError) throw new Error(errorMessage(e)); throw e; }
  const compare = (a, b) => {
    let r;
    try { r = lisp.evaluateIn([[FUNCALL, { sym: '--f--' }, { sym: '--a--' }, { sym: '--b--' }]], new Map([['--a--', a], ['--b--', b]])); } catch (e) { if (e instanceof ElispError) throw new Error(errorMessage(e)); throw e; }
    // Emacs 30.1 (conformance 0.1.178): only the whole numbers 1 and -1 order a pair, nil and any other number leave it a tie, anything else is a type error.
    const ask = (fn) => lisp.evaluateIn([[{ sym: fn }, { sym: '--r--' }]], new Map([['--r--', r]]));
    if (!truthy(r)) return 0;
    if (truthy(ask('floatp'))) return 0;
    if (!truthy(ask('numberp'))) { try { lisp.evaluateIn([[{ sym: '+' }, 0, { sym: '--r--' }]], new Map([['--r--', r]])); } catch (e) { if (e instanceof ElispError) throw new Error(errorMessage(e)); throw e; } }
    const n = Number(r);
    return n === 1 || n === -1 ? n : 0;
  };
  compare.value = () => lisp.get('--f--');
  compare.hold = () => lisp.hold();
  if (compiled.size >= 8) compiled.delete(compiled.keys().next().value);
  compiled.set(key, compare);
  return compare;
}
/** The compare functions made so far, by their text: the closure inside keeps its variables for as long as the setting is the same. */
const compiled = new Map();
/** Holds the interpreters of them all, as makeLisp's hold() does. */
export const sortLisp = { hold() { const all = [...compiled.values()].map((c) => c.hold()); return { keep() { all.forEach((x) => x.keep()); }, discard() { all.forEach((x) => x.discard()); } }; } };
/** Forgets them (the init file was reloaded: Emacs makes the closures again). */
export const resetUserCompare = () => compiled.clear();

/**
 * The functions of a sort, from what the two prompts were answered. An empty compare answer is sort-subr's default: < for numbers, string< for text.
 * `order(entries, reverse)` is the order of the entries: each is `{ cell, from, to, text }`, the text of the field, the position where its text starts and where the line ends
 * (1-based, as a buffer position), and the text between the two. Throws an Error with the message Emacs would show.
 */
export function sortFunctions(keyName, compareName) {
  if (keyName.trim() === '') throw new Error('No function given');
  let keyForm; let compareForm = null;
  try { keyForm = functionForm(keyName); if (compareName.trim() !== '') compareForm = functionForm(compareName); } catch (e) { throw new Error(e instanceof ElispError ? errorMessage(e) : e.message); }
  const lisp = makeLisp([]);
  const call = (fn, args) => {
    const vars = new Map(args.map((x, i) => [`--arg${i}--`, x]));
    try { return lisp.evaluateIn([[FUNCALL, fn, ...args.map((_, i) => ({ sym: `--arg${i}--` }))]], vars); } catch (e) { if (e instanceof ElispError) throw new Error(errorMessage(e)); throw e; }
  };
  const named = (n) => [FUNCTION, { sym: n }];
  return {
    order(entries, reverse = false) {
      const keyed = entries.map((e, i) => { const k = call(keyForm, [e.cell]); return { i, k: truthy(k) ? k : cons(e.from, e.to), text: e.text }; });
      let before;
      if (compareForm) before = (a, b) => truthy(call(compareForm, [a.k, b.k]));
      else if (keyed.length > 0 && keyed[0].k instanceof Pair) before = (a, b) => (a.text < b.text);
      else if (keyed.length > 0 && isNumber(keyed[0].k)) before = (a, b) => truthy(call(named('<'), [a.k, b.k]));
      else before = (a, b) => truthy(call(named('string<'), [a.k, b.k]));
      const lessp = reverse ? (a, b) => before(b, a) : before;
      return emacsSort(keyed, lessp).map((x) => x.i);
    },
  };
}
