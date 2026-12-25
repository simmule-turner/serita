// Changing the TODO state of a heading: the keyword, the log lines and notes, the CLOSED stamp and repeating tasks (org-todo).
// Moved out of the app so that it can be checked against Emacs 30.1 in the conformance rounds; written from the Org manual and those results.

import { analyze, startupLog } from './outline.js';
import { cycleTodo, todoTarget, ringTarget, recountAbove, resetCheckboxes, setTags } from './outline-edit.js';
import { propertiesOf } from './properties.js';
import { propertyValue } from './property-get.js';
import { addLogEntry, completeRepeat, dropClosed, setClosed, formatHeading } from './timestamp.js';

/** What a change of TODO state logs through the markers of its keywords (WAIT(w@/!)): the new state's enter mark, else the old state's leave mark. */
export const stateMark = (marks, from, to, todo, sets = false) => {
  // C-u C-u (to another set): leaving a keyword does not log through its mark
  const same = !sets || !todo || to === null || from === null || todo.sequences.some((q) => [...q.open, ...q.done].includes(from) && [...q.open, ...q.done].includes(to));
  return marks[to]?.enter ?? (same ? marks[from]?.leave : null) ?? null;
};

/**
 * The LOGGING property of the entry at `line` or of a heading above it (Org manual, "Tracking TODO state changes"): it takes the place of every logging setting there. `nil` turns
 * logging off; else its words are those of #+STARTUP: (logdone, lognoterepeat) and keywords with marks (WAIT(@/!)). Null without one, else { logDone, logRepeat, marks }.
 */
export function loggingOf(text, line) {
  const h = analyze(text).heads.find((x) => x.line === line);
  const v = h ? propertyValue(text, h, 'LOGGING', true) : null;
  if (v === null) return null;
  const s = startupLog(`#+STARTUP: ${v}`);
  const mode = (x) => (x === undefined || x === 'nil' ? 'off' : x);
  const marks = {};
  const kind = { '@': 'note', '!': 'time' };
  for (const m of v.matchAll(/(\S+?)\([^()@!/]?([@!])?(?:\/([@!]))?\)/g)) if (m[2] || m[3]) marks[m[1]] = { ...(m[2] ? { enter: kind[m[2]] } : {}), ...(m[3] ? { leave: kind[m[3]] } : {}) };
  return { logDone: mode(s['org-log-done']), logRepeat: mode(s['org-log-repeat']), marks };
}
const withLogging = (ctx, text, line) => ({ ...ctx, ...(loggingOf(text, line) ?? {}) });

/**
 * The context both functions read: { a (the prefix argument), tagsColumn, logDone ('off'|'time'|'note'), logRepeat ('off'|'time'|'note'),
 * ring (S-right and S-left), set ('previous' for C-u C-u going back), target (the state to go to, null for none, undefined for the next one), drawer(text, line) (the drawer for log lines, or null), now (a Date), headings (custom log headings), checklist (org-checklist is on) }.
 */
/** The keyword a repeating task goes back to: its REPEAT_TO_STATE property, else org-todo-repeat-to-state, else the first open keyword. */
const reopenFor = (ctx, text, line, todo) => {
  const p = propertiesOf(text, line).find(([k]) => k.toUpperCase() === 'REPEAT_TO_STATE')?.[1]?.trim();
  const v = p || ctx.repeatToState;
  return v && [...todo.open, ...todo.done].includes(v) ? v : todo.open[0];
};

/** The tags org-todo-state-tags-triggers add or remove when a heading gets `state` (null for none): the rule for the keyword, then the one for its kind. */
function triggerTags(ctx, todo, state, tags) {
  const rules = ctx.tagTriggers ?? [];
  if (!rules.length) return tags;
  const kind = state === null ? '' : todo.done.includes(state) ? 'done' : 'todo';
  const apply = (rule) => { for (const [tag, on] of rule.changes) tags = on ? (tags.includes(tag) ? tags : [...tags, tag]) : tags.filter((x) => x !== tag); };
  const own = rules.find((r) => r.state === (state ?? ''));
  if (own) apply(own);
  if (kind) { const k = rules.find((r) => r.state === kind && r !== own); if (k) apply(k); }
  return tags;
}
const headingFor = (ctx, kind, vars) => formatHeading(kind, { ...vars, now: ctx.now }, ctx.headings);

/** The state asked for: an explicit one, S-right and S-left's step through all keywords, or what the prefix argument says; undefined for the next one in the set. */
export const targetFor = (ctx, todo, from, dir) => (ctx.target !== undefined ? ctx.target : ctx.ring ? ringTarget(todo, from, dir) : todoTarget(ctx.a, todo, from, ctx.set));

/**
 * The notes the change will ask for, in the order they are asked: `first` is the closing or repeat note, `kw` the note a keyword's @ mark asks for.
 * Each is { from, to, kind } or null.
 */
export function notesNeeded(text, line, dir, given) {
  const ctx = withLogging(given, text, line);
  const forceNote = ctx.a?.list === 4;
  const out = { first: null, kw: null };
  const before = analyze(text);
  const marks = ctx.marks ?? before.todo.marks;
  if (!(forceNote || ctx.logRepeat === 'note' || ctx.logDone === 'note' || Object.keys(marks).length)) return out;
  const from = before.heads.find((x) => x.line === line)?.todo ?? null;
  const c = cycleTodo(text, line, dir, ctx.tagsColumn, targetFor(ctx, before.todo, from, dir));
  const mk = c?.state ? stateMark(marks, from, c.state, before.todo, ctx.a?.list === 16) : null;
  if (c?.state && (c.state !== from || ctx.target !== undefined) && (forceNote || mk === 'note')) out.kw = { from: from ?? '', to: c.state, kind: 'state' };
  if (!out.kw && !mk && c?.state && before.todo.done.includes(c.state) && !before.todo.done.includes(from)) { // the keyword's own note takes the place of the closing note
    const repeats = completeRepeat({ text: c.text, line, from: from ?? '', to: c.state, reopen: before.todo.open[0], now: ctx.now });
    if (repeats && ctx.logDone === 'note') out.first = { from: from ?? '', to: c.state, kind: 'closed' };
    else if (repeats && ctx.logRepeat === 'note') out.first = { from: from ?? '', to: c.state, kind: 'repeat' };
    else if (!repeats && ctx.logDone === 'note') out.first = { from: from ?? '', to: c.state, kind: 'closed' };
  }
  return out;
}

/**
 * Changes the state of the heading at `line` one step in `dir` (or to what the argument asks for).
 * `notes` holds the answers: `note` for the closing or repeat note, `kwNote` for the keyword's (a text, '' for none, or null when the prompt was cancelled).
 * @returns {{ text: string, line: number, state: string|null, said: string[], same: boolean, noted: boolean }}
 */
export function changeTodoState(text, line, dir, given, { note, kwNote } = {}) {
  const ctx = withLogging(given, text, line);
  const marks = ctx.marks ?? analyze(text).todo.marks;
  const a = ctx.a;
  const forceNote = a?.list === 4;
  const said = [];
  let same = false;
  let noted = false;
  let startState = null;
  const out = step(text, line);
  const finish = (o) => {
    const todo = analyze(o.text).todo;
    const now = analyze(o.text).heads.find((x) => x.line === line);
    const state = now ? now.todo : null;
    if (!ctx.tagTriggers?.length || !now || (ctx.shift && ctx.shiftChange === false)) return { ...o, said, same, noted };
    const tags = triggerTags(ctx, todo, state, now.tags);
    const text2 = tags.length === now.tags.length && tags.every((x, i) => x === now.tags[i]) ? o.text : setTags(o.text, line, tags, ctx.tagsColumn).text;
    return { ...o, text: text2, said, same, noted };
  };
  if (said.length || !out.state || (!same && out.state === startState)) return finish(out);
  if (ctx.shift && ctx.shiftChange === false) return finish(out);
  const m = forceNote ? 'note' : stateMark(marks, startState, out.state, analyze(text).todo, ctx.a?.list === 16);
  if (!m) return finish(out);
  if (m === 'note') noted = typeof kwNote === 'string' || noted;
  if (m === 'note' && kwNote === null) return finish(out);
  return finish({ ...out, text: addLogEntry(out.text, line, { heading: headingFor(ctx, 'state', { state: out.state, old: startState ?? '' }), note: m === 'note' ? kwNote : undefined, drawer: ctx.drawer(out.text, line), bare: true, append: ctx.logReversed === false }) });

  function step(t, l) {
    const before = analyze(t);
    const from = before.heads.find((x) => x.line === l)?.todo ?? null;
    startState = from;
    const to = targetFor(ctx, before.todo, from, dir);
    const c = cycleTodo(t, l, dir, ctx.tagsColumn, to);
    if (to !== undefined && c.state === from) { same = true; return c; }
    if (ctx.shift && ctx.shiftChange === false) return c; // S-right and S-left only pick a keyword
    const fromDone = from !== null && before.todo.done.includes(from);
    // org-log-done time or note, or a log mark on any keyword: leaving a done state takes the CLOSED stamp away
    if (!c.state || !before.todo.done.includes(c.state)) return (ctx.logDone !== 'off' || Object.keys(marks).length || forceNote) && fromDone ? { ...c, text: dropClosed(c.text, l) } : c;
    if (fromDone) return c;
    // Finishing a repeating task: the date moves on and the task is open again
    const rep = completeRepeat({ text: c.text, line: l, from: from ?? '', to: c.state, reopen: reopenFor(ctx, c.text, l, before.todo), now: ctx.now, drawer: ctx.drawer(), log: ctx.logRepeat !== 'off', note, closing: ctx.logDone === 'note', headings: ctx.headings, append: ctx.logReversed === false });
    // org-checklist (in org-modules): :RESET_CHECK_BOXES: t on the entry itself clears its checkboxes when it reaches a done state
    const wantsReset = (x) => ctx.checklist && propertiesOf(x, l).some(([k, v]) => k.toUpperCase() === 'RESET_CHECK_BOXES' && v.trim() === 't');
    if (!rep) {
      if (ctx.logDone === 'off') return wantsReset(c.text) ? { ...c, text: resetCheckboxes(c.text, l) } : c;
      // org-log-done: the CLOSED stamp, and for a note the closing note under it
      let x = setClosed(c.text, l, ctx.now, ctx.doneWithTime !== false);
      if (typeof note === 'string') { x = addLogEntry(x, l, { heading: headingFor(ctx, 'done', { state: c.state, old: from ?? '' }), note, drawer: ctx.drawer(c.text, l), bare: true, append: ctx.logReversed === false }); noted = true; }
      return { ...c, text: wantsReset(x) ? resetCheckboxes(x, l) : x };
    }
    said.push(`TODO state changed to ${c.state}`, `TODO state changed to ${before.todo.open[0]}`);
    const parent = analyze(rep.text).heads.find((x) => x.line === l)?.parent;
    const text = parent ? recountAbove(rep.text, parent.line) : rep.text; // the task is open again, so the cookie above does not count it as done (conformance 0.1.260)
    return { ...c, text: wantsReset(text) ? resetCheckboxes(text, l) : text, state: null, finished: c.state };
  }
}
