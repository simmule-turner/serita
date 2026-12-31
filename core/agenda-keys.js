// The agenda's own keys: the table of them, the entries that stay in step with an edited file, and moving an entry's date.
// Written from the Org manual and results recorded from Emacs 30.1 (conformance 0.1.244 ak-*); no Emacs or Org source was read.

import { analyze } from './outline.js';
import { tagsOf } from './inherit.js';
import { shiftStamp } from './timestamp.js';

/**
 * Key to action. `run:NAME` is a command of the app on the current entry (`take:NAME` one that takes the entry away, so the agenda is made again);
 * the others are done by the agenda screen.
 */
export const AGENDA_KEYS = Object.freeze({
  n: 'next', N: 'next', 'C-n': 'next', '<down>': 'next', p: 'previous', P: 'previous-entry', 'C-p': 'previous', '<up>': 'previous',
  'C-c C-n': 'next-date', 'C-c C-p': 'previous-date', RET: 'visit', TAB: 'goto', 'C-c C-o': 'open-link',
  t: 'run:todo', 'C-c C-t': 'run:todo', ',': 'run:priority', 'C-c ,': 'run:priority', '+': 'raise', 'S-<up>': 'raise', '-': 'lower', 'S-<down>': 'lower',
  ':': 'run:set-tags', 'C-c C-q': 'run:set-tags', 'C-c C-c': 'run:set-tags', T: 'show-tags', e: 'run:effort', 'C-c C-x e': 'run:effort', 'C-c C-x E': 'run:effort', 'C-c C-x C-c': 'columns', 'C-c C-x p': 'run:set-property', z: 'run:add-note', 'C-c C-z': 'run:add-note',
  'C-c C-s': 'run:schedule', 'C-c C-d': 'run:deadline', 'S-<right>': 'later', 'C-c C-x <right>': 'later', 'S-<left>': 'earlier', 'C-c C-x <left>': 'earlier', '>': 'date',
  I: 'run:clock-in', 'C-c C-x C-i': 'run:clock-in', O: 'clock-out', 'C-c C-x C-o': 'clock-out', X: 'clock-cancel', 'C-c C-x C-x': 'clock-cancel', J: 'clock-goto', 'C-c C-x C-j': 'clock-goto',
  'C-S-<right>': 'run:todo-nextset', 'C-S-<left>': 'run:todo-previousset', 'C-c C-a': 'run:attach', 'C-c C-x <up>': 'raise', 'C-c C-x <down>': 'lower', 'C-c C-x C-e': 'plain:clock-modify-effort', ';': 'plain:timer-set', 'C-c C-x _': 'plain:timer-stop', L: 'recenter', h: 'holidays',
  'M-x': 'execute-command', $: 'take:archive-subtree', 'C-c $': 'take:archive-subtree', 'C-c C-x C-a': 'take:archive-subtree', 'C-c C-x C-s': 'take:archive-subtree', a: 'archive-ask', 'C-c C-x a': 'run:archive-tag', 'C-c C-x A': 'take:archive-sibling', 'C-k': 'kill', 'C-c C-w': 'take:refile',
  'C-/': 'undo', 'C-_': 'undo', 'C-x u': 'undo',
  m: 'mark', 'M-m': 'mark-toggle', u: 'unmark', U: 'unmark-all', '*': 'mark-all', 'M-*': 'mark-toggle-all', '%': 'mark-regexp', B: 'bulk',
  '/': 'filter', '\\': 'filter-tag', _: 'filter-effort', '=': 'filter-regexp', '<': 'filter-category', '^': 'filter-top', '|': 'filter-clear',
  'M-<up>': 'drag-up', 'M-<down>': 'drag-down', '~': 'limit', 'C-c C-x <': 'restrict', 'C-c C-x >': 'unrestrict', A: 'append',
  f: 'later-dates', b: 'earlier-dates', '.': 'today', j: 'goto-date', d: 'span:day', w: 'span:week', y: 'span:year',
  'v d': 'span:day', 'v w': 'span:week', 'v t': 'span:fortnight', 'v m': 'span:month', 'v y': 'span:year', 'v SPC': 'span:reset', 'v q': 'nothing',
  l: 'log', 'v l': 'log', 'v L': 'log-all', 'v c': 'clock-check', R: 'report', 'v R': 'report', D: 'diary', 'v D': 'diary', G: 'grid', 'v G': 'grid', '[': 'query:+', ']': 'query:-', '{': 'query:+{}', '}': 'query:-{}', 'v [': 'inactive', '!': 'deadlines',
  'v a': 'archived-trees', 'v A': 'archive-files', r: 'refresh', g: 'refresh-all', s: 'save', 'C-x C-s': 'save', 'C-x C-w': 'write', '?': 'flag-note', E: 'entry-text', 'v E': 'entry-text', SPC: 'peek', DEL: 'peek-back', F: 'follow', 'v F': 'follow', o: 'peek-close', c: 'calendar', S: 'sun', M: 'moon', H: 'holidays', i: 'diary-entry', k: 'capture', 'C-c a': 'menu', q: 'quit', Q: 'close-view', x: 'close-view',
});

/** The keys of the panel under the agenda, for a finger: pages of rows of { key, label }. `entry`: it acts on the highlighted entry, so it needs one. */
export const AGENDA_PAD = Object.freeze([
  [
    [{ key: 'p', label: '↑ entry', entry: true }, { key: 'n', label: '↓ entry', entry: true }, { key: 't', label: 'state', entry: true }, { key: ',', label: 'priority', entry: true }],
    [{ key: 'C-c C-s', label: 'schedule', entry: true }, { key: 'C-c C-d', label: 'deadline', entry: true }, { key: 'S-<left>', label: '‹ day', entry: true }, { key: 'S-<right>', label: 'day ›', entry: true }],
    [{ key: ':', label: 'tags', entry: true }, { key: 'I', label: 'clock in', entry: true }, { key: 'O', label: 'clock out' }, { key: '$', label: 'archive', entry: true }],
  ], [
    [{ key: 'C-c C-w', label: 'refile', entry: true }, { key: 'e', label: 'effort', entry: true }, { key: 'z', label: 'note', entry: true }, { key: 'C-k', label: 'delete', entry: true }],
    [{ key: 'm', label: 'mark', entry: true }, { key: 'u', label: 'unmark', entry: true }, { key: 'B', label: 'act on…', entry: true }, { key: 'C-/', label: 'undo' }],
    [{ key: 'l', label: 'log' }, { key: 'R', label: 'clock table' }, { key: 'g', label: 'refresh' }, { key: 'k', label: 'capture' }],
  ],
]);

const fieldsOf = (h) => ({ line: h.line, todo: h.todo, priority: h.priority, tags: h.tags, itags: tagsOf(h) });
/**
 * Puts the entries of one file in step with an edit that kept its headings (their state, priority, tags and line), as Emacs changes the lines
 * of the agenda where they are. Returns a function from an old line to the new one, or null when headings came or went.
 */
export function followEdit(entries, before, after) {
  const a = analyze(before), b = analyze(after);
  if (a.heads.length !== b.heads.length) return null;
  const move = (line) => { let k = -1; while (k + 1 < a.heads.length && a.heads[k + 1].line <= line) k++; return k < 0 ? line : line - a.heads[k].line + b.heads[k].line; };
  for (const e of entries) {
    const k = a.heads.findIndex((h) => h.line === e.line);
    if (k < 0) { e.line = move(e.line); continue; }
    const h = b.heads[k];
    Object.assign(e, fieldsOf(h), { done: !!h.todo && b.todo.done.includes(h.todo) });
    e.text = [h.todo, h.priority ? `[#${h.priority}]` : null, e.title].filter(Boolean).join(' ');
  }
  return move;
}

/**
 * Puts the entries of a kept view in step with a file that was edited since: each stays with its heading. Headings pair up by their titles from both ends of the
 * file, and one that alone differs between two that pair is the same one with a new title. False when the heading of an entry is gone or cannot be told.
 */
export function followFile(entries, before, after) {
  if (before === after) return true;
  const a = analyze(before), b = analyze(after);
  const same = (i, j) => a.heads[i].title === b.heads[j].title && a.heads[i].level === b.heads[j].level;
  let top = 0; const n = a.heads.length, m = b.heads.length;
  while (top < n && top < m && same(top, top)) top++;
  let end = 0;
  while (end < n - top && end < m - top && same(n - 1 - end, m - 1 - end)) end++;
  const pair = (i) => {
    if (i < top) return i;
    if (i >= n - end) return i + m - n;
    if (n - end - top === 1 && m - end - top === 1) return top;
    const mine = []; const now = [];
    for (let k = top; k < n - end; k++) if (a.heads[k].title === a.heads[i].title) mine.push(k);
    for (let k = top; k < m - end; k++) if (b.heads[k].title === a.heads[i].title) now.push(k);
    return mine.length === 1 && now.length === 1 ? now[0] : -1;
  };
  const moves = [];
  for (const e of entries) {
    let i = -1;
    while (i + 1 < n && a.heads[i + 1].line <= e.line) i++;
    const j = i < 0 ? -1 : pair(i);
    if (j < 0) return false;
    const h = b.heads[j];
    const line = h.line + e.line - a.heads[i].line;
    if (line > h.end) return false;
    moves.push([e, line, e.line === a.heads[i].line ? h : null]);
  }
  for (const [e, line, h] of moves) {
    e.line = line;
    if (h) { Object.assign(e, fieldsOf(h), { done: !!h.todo && b.todo.done.includes(h.todo) }); e.text = [h.todo, h.priority ? `[#${h.priority}]` : null, e.title].filter(Boolean).join(' '); }
  }
  return true;
}

const STAMP = /<(\d{4})-(\d\d)-(\d\d)[^>]*>/g;
/** Where the timestamp that put an entry in the agenda is: { at, stamp }, or null. A scheduled or deadline entry has its own; any other the one of its day, else the first. */
export function entryStamp(text, e) {
  const lines = text.split('\n');
  const start = lines.slice(0, e.line).join('\n').length + (e.line ? 1 : 0);
  const h = analyze(text).heads.find((x) => x.line === e.line);
  if (!h) return null;
  const own = lines.slice(h.line, h.bodyEnd).join('\n');
  const word = { scheduled: 'SCHEDULED', deadline: 'DEADLINE' }[e.kind];
  if (word) { const m = new RegExp(`${word}:\\s*(<[^>]*>)`).exec(own); return m ? { at: start + m.index + m[0].length - m[1].length, stamp: m[1] } : null; }
  const all = [...own.matchAll(STAMP)].filter((m) => !/(?:SCHEDULED|DEADLINE):\s*$/.test(own.slice(0, m.index)));
  const day = e.ts.toISOString().slice(0, 10);
  const m = all.find((x) => x[0].startsWith(`<${day}`) && (!e.time || x[0].includes(e.time.replace(/^0/, '')))) ?? all.find((x) => x[0].startsWith(`<${day}`)) ?? all[0];
  return m ? { at: start + m.index, stamp: m[0] } : null;
}

/**
 * S-right (dir 1) and S-left: moves the entry's date by `count` days; a date in the past goes to today with S-right. `unit` hour or minute
 * moves the time of day by an hour or five minutes, and nothing when the timestamp has none.
 * @returns {{ text: string, stamp: string }}
 */
export function moveEntryDate(text, e, dir, { today, count = 1, unit = 'day', step = 5 }) {
  const s = entryStamp(text, e);
  if (!s) throw new Error('Cannot find time stamp');
  const time = /\d{1,2}:\d\d/.exec(s.stamp);
  let r;
  if (unit === 'day') {
    const [y, m, d] = /(\d{4})-(\d\d)-(\d\d)/.exec(s.stamp).slice(1).map(Number);
    const late = Math.round((today.getTime() - Date.UTC(y, m - 1, d)) / 86400000);
    r = shiftStamp(text, s.at + 1, dir, { sideways: true, count: dir > 0 && late > 0 ? late : count });
  } else if (time) r = shiftStamp(text, s.at + time.index + (unit === 'hour' ? 1 : time[0].length - 1), dir, { count, step });
  const out = r?.text ?? text;
  return { text: out, stamp: /<[^>]*>/.exec(out.slice(s.at))[0] };
}
