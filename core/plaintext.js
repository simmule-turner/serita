// Editing in a buffer that is not an Org file (fundamental-mode and text-mode): TAB and RET as Emacs does them there, with tab characters
// (indent-tabs-mode is on and tab-width is 8). Written from the behavior Emacs 30.1 showed in conformance probes; no code from Emacs.

export const TAB_WIDTH = 8;

/** The column the text reaches, tabs counted to the next tab stop. */
export function columnOf(s) {
  let c = 0;
  for (const ch of s) c = ch === '\t' ? (Math.floor(c / TAB_WIDTH) + 1) * TAB_WIDTH : c + 1;
  return c;
}

/** The whitespace that takes a line from column `from` to column `to`: tabs as far as they go, then spaces. */
export function indentTo(from, to) {
  if (to <= from) return '';
  const tabs = Math.floor(to / TAB_WIDTH) - Math.floor(from / TAB_WIDTH);
  return tabs > 0 ? '\t'.repeat(tabs) + ' '.repeat(to % TAB_WIDTH) : ' '.repeat(to - from);
}

const lineStart = (text, p) => (p === 0 ? 0 : text.lastIndexOf('\n', p - 1) + 1);

/** The column of the next word start on the previous non-empty line, after column `col`; null when there is none. */
function indentPoint(text, ls, col) {
  let pe = ls - 1; // the newline ending the line before
  while (pe >= 0) {
    const ps = lineStart(text, pe);
    if (pe > ps) { // an empty line has nothing to line up with
      const line = text.slice(ps, pe);
      let i = 0;
      let c = 0;
      while (i < line.length && c < col) { c = ch(line[i], c); i++; }
      if (i >= line.length) return null; // the line is shorter than the column
      if (!/[ \t]/.test(line[i])) { while (i < line.length && !/[ \t]/.test(line[i])) { c = ch(line[i], c); i++; } if (i >= line.length) return null; }
      while (i < line.length && /[ \t]/.test(line[i])) { c = ch(line[i], c); i++; }
      return i >= line.length ? null : c;
    }
    pe = ps - 1;
  }
  return null;
}
const ch = (x, c) => (x === '\t' ? (Math.floor(c / TAB_WIDTH) + 1) * TAB_WIDTH : c + 1);

/** TAB (indent-for-tab-command with indent-relative): whitespace up to the next word start on the line above, else to the next tab stop. */
export function tab(text, pos) {
  const ls = lineStart(text, pos);
  const col = columnOf(text.slice(ls, pos));
  const at = indentPoint(text, ls, col);
  if (at !== null && at > col) {
    const ws = indentTo(col, at);
    return { text: text.slice(0, pos) + ws + text.slice(pos), pos: pos + ws.length };
  }
  // tab-to-tab-stop: the whitespace before point is replaced
  let from = pos;
  while (from > ls && /[ \t]/.test(text[from - 1])) from--;
  const base = columnOf(text.slice(ls, from));
  const ws = indentTo(base, (Math.floor(base / TAB_WIDTH) + 1) * TAB_WIDTH);
  return { text: text.slice(0, from) + ws + text.slice(pos), pos: from + ws.length };
}

/** RET: a newline, then the new line takes the indentation of the line above (none when that line is blank). */
export function newline(text, pos) {
  const t = `${text.slice(0, pos)}\n${text.slice(pos)}`;
  const ls = pos + 1;
  const prevStart = lineStart(t, pos);
  const prev = t.slice(prevStart, pos);
  const want = /^[ \t]*$/.test(prev) ? 0 : columnOf(/^[ \t]*/.exec(prev)[0]);
  let end = ls;
  while (end < t.length && /[ \t]/.test(t[end])) end++;
  const ws = indentTo(0, want);
  return { text: t.slice(0, ls) + ws + t.slice(end), pos: ls + ws.length };
}

/** A line break that takes the blanks around the cursor with it. */
export function newlineTrimmed(text, pos) {
  const left = text.slice(0, pos).replace(/[ \t]+$/, '');
  return { text: `${left}\n${text.slice(pos).replace(/^[ \t]+/, '')}`, pos: left.length + 1 };
}
/** C-j: a bare newline. */
export const newlineOnly = (text, pos) => ({ text: `${text.slice(0, pos)}\n${text.slice(pos)}`, pos: pos + 1 });

// Paragraph motion (M-{, M-}, M-h) as Emacs does it outside Org: paragraphs are separated by lines that hold only whitespace.
const lines = (text) => { const out = []; let at = 0; for (const l of text.split('\n')) { out.push({ from: at, to: at + l.length, blank: /^[ \t\f]*$/.test(l) }); at += l.length + 1; } return out; };
const lineIndex = (ls, p) => { let i = 0; while (i + 1 < ls.length && ls[i + 1].from <= p) i++; return i; };

/** M-}: past the blank lines, then to the start of the blank line that ends the paragraph (or the end of the text). */
export function forwardParagraph(text, p, n = 1) {
  const ls = lines(text);
  let i = lineIndex(ls, p);
  let pos = p;
  for (let k = 0; k < n; k++) {
    while (i < ls.length && ls[i].blank) i++;
    while (i < ls.length && !ls[i].blank) i++;
    pos = i < ls.length ? ls[i].from : text.length;
    if (i >= ls.length) break;
  }
  return pos;
}

/** M-{: back over blank lines, then to the start of the blank line that begins the paragraph (or the start of the text). */
export function backwardParagraph(text, p, n = 1) {
  const ls = lines(text);
  let i = lineIndex(ls, p);
  if (p === ls[i].from) i--; // point at a line start belongs to the line above
  let pos = p;
  for (let k = 0; k < n; k++) {
    while (i >= 0 && ls[i].blank) i--;
    while (i >= 0 && !ls[i].blank) i--;
    pos = i >= 0 ? ls[i].from : 0;
    if (i < 0) break;
  }
  return pos;
}

/** M-h: the paragraph around point as { begin, end }; end is where the blank line after it starts. */
export function paragraphAt(text, p) {
  const ls = lines(text);
  let i = lineIndex(ls, p);
  while (i < ls.length && ls[i].blank) i++;
  if (i >= ls.length) return { begin: text.length, end: text.length };
  let b = i;
  while (b > 0 && !ls[b - 1].blank) b--;
  let e = i;
  while (e < ls.length && !ls[e].blank) e++;
  return { begin: ls[b].from, end: e < ls.length ? ls[e].from : text.length };
}
