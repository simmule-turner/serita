// Dragging a heading to another place of the outline. Emacs has no drag; the result is what its move and level commands give:
// a subtree (or just the heading and its own text) taken out, set to a level, and put in front of a heading. The levels
// that fit at a place are those at which the heading does not take in the heading that follows it (that heading's level up
// to one deeper than the heading before it), so a drop never changes the structure around it.

import { splitLines } from './parse.js';
import { analyze } from './outline.js';
import { relevel } from './subtree.js';
import { DEFAULT_TAGS_COLUMN } from './outline-edit.js';

const join = (lines) => lines.map((l) => l.text + l.eol).join('');

/** The levels that fit between the heading `prev` (null at the top) and the heading `next` (null at the end): [min, max]. */
export function fitLevels(prev, next) {
  const max = prev ? prev.level + 1 : 1;
  return { min: Math.min(next ? next.level : 1, max), max };
}

/** What a drop at `level` after `prev` is, for the tag shown while dragging: { kind: 'into' | 'same' | 'top', title }. */
export function dropMeaning(prev, level) {
  if (level <= 1 || !prev) return { kind: 'top', title: '' };
  if (level === prev.level + 1) return { kind: 'into', title: prev.title };
  let a = prev;
  while (a && a.level > level) a = a.parent;
  return a ? { kind: 'same', title: a.title } : { kind: 'top', title: '' };
}

/**
 * Moves the heading at `line` (with its whole subtree, or with `subtree` false only the heading and the text under it before its
 * first child) so that it comes before line `at` (a heading's line, or the number of lines for the end) at `level`.
 * @returns {{ text: string, line: number, remap: (n: number) => number | null }} `line` is where the heading is now
 */
export function dropHeading(text, line, at, level, { subtree = true, column = DEFAULT_TAGS_COLUMN } = {}) {
  const a = analyze(text);
  const h = a.heads.find((x) => x.line === line);
  if (!h) throw new Error('Not at a heading');
  if (!Number.isInteger(level) || level < 1) throw new Error('Cannot promote to level 0');
  const from = h.line;
  const to = subtree ? h.end : h.bodyEnd;
  if (at > from && at < to) throw new Error('Cannot move a heading into itself');
  const lines = splitLines(text);
  const size = to - from;
  const unit = relevel(join(lines.slice(from, to)), level, column);
  const moved = splitLines(unit.endsWith('\n') ? unit : `${unit}\n`);
  const rest = [...lines.slice(0, from), ...lines.slice(to)];
  const place = at <= from ? at : at - size;
  const result = [...rest.slice(0, place), ...moved, ...rest.slice(place)];
  const last = lines[lines.length - 1];
  for (let i = 0; i < result.length - 1; i++) if (result[i].eol === '') result[i] = { ...result[i], eol: '\n' };
  if (last.eol === '' && result.length) result[result.length - 1] = { ...result[result.length - 1], eol: '' };
  const remap = (n) => {
    if (n >= from && n < to) return n - from + place;
    const i = n < from ? n : n - size;
    return i < place ? i : i + size;
  };
  return { text: join(result), line: place, remap };
}
