// org-agenda-sorting-strategy: which keys order the lines of each agenda view. Written from what Emacs 30.1 with Org 9.7.11 showed (conformance round 169):
// the lines are gathered per file (deadlines, then scheduled entries, then the rest), then sorted stably by the keys in turn; an entry a key
// cannot give a value to comes after the others for an -up key (before them for -down).
import { readForms, isSym } from './lisp-read.js';

export const VIEWS = ['agenda', 'todo', 'tags', 'search'];
export const DEFAULT_STRATEGY = {
  agenda: ['habit-down', 'time-up', 'priority-down', 'category-keep'], todo: ['priority-down', 'category-keep'], tags: ['priority-down', 'category-keep'], search: ['category-keep'],
};
const BASES = ['priority', 'time', 'tag', 'todo-state', 'effort', 'alpha', 'timestamp', 'scheduled', 'deadline', 'ts', 'tsia', 'urgency', 'habit', 'user-defined'];
const VALID = new Set(['category-keep', ...['category', ...BASES].flatMap((b) => [`${b}-up`, `${b}-down`])]);

const sameKeys = (a, b) => a.length === b.length && a.every((k, i) => k === b[i]);
/** Whether a view is sorted by Org's own keys (or by no setting), which the views do as they always have. */
export const usesDefault = (strategy, view) => !strategy || sameKeys(strategy[view] ?? [], DEFAULT_STRATEGY[view]);

/**
 * The strategy in the text of its setting: ((agenda priority-down time-up) (todo category-up)), with or without a quote.
 * @returns {Record<string, string[]> | null} null when the text is empty
 */
export function parseStrategy(text) {
  if (!text || !text.trim() || text.trim() === 'nil') return null;
  let form = readForms(text)[0];
  if (form && form.quote !== undefined) form = form.quote;
  if (!Array.isArray(form)) throw new Error('Expected a list such as ((agenda priority-down))');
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
const letters = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const prio = (e) => (e.grid ? 1 : 'C'.charCodeAt(0) - (e.priority ?? 'B').charCodeAt(0) + 1);
const when = (d) => (d ? d.getTime() : null);
const minutes = (t) => (t ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : null);

/** The value of a key for an entry, or a grid line: a number or a string, or null when it has none. `urgency` is the agenda's own measure of how late an entry is. */
function value(base, e, urgency) {
  const row = e.ts !== undefined;
  switch (base) {
    case 'priority': return prio(e);
    case 'time': return minutes(e.time);
    case 'category': return e.grid ? '' : (e.category ?? '');
    case 'tag': return e.grid ? null : (e.tags?.at(-1) ?? e.itags?.at(-1) ?? null);
    case 'todo-state': return e.grid ? null : (e.todoRank ?? null);
    case 'effort': return Number.isFinite(e.effort) ? e.effort : null;
    case 'alpha': return e.grid ? (/^now/.test(e.text) ? 'now' : '') : letters(`${e.priority ? `[#${e.priority}] ` : ''}${e.fullTitle ?? e.title ?? ''}`);
    case 'timestamp': return e.grid ? null : row ? when(e.ts) : (when(e.sched) ?? when(e.deadline) ?? when(e.stampDate));
    case 'scheduled': return e.grid ? null : row ? (e.kind === 'scheduled' ? when(e.ts) : null) : when(e.sched);
    case 'deadline': return e.grid ? null : row ? (e.kind === 'deadline' ? when(e.ts) : null) : when(e.deadline);
    case 'ts': return e.grid ? 1 : row ? (e.kind === 'stamp' || e.kind === 'range' || e.kind === 'sexp') && !e.diary ? 0 : 1 : (e.stampDate && !e.sched && !e.deadline ? 0 : 1);
    case 'tsia': return e.grid ? null : when(e.inactive);
    case 'urgency': return e.grid ? -INF : prio(e) * 1000 + (urgency && e.kind ? urgency(e) : 0);
    default: return 0; // habit and user-defined: no entry has a habit, and no function is set
  }
}

const compare = (a, b) => (a === b ? 0 : a === null ? 1 : b === null ? -1 : a < b ? -1 : 1);

/**
 * The items sorted by the keys of a view. Items are entries (with their own fields) or grid lines ({ grid: true, time, text }), in the order they were gathered.
 * @param {object[]} items
 * @param {string[]} keys
 * @param {{ view?: string, urgency?: (e: object) => number }} o
 */
export function sortItems(items, keys, { view = 'agenda', urgency = null } = {}) {
  const used = keys.filter((k) => k !== 'category-keep' && !k.startsWith('user-defined') && !(view === 'search' && /^(priority|urgency)-/.test(k)));
  const firstTime = keys.find((k) => k.startsWith('time-'));
  const spec = used.map((k) => ({ base: k.replace(/-(up|down)$/, ''), down: k.endsWith('-down') }));
  return items.map((e, o) => ({ e, o, v: spec.map((s) => value(s.base, e, urgency)) })).sort((x, y) => {
    for (let i = 0; i < spec.length; i++) {
      const c = compare(x.v[i], y.v[i]);
      if (c) return spec[i].down ? -c : c;
    }
    // a line of the time grid at the time of an entry: before it when sorting by time upward, after it downward
    if (firstTime && x.e.grid !== y.e.grid && x.e.time && x.e.time === y.e.time) return (x.e.grid ? -1 : 1) * (firstTime === 'time-up' ? 1 : -1);
    return x.o - y.o;
  }).map((x) => x.e);
}
