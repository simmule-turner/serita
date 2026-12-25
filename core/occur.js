// M-s o (occur): the lines of a buffer that match a regexp, listed as Emacs lists them, and the line of the buffer each row stands for with the column of its first match. No DOM here.
// Written from the Emacs manual's description; no Emacs source was read.

import { emacsRegexp, hasUpper } from './regexp.js';

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** The *Occur* text and, for each row under the title, its line in the buffer (from 0) and the column of the first match, in `cols`. `text` is null when nothing matches. */
export function occur(text, pattern, title) {
  const re = emacsRegexp(pattern, !hasUpper(pattern));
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
  const head = `${count(matches, 'match', 'matches')}${inLines} for "${pattern}" in buffer: ${title}`;
  return { text: `${head}\n${rows.map((r) => `${String(r.line + 1).padStart(7)}:${r.text}`).join('\n')}\n`, lines: rows.map((r) => r.line), cols: rows.map((r) => r.col), matches };
}
