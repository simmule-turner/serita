// org-agenda-sorting-strategy: which keys order the lines of each agenda view. Written from what Emacs 30.1 with Org 9.7.11 showed (conformance round 169):
// the lines are gathered per file (deadlines, then scheduled entries, then the rest), then sorted stably by the keys in turn; an entry a key
// cannot give a value to comes after the others for an -up key (before them for -down).
import { prioRank } from './priority.js';
import { readForms, isSym } from './lisp-read.js';
import { emacsSort } from './sortfn.js';

export const VIEWS = ['agenda', 'todo', 'tags', 'search'];
export const DEFAULT_STRATEGY = {
  agenda: ['habit-down', 'time-up', 'priority-down', 'category-keep'], todo: ['priority-down', 'category-keep'], tags: ['category-keep'], search: ['category-keep'],
};
/** The keys of a view in a strategy a person set: a view the strategy leaves out is not sorted. An agenda with no keys is null: it is ordered as when no strategy is set. */
export function keysFor(strategy, view) {
  const keys = strategy[view];
  if (view === 'agenda') return keys?.length ? keys : null;
  return keys ?? [];
}
const BASES = ['priority', 'time', 'tag', 'todo-state', 'effort', 'alpha', 'timestamp', 'scheduled', 'deadline', 'ts', 'tsia', 'urgency', 'habit', 'user-defined'];
const VALID = new Set(['category-keep', ...['category', ...BASES].flatMap((b) => [`${b}-up`, `${b}-down`])]);

/** Whether no strategy was set: the views then keep the order Emacs's own default gives them (which counts how late an entry is). */
export const usesDefault = (strategy) => !strategy;

/**
 * The strategy in the text of its setting: ((agenda priority-down time-up) (todo category-up)), with or without a quote.
 * @returns {Record<string, string[]> | null} null when the text is empty
 */
export function parseStrategy(text) {
  if (!text || !text.trim()) return null;
  return strategyOf(readForms(text)[0]);
}
/** The strategy of a Lisp value: a list for each view, or one list of keys for every view. */
export function strategyOf(form) {
  if (form && form.quote !== undefined) form = form.quote;
  if (form === null || (isSym(form) && form.sym === 'nil') || (Array.isArray(form) && !form.length)) return Object.fromEntries(VIEWS.map((v) => [v, ['category-keep']])); // nil sorts nothing (conformance 0.1.254 ao-*)
  if (!Array.isArray(form)) throw new Error('Expected a list such as ((agenda priority-down))');
  if (form.length && form.every((k) => isSym(k))) return strategyOf(VIEWS.map((v) => [{ sym: v }, ...form]));
  const out = {};
  for (const item of form) {
    if (!Array.isArray(item) || !isSym(item[0])) throw new Error('Each item starts with a view: agenda, todo, tags or search');
    const view = item[0].sym;
    if (!VIEWS.includes(view)) throw new Error(`${view} is not a view with a sorting strategy`);
    out[view] = item.slice(1).map((k) => {
      if (!isSym(k) || !VALID.has(k.sym)) throw new Error(`${isSym(k) ? k.sym : 'That'} is not a sorting key`);
      return k.sym;
    });
  }
  return out;
}

const INF = Infinity;
const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const letters = (s) => fold(s).replace(/[^\p{L}\p{N}]/gu, '');
const prio = (e) => (e.grid ? 1 : prioRank(e.priority));
const when = (d) => (d ? d.getTime() : null);
const minutes = (t) => (t ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : null);

/** The value of a key for an entry, or a grid line: a number or a string, or null when it has none. `urgency` is the agenda's own measure of how late an entry is. */
function value(base, e, urgency, ranks) {
  const row = e.ts !== undefined;
  switch (base) {
    case 'priority': return prio(e);
    case 'time': return minutes(e.time);
    case 'category': return e.grid ? '' : fold(e.category ?? '');
    case 'tag': return e.grid ? null : (e.tags?.at(-1) ?? e.itags?.at(-1) ?? null);
    case 'todo-state': return e.grid || !e.todo ? null : (ranks?.get(e.todo) ?? null);
    case 'effort': return Number.isFinite(e.effort) ? e.effort : null;
    case 'alpha': return e.grid ? (/^now/.test(e.text) ? 'now' : '') : `${e.diary ? ' ' : ''}${letters(`${e.diary ? `${e.clock ?? ''} ` : ''}${e.priority ? `[#${e.priority}] ` : ''}${e.fullTitle ?? e.title ?? ''}`)}`; // a diary line sorts before every Org entry
    case 'timestamp': return e.grid ? null : row ? when(e.ts) : (when(e.sched) ?? when(e.deadline) ?? when(e.stampDate) ?? when(e.inactive));
    case 'scheduled': return e.grid ? null : row ? (e.kind === 'scheduled' ? when(e.ts) : null) : when(e.sched);
    case 'deadline': return e.grid ? null : row ? (e.kind === 'deadline' ? when(e.ts) : null) : when(e.deadline);
    case 'ts': return e.grid ? 1 : row ? (e.kind === 'stamp' || e.kind === 'range' || e.kind === 'sexp') && !e.diary ? 0 : 1 : (e.stampDate && !e.sched && !e.deadline ? 0 : 1);
    case 'tsia': return e.grid ? null : when(e.inactive);
    case 'urgency': return e.grid ? -INF : prio(e) * 1000 + (urgency && e.kind ? urgency(e) : 0);
    case 'habit': return e.habit ? 0 : 1; // habits first going up, last going down
  }
}

const compare = (a, b) => (a === b ? 0 : a === null ? 1 : b === null ? -1 : a < b ? -1 : 1);

/**
 * The items sorted by the keys of a view. Items are entries (with their own fields) or grid lines ({ grid: true, time, text }), in the order they were gathered.
 * @param {object[]} items
 * @param {string[]} keys
 * @param {{ view?: string, urgency?: (e: object) => number }} o
 */
export function sortItems(items, keys, { view = 'agenda', urgency = null, ranks = null, late = {}, user = null, lineOf = null } = {}) {
  const used = keys.filter((k) => k !== 'category-keep' && !(k.startsWith('user-defined') && !user) && !(view === 'search' && /^(priority|urgency)-/.test(k)) && !(view === 'tags' && k.startsWith('urgency-')));
  const firstTime = keys.find((k) => k.startsWith('time-'));
  // org-sort-agenda-notime-is-late and -noeffort-is-high nil put an entry with no time or no effort where one with a value would go the other way
  const spec = used.map((k) => { const base = k.replace(/-(up|down)$/, ''); return { base, down: k.endsWith('-down'), flip: (base === 'time' && late.time === false) || (base === 'effort' && late.effort === false) }; });
  const lines = new Map(); // the line a user-defined function compares, made once for each item
  const lineText = (x) => { if (!lines.has(x)) lines.set(x, lineOf(x)); return lines.get(x); };
  const cmp = (x, y) => {
    for (let i = 0; i < spec.length; i++) {
      let c = spec[i].base === 'user-defined' ? user(lineText(x.e), lineText(y.e)) : compare(x.v[i], y.v[i]);
      if (c && spec[i].flip && (x.v[i] === null) !== (y.v[i] === null)) c = -c;
      if (c) return spec[i].down ? -c : c;
    }
    // a line of the time grid at the time of an entry: before it when sorting by time upward, after it downward
    if (firstTime && x.e.grid !== y.e.grid && x.e.time && x.e.time === y.e.time) return (x.e.grid ? -1 : 1) * (firstTime === 'time-up' ? 1 : -1);
    // the same letters with other marks between them: the one with the earlier mark first (a space before a hyphen)
    if (spec.some((s) => s.base === 'alpha')) { const a = fold(x.e.title ?? ''), b = fold(y.e.title ?? ''); if (a !== b && letters(a) === letters(b)) return a < b ? -1 : 1; }
    return x.o - y.o;
  };
  const keyed = items.map((e, o) => ({ e, o, v: spec.map((s) => (s.base === 'user-defined' ? null : value(s.base, e, urgency, ranks))) }));
  // Emacs's own sort asks a user-defined function in its own order, so a function that notices the order of its calls sees the same ones
  return (user ? emacsSort(keyed, (x, y) => cmp(x, y) < 0) : keyed.sort(cmp)).map((x) => x.e);
}
