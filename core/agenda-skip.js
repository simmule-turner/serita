// org-agenda-skip-function and org-agenda-skip-function-global when they are Lisp of the user's own: the function runs at each entry a view would list, and a
// position it gives leaves out everything before that position. Written from the Org manual's description of both variables and from results recorded from
// Emacs 30.1 (conformance 0.1.248 and 0.1.250); no Emacs or Org source was read.

import { makeLisp } from './elisp.js';
import { readForms, isSym } from './lisp-read.js';
import { errorMessage, show } from './lisp-lib.js';
import { analyze } from './outline.js';
import { splitLines } from './parse.js';
import { skipFunction } from './agenda.js';

export const SKIPS = { 'org-agenda-skip-entry-if': 'entry', 'org-agenda-skip-subtree-if': 'subtree' };
const CONDITIONS = new Set(['todo', 'nottodo', 'scheduled', 'notscheduled', 'deadline', 'notdeadline', 'timestamp', 'nottimestamp', 'regexp', 'notregexp']);
const unquote = (x) => (x && typeof x === 'object' && 'quote' in x ? x.quote : Array.isArray(x) && isSym(x[0], 'quote') ? x[1] : x);

/** The conditions of (org-agenda-skip-entry-if CONDITION...) as [{ kind, arg }]; `where` starts the message of an error. */
export function skipConditions(list, name, where = null) {
  const at = where === null ? '' : `${where}: `;
  const items = list.map(unquote);
  const conditions = [];
  for (let i = 0; i < items.length; i++) {
    const kind = isSym(items[i]) ? items[i].sym : null;
    if (!CONDITIONS.has(kind)) throw new Error(`${at}${kind ?? 'that'} is not a condition of ${name} this agenda has`);
    if (kind === 'regexp' || kind === 'notregexp') {
      if (typeof items[i + 1] !== 'string') throw new Error(`${at}${kind} takes a string`);
      conditions.push({ kind, arg: items[++i] });
    } else if (kind === 'todo' || kind === 'nottodo') {
      const next = items[i + 1];
      if (isSym(next) && ['todo', 'done', 'any'].includes(next.sym)) conditions.push({ kind, arg: items[++i].sym });
      else if (Array.isArray(next) && next.every((w) => typeof w === 'string')) conditions.push({ kind, arg: items[++i] });
      else conditions.push({ kind });
    } else conditions.push({ kind });
  }
  // as Emacs 30.1 reads them, the argument of todo or nottodo counts only when it is the last condition and the only todo or nottodo
  conditions.forEach((c, k) => { if ((c.kind === 'todo' || c.kind === 'nottodo') && (k < conditions.length - 1 || conditions.filter((x) => x.kind === 'todo' || x.kind === 'nottodo').length > 1)) delete c.arg; });
  return conditions;
}

/** The init file's functions and the forms they need, which the app sets; the interpreter made from them stays while they are the same. */
let source = () => ({});
export function agendaLispFrom(get) { source = get; }
let made = { key: null };
function interpreter() {
  const { functions = '', forms = '' } = source() ?? {};
  const key = `${functions}\u0000${forms}`;
  if (made.key === key) return made.lisp;
  const lisp = makeLisp(readForms(functions));
  const at = (line) => { const lines = lisp.bufferText().split('\n'); let p = 1; for (let i = 0; i < Math.min(line, lines.length); i++) p += lines[i].length + 1; return Math.min(p, lisp.bufferText().length + 1); };
  const skipIf = (which, name) => (...conditions) => {
    const text = lisp.bufferText();
    const a = analyze(text);
    const line = text.slice(0, lisp.point() - 1).split('\n').length - 1;
    const h = a.heads.filter((x) => x.line <= line).pop();
    if (!h) return null;
    const hit = skipFunction(which, skipConditions(conditions, name), lisp.get('case-fold-search') !== null)({ h, a, line: h.line, lines: splitLines(text) });
    return hit ? at(which === 'subtree' ? h.end : h.bodyEnd) : null;
  };
  for (const [name, which] of Object.entries(SKIPS)) lisp.define(name, skipIf(which, name));
  lisp.define('org-agenda-skip-if', (subtree, conditions) => skipIf(subtree === null || subtree === false ? 'entry' : 'subtree', 'org-agenda-skip-if')(...(conditions ?? [])));
  lisp.define('org-link-set-parameters', () => null);
  for (const f of readForms(forms)) lisp.evaluate(f);
  made = { key, lisp };
  return lisp;
}
/** What the agenda's Lisp has done is held as makeLisp's hold() says. */
export const agendaLisp = { hold() { const was = made; const held = was.lisp?.hold(); return { keep() { held?.keep(); }, discard() { held?.discard(); made = was; } }; } };
const run = (f) => { try { return f(); } catch (e) { throw e.cond === undefined && !/^[a-z-]+(?: |$)/.test(e.message ?? '') ? e : new Error(errorMessage(e)); } };

/**
 * A skip function from its Lisp. `form` is evaluated once, as the setting's value is; the value is a function, or a form that is evaluated at every entry.
 * Anything else, such as a name that has no function, leaves nothing out.
 * @returns {(hd: object, kind?: string, line?: number, col?: number) => number | null} for an entry, the first line that is not left out, or null
 */
export function lispSkip(form, { value = false, fold = true } = {}) {
  let ask;
  let called = ''; // the function's name, for messages
  const until = new Map(); // by file and kind of line: a position further on leaves out the entries before it as well
  const setUp = () => run(() => {
    const lisp = interpreter();
    let v = value ? form : lisp.evaluate(form);
    if (Array.isArray(v) && isSym(v[0], 'lambda')) v = lisp.evaluate(v);
    const fn = (v && v.lambda) || (isSym(v) && lisp.fboundp(v.sym));
    called = isSym(v) ? ` ${v.sym}` : Array.isArray(v) && isSym(v[0]) && lisp.has(v[0].sym) ? ` ${v[0].sym}` : '';
    ask = fn ? () => lisp.funcall(v) : Array.isArray(v) ? () => lisp.evaluate(v) : () => null;
  });
  const skip = (hd, kind = 'head', line = hd.line, col = 0) => {
    if (!ask) setUp();
    const key = `${hd.file} ${kind}`;
    if (line < (until.get(key) ?? 0)) return until.get(key);
    const lisp = interpreter();
    const starts = startsOf(hd.text);
    return run(() => {
      if (lisp.bufferText() !== hd.text) lisp.setBuffer(hd.text, 1, { name: hd.name ?? null, file: hd.name ?? null });
      lisp.evaluate([{ sym: 'setq' }, { sym: 'case-fold-search' }, fold ? true : null]);
      lisp.goto(starts[line] + col);
      const p = ask();
      if (p === null || p === undefined || p === false) return null;
      if (typeof p !== 'number') throw new Error(`Wrong type argument: integer-or-marker-p, ${show(p, true)}`);
      if (kind === 'head' && !fold && p <= starts[line]) throw new Error(`The skip function${called} gave position ${p}, which is not after the entry “${hd.h.title}”: Emacs would look at that entry for ever`);
      let l = line + 1; // in the agenda and in tag views such a position leaves the entry out, as in Emacs
      while (l < starts.length && starts[l] < p) l++;
      until.set(key, l);
      return l;
    });
  };
  skip.lisp = true;
  return skip;
}
let index = { text: null };
function startsOf(text) {
  if (index.text === text) return index.starts;
  const starts = [1];
  for (const l of text.split('\n')) starts.push(starts[starts.length - 1] + l.length + 1);
  index = { text, starts };
  return starts;
}
