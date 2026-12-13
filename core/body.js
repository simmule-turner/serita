// A heading's body: the text under it, after its planning line and properties drawer, up to its first sub-heading.

import { splitLines } from './parse.js';
import { headOf, drawerOf } from './properties.js';
import { analyze } from './outline.js';

const join = (lines) => lines.map((l) => l.text + l.eol).join('');

/** Where the body is: line numbers `start` up to (not including) `end`. */
function span(text, line, whole = false) {
  const { h } = headOf(text, line);
  const lines = splitLines(text);
  const d = drawerOf(lines, h);
  return { lines, h, start: whole ? h.line + 1 : d.begin === null ? d.at : d.end + 1, end: h.bodyEnd };
}

/** The body of the heading at `line`, without the final newline. With `whole` it is everything under the heading line (planning line, drawers and all) up to its first sub-heading. */
export function bodyOf(text, line, whole = false) {
  const { lines, start, end } = span(text, line, whole);
  return lines.slice(start, Math.max(start, end)).map((l) => l.text + l.eol).join('').replace(/\n$/, '');
}

/** Replaces the body of the heading at `line`. An empty body removes it. Returns { text, line, remap }. */
export function setBody(text, line, body, whole = false) {
  const { lines, start, end } = span(text, line, whole);
  const stop = Math.max(start, end);
  const last = lines.length - 1;
  const keepNoEol = stop > last && lines[last].eol === '' && stop > start;
  const fresh = body === '' ? [] : splitLines(body.replace(/\n?$/, '\n')).map((l) => ({ ...l }));
  if (fresh.length && keepNoEol) fresh[fresh.length - 1].eol = '';
  if (start > 0 && start - 1 <= last && lines[start - 1].eol === '' && fresh.length) lines[start - 1] = { ...lines[start - 1], eol: '\n' };
  const delta = fresh.length - (stop - start);
  lines.splice(start, stop - start, ...fresh);
  return { text: join(lines), line, remap: (n) => (n >= stop ? n + delta : n) };
}

/** The lines before the first heading (the file header), without the final newline. */
export function headerOf(text) {
  const lines = splitLines(text);
  const first = analyze(text).heads[0]?.line ?? lines.length;
  return lines.slice(0, first).map((l) => l.text + l.eol).join('').replace(/\n$/, '');
}

/** Replaces the file header. An empty header removes it. */
export function setHeader(text, header) {
  const lines = splitLines(text);
  const first = analyze(text).heads[0]?.line ?? lines.length;
  const fresh = header === '' ? [] : splitLines(header.replace(/\n?$/, '\n')).map((l) => ({ ...l }));
  const last = lines.length - 1;
  if (first > last && lines[last]?.eol === '' && fresh.length) fresh[fresh.length - 1].eol = '';
  lines.splice(0, first, ...fresh);
  return { text: join(lines), line: 0, remap: (n) => (n >= first ? n + fresh.length - first : n) };
}
