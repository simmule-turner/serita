// The interactive column view (org-columns): a table of the entries with the columns of the COLUMNS format, a cell edited at a time.
// Written from the Org manual and results recorded from Emacs 30.1 (conformance 0.1.221, 0.1.224); no Emacs or Org source was read.

import { analyze } from './outline.js';
import { splitLines } from './parse.js';
import { propertiesOf, setProperty } from './properties.js';
import { valuesFor } from './property-get.js';
import { columnViewBody, summarize } from './columns.js';
import { cycleTodo, setPriority, setTags, setTitle } from './outline-edit.js';

const READ_ONLY = new Set(['ALLTAGS', 'CLOCKSUM', 'CLOCKSUM_T', 'DEADLINE', 'SCHEDULED', 'CLOSED', 'TIMESTAMP', 'TIMESTAMP_IA', 'FILE', 'CATEGORY', 'BLOCKED']);

/**
 * The table: { cols, rows, scope } where a row is { line, level, values, summed }. It holds the subtree of the heading with a COLUMNS property at or above `line`, else the subtree
 * of the heading at `line`, and the whole file above the first heading or with `whole` (the Org manual, Using column view; conformance 0.1.261). `scope` is the heading the format came from.
 */
export function columnTable(text, ctx, line = 0, { whole = false } = {}) {
  const a = analyze(text);
  let scope = null;
  const here = whole ? null : a.heads.filter((y) => y.line <= line && line < y.end).pop() ?? null;
  for (let x = here; x; x = x.parent) {
    if (propertiesOf(text, x.line).some(([n]) => n.toUpperCase() === 'COLUMNS')) { scope = x; break; }
  }
  const r = columnViewBody(text, { line: -1, params: new Map([['id', here ? 'local' : 'global']]) }, { ...ctx, link: false, scope: here ? (scope ?? here).line : undefined });
  const rows = r.rows.map((row) => ({ ...row, values: row.values.map((v, j) => (r.cols[j].property.toUpperCase() === 'ITEM' ? v.replace(/\\vert/g, '|') : v)) }));
  return { cols: r.cols, rows, scope: scope ? scope.line : null };
}

/** The columns of the agenda's column view for the entries at `lines` of a text: { cols, rows }, a row for each line, or null where it is no heading. */
export function columnRows(text, ctx, format, lines) {
  const r = columnViewBody(text, { line: -1, params: new Map([['id', 'global'], ...(format ? [['format', format]] : [])]) }, { ...ctx, link: false });
  const by = new Map(r.rows.map((row) => [row.line, { ...row, values: row.values.map((v, j) => (r.cols[j].property.toUpperCase() === 'ITEM' ? v.replace(/\\vert/g, '|') : v)) }]));
  return { cols: r.cols, rows: lines.map((l) => by.get(l) ?? null) };
}

/**
 * The rows of the agenda's columns with the sums: `groups` is [{ title, rows }], a day or the whole list, and each gets a row of its own before its entries that sums their
 * values, when a column of the format has a summary and the group has entries (conformance 0.1.261). A row is { title, values } for a sum, else one of columnRows.
 */
export function withSums(cols, groups) {
  const sums = cols.some((c) => c.summary !== null && !READ_ONLY.has(c.property.toUpperCase()));
  return groups.flatMap(({ title, rows }) => {
    if (!sums || !rows.length) return rows;
    const values = cols.map((c, j) => {
      if (c.property.toUpperCase() === 'ITEM') return title;
      const all = c.summary === null || READ_ONLY.has(c.property.toUpperCase()) ? [] : rows.map((r) => r?.values[j] ?? '').filter((v) => v !== '');
      return all.length ? summarize(c.summary, all, c.fmt) : '';
    });
    return [{ title, values }, ...rows];
  });
}

/** The values a column may hold: the TODO keywords, the priorities, or the NAME_ALL property of the entry or above it, or a #+PROPERTY: NAME_ALL line. */
export function allowedValues(text, line, property, summary = null) {
  const key = String(property).toUpperCase();
  const a = analyze(text);
  if (key === 'TODO') return [...a.todo.sequences.flatMap((s) => [...s.open, ...s.done]), '']; // no state comes after the last keyword (conformance 0.1.260)
  if (key === 'PRIORITY') return ['A', 'B', 'C'];
  if (READ_ONLY.has(key) || key === 'ITEM' || key === 'TAGS') return [];
  const own = valuesFor(text, line, property);
  return own.length || !/^X[/%]?$/.test(summary ?? '') ? own : ['[ ]', '[X]']; // a column of checkboxes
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

/** The columns written as a format line has them. */
export const formatText = (cols) => cols.map((c) => `%${c.width ?? ''}${c.property}${c.title !== c.property ? `(${c.title})` : ''}${c.summary ? `{${c.summary}${c.fmt ? `;${c.fmt}` : ''}}` : ''}`).join(' ');

/**
 * Keeps a changed format where the view took it from: the COLUMNS property of the heading at `scope`, or the #+COLUMNS: line, which is added at the
 * top of a file that has none (conformance 0.1.259).
 */
export function storeFormat(text, scope, cols) {
  const format = formatText(cols);
  if (scope !== null) return setProperty(text, scope, 'COLUMNS', format).text;
  const lines = splitLines(text);
  const i = lines.findIndex((l) => /^[ \t]*#\+columns:/i.test(l.text));
  if (i < 0) return `#+COLUMNS: ${format}\n${text}`;
  lines[i] = { ...lines[i], text: lines[i].text.replace(/^([ \t]*#\+columns:).*$/i, `$1 ${format.replaceAll('$', '$$$$')}`) };
  return lines.map((l) => l.text + l.eol).join('');
}

/** The columns with the one at `j` moved by `dir`; null when there is no room. */
export function moveColumn(cols, j, dir) {
  if (j + dir < 0 || j + dir >= cols.length) return null;
  const out = [...cols];
  [out[j], out[j + dir]] = [out[j + dir], out[j]];
  return out;
}

/** Sets the allowed values of a property (NAME_ALL) where they are found, on the entry or above it, else on the first entry of the view. */
export function setAllowed(text, line, property, values, first) {
  const name = `${property}_ALL`;
  for (let x = analyze(text).heads.find((h) => h.line === line); x; x = x.parent) {
    if (propertiesOf(text, x.line).some(([n]) => n.toUpperCase() === name.toUpperCase())) return setProperty(text, x.line, name, values).text;
  }
  const lines = splitLines(text);
  const own = lines.findIndex((l) => new RegExp(`^[ \\t]*#\\+property:[ \\t]+${name.replace(/[-+]/g, '\\$&')}(?:[ \\t]|$)`, 'i').test(l.text));
  if (own >= 0) { lines[own] = { ...lines[own], text: lines[own].text.replace(/^([ \t]*#\+property:[ \t]+\S+).*$/i, (_, a) => `${a} ${values}`) }; return lines.map((l) => l.text + l.eol).join(''); }
  return setProperty(text, first, name, values).text;
}
