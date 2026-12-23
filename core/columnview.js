// The interactive column view (org-columns): a table of the entries with the columns of the COLUMNS format, a cell edited at a time.
// Written from the Org manual and results recorded from Emacs 30.1 (conformance 0.1.221, 0.1.224); no Emacs or Org source was read.

import { analyze } from './outline.js';
import { settingsText } from './setupfile.js';
import { propertiesOf, setProperty } from './properties.js';
import { columnViewBody } from './columns.js';
import { cycleTodo, setPriority, setTags, setTitle } from './outline-edit.js';

const READ_ONLY = new Set(['ALLTAGS', 'CLOCKSUM', 'CLOCKSUM_T', 'DEADLINE', 'SCHEDULED', 'CLOSED', 'TIMESTAMP', 'TIMESTAMP_IA', 'FILE', 'CATEGORY', 'BLOCKED']);

/** The table: { format, cols, rows } where a row is { line, level, values, summed }; the heading with a COLUMNS property at or above `line` is the whole table. */
export function columnTable(text, ctx, line = 0) {
  const a = analyze(text);
  let scope = null;
  for (let x = a.heads.filter((y) => y.line <= line && line < y.end).pop(); x; x = x.parent) {
    if (propertiesOf(text, x.line).some(([n]) => n.toUpperCase() === 'COLUMNS')) { scope = x; break; }
  }
  const r = columnViewBody(text, { line: -1, params: new Map([['id', scope ? 'local' : 'global']]) }, { ...ctx, link: false, scope: scope ? scope.line : undefined });
  const rows = r.rows.map((row) => ({ ...row, values: row.values.map((v, j) => (r.cols[j].property.toUpperCase() === 'ITEM' ? v.replace(/\\vert/g, '|') : v)) }));
  return { cols: r.cols, rows, scope: scope ? scope.line : null };
}

/** The words of an _ALL value: "a b" is one word. */
const words = (s) => [...String(s).matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);

/** The values a column may hold: the TODO keywords, the priorities, or the NAME_ALL property of the entry or above it, or a #+PROPERTY: NAME_ALL line. */
export function allowedValues(text, line, property) {
  const key = String(property).toUpperCase();
  const a = analyze(text);
  if (key === 'TODO') return a.todo.sequences.flatMap((s) => [...s.open, ...s.done]);
  if (key === 'PRIORITY') return ['A', 'B', 'C'];
  if (READ_ONLY.has(key) || key === 'ITEM' || key === 'TAGS') return [];
  for (let x = a.heads.find((y) => y.line === line); x; x = x.parent) {
    const p = propertiesOf(text, x.line).find(([n]) => n.toUpperCase() === `${key}_ALL`);
    if (p) return words(p[1]);
  }
  const kw = [...settingsText(text).matchAll(/^[ \t]*#\+PROPERTY:[ \t]+(\S+)[ \t]+(.*?)[ \t]*$/gim)].reverse().find((m) => m[1].toUpperCase() === `${key}_ALL`);
  return kw ? words(kw[2]) : [];
}

/** The next (dir 1) or previous (dir -1) allowed value after `current`, wrapping round; a value that is not allowed goes to the first for next and the last for previous (Emacs 30.1, conformance 0.1.224). */
export function stepValue(values, current, dir) {
  if (!values.length) return null;
  const i = values.indexOf(current);
  if (i < 0) return dir > 0 ? values[0] : values[values.length - 1];
  return values[(i + dir + values.length) % values.length];
}

/** Whether the cell can be edited here. */
export const editable = (property) => !READ_ONLY.has(String(property).toUpperCase());

/** The text with the cell of the entry at `line` set to `value`. Throws when the column cannot be edited. */
export function setCell(text, line, property, value, { column } = {}) {
  const key = String(property).toUpperCase();
  if (!editable(key)) throw new Error(`Cannot edit the ${key} column`);
  if (key === 'ITEM') return setTitle(text, line, value, column).text;
  if (key === 'TODO') {
    if (value !== '' && !allowedValues(text, line, 'TODO').includes(value)) throw new Error(`${value} is not a TODO keyword`);
    return cycleTodo(text, line, 1, column, value === '' ? null : value).text;
  }
  if (key === 'PRIORITY') {
    if (value !== '' && !/^[A-Z]$/.test(value)) throw new Error('Priority must be a letter from A to Z');
    return setPriority(text, line, value === '' ? null : value, column).text;
  }
  if (key === 'TAGS') return setTags(text, line, value.split(/[^\p{L}\p{N}_@#%]+/u).filter(Boolean), column).text;
  return setProperty(text, line, property, value).text;
}
