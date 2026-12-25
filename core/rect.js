// Rectangle commands (C-x r k, d, y, o, c, N, t and M-w), written from the answers Emacs 30.1 gave in conformance 0.1.160 and 0.1.161.
// A rectangle is the columns between the cursor and the mark, on every line from one to the other. Columns are screen columns: a tab goes to the next multiple of 8
// and a wide character takes two.

const TAB = 8;
const wide = (c) => (c >= 0x1100 && c <= 0x115f) || (c >= 0x2e80 && c <= 0xa4cf) || (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xf900 && c <= 0xfaff) || (c >= 0xfe30 && c <= 0xfe6f) || (c >= 0xff00 && c <= 0xff60) || (c >= 0xffe0 && c <= 0xffe6) || (c >= 0x20000 && c <= 0x3fffd);
/** Characters that take no column of their own: joiners, marks and the skin tones after an emoji. */
const NO_WIDTH = /^[\p{Mn}\p{Me}\p{Cf}]$/u;
/** The parts of a line that Org does not show: the brackets of a link, and its address when it has a description. */
const hiddenParts = (line) => {
  const out = [];
  for (const m of line.matchAll(/\[\[([^\][]+)\](?:\[([^\][]+)\])?\]/g)) {
    const end = m.index + m[0].length;
    if (m[2] === undefined) out.push([m.index, m.index + 2], [end - 2, end]); else out.push([m.index, end - m[2].length - 2], [end - 2, end]);
  }
  return out;
};
/** Screen column where each character of a line starts, then where the line ends. */
const columns = (line) => {
  const at = [];
  let col = 0;
  const gone = hiddenParts(line);
  for (const ch of line) {
    const c = ch.codePointAt(0);
    const here = at.length;
    for (let i = 0; i < ch.length; i++) at.push(col);
    if (gone.some(([a, b]) => here >= a && here < b) || NO_WIDTH.test(ch)) continue;
    col = ch === '\t' ? Math.floor(col / TAB) * TAB + TAB : col + (wide(c) ? 2 : 1);
  }
  at.push(col);
  return at;
};
/** The index of the first character that starts at or after a column, or the end of the line. */
const indexAt = (line, col) => { const at = columns(line); let i = 0; for (const ch of line) { if (at[i] >= col && at[i + ch.length] > at[i]) return i; i += ch.length; } return line.length; };
const endCol = (line) => columns(line).at(-1);
const colOf = (line, idx) => columns(line)[idx];
const pad = (n) => ' '.repeat(Math.max(0, n));

const split = (text) => {
  const lines = text.split('\n');
  const where = (p) => { let at = 0; for (let i = 0; i < lines.length; i++) { if (p <= at + lines[i].length) return { row: i, idx: p - at }; at += lines[i].length + 1; } return { row: lines.length - 1, idx: lines.at(-1).length }; };
  const offset = (row, idx) => { let at = 0; for (let i = 0; i < row; i++) at += lines[i].length + 1; return at + Math.min(idx, lines[row].length); };
  return { lines, where, offset };
};
/** The line with the tab that a column falls inside made spaces, so it can be cut there (conformance 0.1.257 rect-kill). */
const splitTab = (line, col) => {
  const at = columns(line);
  for (let i = 0; i < line.length; i++) if (line[i] === '\t' && at[i] < col && at[i + 1] > col) return line.slice(0, i) + ' '.repeat(at[i + 1] - at[i]) + line.slice(i + 1);
  return line;
};
const frame = (text, point, mark, cutting = true) => {
  const s = split(text);
  const a = s.where(point);
  const b = s.where(mark);
  const ca = colOf(s.lines[a.row], a.idx);
  const cb = colOf(s.lines[b.row], b.idx);
  const [top, bottom, left, right] = [Math.min(a.row, b.row), Math.max(a.row, b.row), Math.min(ca, cb), Math.max(ca, cb)];
  if (cutting) for (let r = top; r <= bottom; r++) for (const col of [left, right]) s.lines[r] = splitTab(s.lines[r], col);
  return { s, a, b, top, bottom, left, right };
};
const rebuild = (f) => f.s.lines.join('\n');
const piece = (line, left, right) => {
  const s = indexAt(line, left);
  const e = indexAt(line, right);
  return line.slice(s, e) + pad(right - Math.max(left, endCol(line)));
};
const cut = (line, left, right) => { const s = indexAt(line, left); const e = indexAt(line, right); return line.slice(0, s) + line.slice(e); };
const atCol = (f, row, col) => f.s.offset(row, indexAt(f.s.lines[row], col));

/** C-x r k and C-x r d: take the rectangle out. Point and mark stay on their lines, at the left column. { text, point, mark, rect } */
export function deleteRectangle(text, point, mark) {
  const f = frame(text, point, mark);
  const rect = [];
  for (let r = f.top; r <= f.bottom; r++) { rect.push(piece(f.s.lines[r], f.left, f.right)); f.s.lines[r] = cut(f.s.lines[r], f.left, f.right); }
  return { text: rebuild(f), point: atCol(f, f.a.row, f.left), mark: atCol(f, f.b.row, f.left), rect };
}
/** C-x r M-w: the rectangle as a list of strings; the text does not change. */
export function copyRectangle(text, point, mark) {
  const f = frame(text, point, mark, false);
  return f.s.lines.slice(f.top, f.bottom + 1).map((l) => piece(l, f.left, f.right));
}
/** C-x r y: put the rectangle's upper left corner at p, on the lines below it; lines that are missing are added, and short ones padded with spaces. Mark at p, point after the last piece. */
export function yankRectangle(text, p, rect) {
  if (rect.every((x) => x === '')) return { text, point: p, mark: p };
  const s = split(text);
  const at = s.where(p);
  const col = colOf(s.lines[at.row], at.idx);
  let endIdx = 0;
  rect.forEach((str, i) => {
    const row = at.row + i;
    while (s.lines.length <= row) s.lines.push('');
    s.lines[row] += pad(col - endCol(s.lines[row]));
    const idx = indexAt(s.lines[row], col);
    s.lines[row] = s.lines[row].slice(0, idx) + str + s.lines[row].slice(idx);
    endIdx = idx + str.length;
  });
  return { text: s.lines.join('\n'), point: s.offset(at.row + rect.length - 1, endIdx), mark: p };
}
/** C-x r o: open the rectangle, shifting its text right (a line that does not reach past the left column is left alone, unless `fill`: a number was typed). Point goes to where the region began, and the mark keeps its place in the text. */
export function openRectangle(text, point, mark, fill = false) {
  const f = frame(text, point, mark);
  const width = f.right - f.left;
  const moves = [];
  for (let r = f.top; r <= f.bottom; r++) { const l = f.s.lines[r]; if (fill && endCol(l) <= f.left) { f.s.lines[r] = l + pad(f.right - endCol(l)); continue; } if (endCol(l) > f.left) { const i = indexAt(l, f.left); f.s.lines[r] = l.slice(0, i) + pad(width) + l.slice(i); moves.push(r); } }
  const col = colOf(split(text).lines[f.b.row], f.b.idx);
  const m = f.s.offset(f.b.row, indexAt(split(text).lines[f.b.row], col) + (moves.includes(f.b.row) && col > f.left ? width : 0));
  return { text: rebuild(f), point: Math.min(point, mark), mark: m };
}
/** C-x r c: blank the rectangle with spaces; where it reaches the end of a line the text is just cut, unless `fill`: a number was typed. Point and mark stay on their lines, at the left column. */
export function clearRectangle(text, point, mark, fill = false) {
  const f = frame(text, point, mark);
  for (let r = f.top; r <= f.bottom; r++) {
    const l = f.s.lines[r];
    if (endCol(l) <= f.left) { if (fill) f.s.lines[r] = l + pad(f.right - endCol(l)); continue; }
    const s = indexAt(l, f.left);
    const e = indexAt(l, f.right);
    f.s.lines[r] = l.slice(0, s) + (e >= l.length && !fill ? '' : pad(f.right - f.left)) + l.slice(e);
  }
  return { text: rebuild(f), point: atCol(f, f.a.row, f.left), mark: atCol(f, f.b.row, f.left) };
}
/** C-x r t: replace the rectangle on each line with a string (short lines are padded with spaces to the left column). Point goes after the string on the last line, mark to the left column on its own line. */
export function stringRectangle(text, point, mark, str) {
  const f = frame(text, point, mark);
  for (let r = f.top; r <= f.bottom; r++) {
    let l = f.s.lines[r];
    l += pad(f.left - endCol(l));
    const s = indexAt(l, f.left);
    const e = indexAt(l, f.right);
    f.s.lines[r] = l.slice(0, s) + str + l.slice(e);
  }
  return { text: rebuild(f), point: f.s.offset(f.bottom, indexAt(f.s.lines[f.bottom], f.left) + str.length), mark: atCol(f, f.b.row, f.left) };
}
/** C-x r N: number the lines of the rectangle in front of its left column ("1 ", "2 ", ..., right-aligned to the width of the number after the last one; start is 1 unless given). Point and mark keep their place in the text. */
export function numberLines(text, point, mark, start = 1) {
  const f = frame(text, point, mark);
  const width = String(start + f.bottom - f.top + 1).length;
  const moved = [f.a, f.b].map((w) => ({ row: w.row, col: colOf(f.s.lines[w.row], w.idx) }));
  const wasShort = [f.a, f.b].map((w) => endCol(f.s.lines[w.row]) < f.left);
  for (let r = f.top; r <= f.bottom; r++) {
    let l = f.s.lines[r];
    l += pad(f.left - endCol(l));
    const i = indexAt(l, f.left);
    f.s.lines[r] = l.slice(0, i) + `${String(start + r - f.top).padStart(width)} ` + l.slice(i);
  }
  const place = (m, short) => { const n = `${String(start + m.row - f.top).padStart(width)} `.length; return atCol(f, m.row, short ? f.left + n : m.col > f.left ? m.col + n : m.col); };
  return { text: rebuild(f), point: place(moved[0], wasShort[0]), mark: place(moved[1], wasShort[1]) };
}
