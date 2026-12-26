// M-s o (occur): the lines of a buffer that match a regexp, listed as Emacs lists them, and the line of the buffer each row stands for with the column of its first match. No DOM here.
// Written from the Emacs manual's description; no Emacs source was read.

import { emacsRegexp, hasUpper } from './regexp.js';

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** The *Occur* text and, for each row under the title, its line in the buffer (from 0) and the column of the first match, in `cols`. `text` is null when nothing matches. */
export function occur(text, pattern, title, { fold = !hasUpper(pattern), name = pattern } = {}) {
  const re = emacsRegexp(pattern, fold);
  const rows = [];
  let matches = 0;
  text.split('\n').forEach((l, line) => {
    let n = 0;
    let col = 0;
    re.lastIndex = 0;
    for (let m = re.exec(l); m; m = re.exec(l)) { if (n++ === 0) col = m.index; if (m[0] === '') { re.lastIndex++; if (re.lastIndex > l.length) break; } }
    if (n > 0) { matches += n; rows.push({ line, col, text: l }); }
  });
  if (rows.length === 0) return { text: null, lines: [], cols: [], matches };
  const inLines = matches === rows.length ? '' : ` in ${count(rows.length, 'line', 'lines')}`;
  const head = `${count(matches, 'match', 'matches')}${inLines} for "${name}" in buffer: ${title}`;
  return { text: `${head}\n${rows.map((r) => `${String(r.line + 1).padStart(7)}:${r.text}`).join('\n')}\n`, lines: rows.map((r) => r.line), cols: rows.map((r) => r.col), matches };
}

/**
 * The lines of several files that match (C-c a /): the *Occur* text and, for each line of it, what it stands for: { file, line, col }, or null for a title.
 * One file gives the same text as `occur`.
 */
export function occurIn(files, pattern, how = {}) {
  const found = files.map((f, file) => ({ file, title: f.title, ...occur(f.text, pattern, f.title, how) })).filter((r) => r.text !== null);
  const matches = found.reduce((n, r) => n + r.matches, 0);
  const rowsOf = (r) => [null, ...r.lines.map((line, i) => ({ file: r.file, line, col: r.cols[i] }))];
  if (!found.length) return { text: null, rows: [], matches };
  if (found.length === 1 && files.length === 1) return { text: found[0].text, rows: rowsOf(found[0]), matches };
  const lines = found.reduce((n, r) => n + r.lines.length, 0);
  const inLines = matches === lines ? '' : ` in ${count(lines, 'line', 'lines')}`;
  const body = found.map((r) => `${r.text.split('\n')[0].replace(` for "${how.name ?? pattern}"`, '')}\n${r.text.slice(r.text.indexOf('\n') + 1)}`).join('');
  return { text: `${count(matches, 'match', 'matches')}${inLines} total for "${how.name ?? pattern}":\n${body}`, rows: [null, ...found.flatMap(rowsOf)], matches };
}
