// Editing keys of emacs-lisp-mode on top of the Lisp indentation (core/lisp-indent.js): TAB, RET, DEL, C-M-q, M-; and C-M-t, with tab
// characters in the indentation as Emacs's indent-tabs-mode gives them. Written from behavior Emacs 30.1 showed in conformance probes
// (0.1.138); no Emacs source was read.

import { indentOf } from './lisp-indent.js';
import { TAB_WIDTH, columnOf, indentTo } from './plaintext.js';
import { backwardSexp, forwardSexp } from './sexpkeys.js';
import { fillParagraph } from './fill.js';
import { newLineIndent, spaces } from './indentline.js';

const COMMENT_COLUMN = 40;
const lineStart = (t, p) => (p === 0 ? 0 : t.lastIndexOf('\n', p - 1) + 1);
const lineEnd = (t, p) => { const e = t.indexOf('\n', p); return e < 0 ? t.length : e; };
const lineNo = (t, p) => { let n = 0; for (let i = t.indexOf('\n'); i >= 0 && i < p; i = t.indexOf('\n', i + 1)) n++; return n; };
const leading = (s) => /^[ \t]*/.exec(s)[0];

/** The text with the leading whitespace of every line written as spaces, so the indenter sees real columns. */
const expand = (t) => t.split('\n').map((l) => { const w = leading(l); return ' '.repeat(columnOf(w)) + l.slice(w.length); }).join('\n');

/** Line `n` with its indentation set to the Lisp one; { text, delta, from, oldLen, newLen } or null when the line stays as it is (inside a string, say). */
function setIndent(text, norm, n, { blank = true } = {}) {
  const lines = text.split('\n');
  const nl = norm.split('\n');
  if (!blank && /^[ \t]*$/.test(lines[n])) return null;
  const col = indentOf(norm, n, { comments: true });
  if (col === null || col === undefined) return null;
  const oldLen = leading(lines[n]).length;
  const ws = indentTo(0, col);
  lines[n] = ws + lines[n].slice(oldLen);
  nl[n] = ' '.repeat(col) + nl[n].slice(leading(nl[n]).length);
  const from = lines.slice(0, n).reduce((a, l) => a + l.length + 1, 0) - 0;
  return { text: lines.join('\n'), norm: nl.join('\n'), from: text.split('\n').slice(0, n).reduce((a, l) => a + l.length + 1, 0), oldLen, newLen: ws.length };
}

/** TAB: the line takes its Lisp indentation; point stays in the text, or goes to the first character when it was in the indentation. */
export function tab(text, pos) {
  const n = lineNo(text, pos);
  const r = setIndent(text, expand(text), n);
  if (!r) return { text, pos };
  const inside = pos - r.from <= r.oldLen;
  return { text: r.text, pos: inside ? r.from + r.newLen : pos + (r.newLen - r.oldLen) };
}

/** RET: a new line indented as Lisp wants it, after the whitespace before point is dropped; inside a string it is a bare newline. */
export function newline(text, pos) {
  const plainText = `${text.slice(0, pos)}\n${text.slice(pos)}`;
  const n = lineNo(plainText, pos + 1);
  if (indentOf(expand(plainText), n, { comments: true }) === null) return { text: plainText, pos: pos + 1 };
  let cut = pos;
  while (cut > lineStart(text, pos) && /[ \t]/.test(text[cut - 1])) cut--;
  const t = `${text.slice(0, cut)}\n${text.slice(pos)}`;
  const r = setIndent(t, expand(t), n);
  if (!r) return { text: t, pos: cut + 1 };
  return { text: r.text, pos: r.from + r.newLen };
}

/** C-j: a bare newline. */
export const newlineOnly = (text, pos) => ({ text: `${text.slice(0, pos)}\n${text.slice(pos)}`, pos: pos + 1 });

/** DEL: deletes a character; a tab before point becomes spaces first, so one column goes (backward-delete-char-untabify). */
export function deleteBackward(text, pos) {
  if (pos === 0) return { text, pos, error: 'beginning-of-buffer' };
  if (text[pos - 1] !== '\t') return { text: text.slice(0, pos - 1) + text.slice(pos), pos: pos - 1 };
  const ls = lineStart(text, pos);
  const width = columnOf(text.slice(ls, pos)) - columnOf(text.slice(ls, pos - 1));
  const spaces = ' '.repeat(width - 1);
  return { text: text.slice(0, pos - 1) + spaces + text.slice(pos), pos: pos - 1 + spaces.length };
}

/** The end of the expression that starts at or after pos: its first and last character offsets, or null for an atom (nothing to indent). */
function sexpEnd(text, pos) {
  let i = pos;
  while (i < text.length && /[ \t\n]/.test(text[i])) i++;
  while (i < text.length && /['`,@#]/.test(text[i])) i++;
  if (!/[([]/.test(text[i] ?? '')) return null;
  const r = forwardSexp(text, i, 1);
  return r.error ? null : r.pos;
}

/** C-M-q: every line after the first of the expression after point gets its Lisp indentation. */
export function indentSexp(text, pos) {
  const end = sexpEnd(text, pos);
  if (end === null) return { text, pos };
  let t = text;
  let norm = expand(text);
  let p = pos;
  const last = lineNo(text, end);
  for (let n = lineNo(text, pos) + 1; n <= last; n++) {
    const r = setIndent(t, norm, n, { blank: false });
    if (!r) continue;
    if (r.from + r.oldLen <= p) p += r.newLen - r.oldLen;
    t = r.text; norm = r.norm;
  }
  return { text: t, pos: p };
}

/** The offset of the `;` that starts the comment on a line, or -1 (a `;` in a string or after `?` is not one). */
function commentStart(line) {
  let inStr = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inStr) { if (c === '\\') i++; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === '?') i++;
    else if (c === ';') return i;
  }
  return -1;
}

/** M-; on a line: a blank line gets ";; " at its Lisp indentation; code gets a comment in column 40; an existing comment moves there. Point goes to the comment's text. */
export function commentDwim(text, pos) {
  const ls = lineStart(text, pos);
  const le = lineEnd(text, pos);
  const line = text.slice(ls, le);
  const swap = (body, at) => ({ text: text.slice(0, ls) + body + text.slice(le), pos: ls + at });
  if (/^[ \t]*$/.test(line)) {
    const t = `${text.slice(0, ls)}${text.slice(le)}`;
    const col = indentOf(expand(t), lineNo(t, ls), { comments: true }) ?? 0;
    const ws = indentTo(0, col);
    return swap(`${ws};; `, ws.length + 3);
  }
  const c = commentStart(line);
  const code = (c < 0 ? line : line.slice(0, c)).replace(/[ \t]+$/, '');
  const base = columnOf(code);
  // a comment that starts with one ; and has no code before it moves to the comment column; ;; and ;;; stay where they are
  const single = code === '' && /^;(?!;)/.test(line.slice(c));
  const gap = code === '' ? (single && columnOf(leading(line)) < COMMENT_COLUMN ? indentTo(0, COMMENT_COLUMN) : leading(line)) : indentTo(base, Math.max(COMMENT_COLUMN, base + 1));
  if (c < 0) return swap(`${code}${gap};`, code.length + gap.length + 1);
  const comment = line.slice(c);
  const skip = /^;+[ \t]*/.exec(comment)[0].length;
  return swap(`${code}${gap}${comment}`, code.length + gap.length + skip);
}

/** C-M-t: swaps the expression before point with the one after; point ends after both. */
export function transposeSexps(text, pos) {
  const after = forwardSexp(text, pos, 1);
  const before = backwardSexp(text, pos, 1);
  if (after.error || before.error) return { text, pos, error: after.error ?? before.error };
  const aStart = backwardSexp(text, after.pos, 1).pos;
  const bEnd = forwardSexp(text, before.pos, 1).pos;
  const first = text.slice(before.pos, bEnd);
  const mid = text.slice(bEnd, aStart);
  const second = text.slice(aStart, after.pos);
  return { text: text.slice(0, before.pos) + second + mid + first + text.slice(after.pos), pos: after.pos };
}

export { TAB_WIDTH };

/** Where the strings and comments of Lisp text are: [open quote, closing quote] pairs, and for each line the offset of the semicolon that starts a comment. */
function syntax(text) {
  const strings = [];
  const comments = new Map();
  let line = 0; let open = -1;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (open >= 0) { if (ch === '\\') i++; else if (ch === '"') { strings.push([open, i]); open = -1; } else if (ch === '\n') line++; continue; }
    if (ch === '\n') line++;
    else if (ch === '"') open = i;
    else if (ch === ';') { comments.set(line, i); const e = text.indexOf('\n', i); if (e < 0) break; i = e - 1; }
    else if (ch === '?') i += text[i + 1] === '\\' ? 2 : 1;
  }
  if (open >= 0) strings.push([open, text.length]);
  return { strings, comments };
}

/** M-q in Emacs Lisp: wraps the comment on point's line (a line of its own or after code, at column 70), or the paragraph of the string around point (at column 72). Null elsewhere. */
export function fillLisp(text, pos, { column = 70, docColumn = 72, justify = false } = {}) {
  const { strings, comments } = syntax(text);
  const row = lineNo(text, pos);
  const ls = lineStart(text, pos);
  const semi = comments.get(row);
  if (semi !== undefined) return fillComment(text, pos, semi, column, justify);
  const str = strings.find(([a, b]) => a < pos && pos <= b);
  if (str) return fillString(text, pos, str, docColumn, justify);
  return null;
}

/** A comment on point's line: the run of comment lines with the same prefix, or the comment after code, joined and wrapped with the prefix repeated. */
function fillComment(text, pos, semi, column, justify) {
  const lines = text.split('\n');
  const starts = [];
  for (let i = 0, a = 0; i < lines.length; i++) { starts.push(a); a += lines[i].length + 1; }
  const row = lineNo(text, pos);
  const beforeSemi = text.slice(starts[row], semi);
  const trailing = beforeSemi.trim() !== '';
  const marker = /^;+[ \t]?/.exec(text.slice(semi))[0];
  const prefix = beforeSemi + marker;
  const cont = trailing ? indentTo(0, columnOf(beforeSemi)) + marker : prefix;
  const textOf = (l) => l.slice(prefix.length);
  if (!trailing && textOf(lines[row]).trim() === '') return null;
  let from = row; let to = row;
  if (!trailing) { while (from > 0 && lines[from - 1].startsWith(prefix) && textOf(lines[from - 1]).trim() !== '') from--; }
  while (to + 1 < lines.length && (trailing ? (lines[to + 1].startsWith(cont) && columnOf(/^[ \t]*/.exec(lines[to + 1])[0]) === columnOf(beforeSemi) && !/\S/.test(lines[to + 1].slice(0, cont.length - marker.length))) : lines[to + 1].startsWith(prefix) && textOf(lines[to + 1]).trim() !== '')) to++;
  const first = trailing ? lines[from].slice(prefix.length) : textOf(lines[from]);
  const body = [first, ...lines.slice(from + 1, to + 1).map((l) => l.slice(cont.length))].join('\n');
  let off = 0;
  for (let i = from; i < row; i++) off += (i === from ? first.length : lines[i].length - cont.length) + 1;
  const rowStart = starts[row] + (row === from ? prefix.length : cont.length);
  off += Math.max(0, pos - rowStart);
  if (pos < rowStart) { const r0 = fillParagraph(`${body}\n`, 0, { column: column - columnOf(prefix), plain: true, justify }); return { text: head2(lines, from, to, r0.text, prefix, cont, trailing, lines[from]), pos }; }
  const r = fillParagraph(`${body}\n`, off, { column: column - columnOf(prefix), plain: true, justify });
  const out = r.text.replace(/\n$/, '').split('\n');
  const firstLine = (row === from || trailing ? lines[from].slice(0, prefix.length) : prefix) ;
  const rows = out.map((l, k) => (k === 0 ? firstLine : cont) + l);
  const head = lines.slice(0, from).join('\n') + (from > 0 ? '\n' : '');
  const tail = (to + 1 < lines.length ? '\n' : '') + lines.slice(to + 1).join('\n');
  let rest = r.pos; let at = head.length;
  for (let k = 0; k < out.length; k++) { const pre = k === 0 ? firstLine.length : cont.length; if (rest <= out[k].length) { at += pre + rest; rest = -1; break; } rest -= out[k].length + 1; at += pre + out[k].length + 1; }
  if (rest !== -1) at = head.length + rows.join('\n').length;
  return { text: head + rows.join('\n') + tail, pos: at };
}

function head2(lines, from, to, filled, prefix, cont, trailing, firstLineText) {
  const out = filled.replace(/\n$/, '').split('\n');
  const rows = out.map((l, k) => (k === 0 ? firstLineText.slice(0, prefix.length) : cont) + l);
  return lines.slice(0, from).concat(rows, lines.slice(to + 1)).join('\n');
}

/** A string: the paragraph (lines between blank lines) around point, from the character after the quote, wrapped at `column` with the lines after the first flush left. */
function fillString(text, pos, [open, close], column, justify) {
  const end = close < text.length ? close + 1 : close; // the closing quote belongs to the last word
  const inner = text.slice(open + 1, end);
  const lines = inner.split('\n');
  const startsAt = [];
  for (let i = 0, a = 0; i < lines.length; i++) { startsAt.push(a); a += lines[i].length + 1; }
  const rel = pos - (open + 1);
  let row = 0;
  while (row + 1 < lines.length && startsAt[row + 1] <= rel) row++;
  if (/^[ \t]*$/.test(lines[row])) return null;
  let from = row; let to = row;
  // A line that starts with blanks starts a paragraph of its own (conformance 0.1.140).
  while (from > 0 && !/^[ \t]*$/.test(lines[from - 1]) && !/^[ \t]/.test(lines[from])) from--;
  while (to + 1 < lines.length && !/^[ \t]*$/.test(lines[to + 1]) && !/^[ \t]/.test(lines[to + 1])) to++;
  const body = lines.slice(from, to + 1).join('\n');
  const off = rel - startsAt[from];
  const r = fillParagraph(`${body}\n`, off, { column, plain: true, justify });
  const filled = r.text.replace(/\n$/, '');
  const before = inner.slice(0, startsAt[from]);
  const after = inner.slice(startsAt[to] + lines[to].length);
  return { text: text.slice(0, open + 1) + before + filled + after + text.slice(end), pos: open + 1 + before.length + r.pos };
}

/** C-u M-; (comment-dwim with the raw prefix): removes the comment of the line, and the blanks before it; on a blank line it starts a ";;;; " comment (run 0.1.186). */
export function commentRaw(text, pos) {
  const ls = lineStart(text, pos);
  if (/^[ \t]*$/.test(text.slice(ls, lineEnd(text, pos)))) return { text: `${text.slice(0, ls)};;;; ${text.slice(lineEnd(text, pos))}`, pos: ls + 5 };
  return commentKill(text, pos);
}

/** The comment of the line removed, and the blanks before it (comment-kill). */
export function commentKill(text, pos) {
  const { comments } = syntax(text);
  const row = lineNo(text, pos);
  const semi = comments.get(row);
  if (semi === undefined) return { text, pos };
  const ls = lineStart(text, pos);
  let a = semi;
  while (a > ls && (text[a - 1] === ' ' || text[a - 1] === '\t')) a--;
  const e = lineEnd(text, semi);
  return { text: text.slice(0, a) + text.slice(e), pos: Math.min(pos, a) };
}

/**
 * M-; in an Org buffer (conformance 0.1.139 to 0.1.141): a line that is not a comment gets a comment line "# " above it, indented like the line
 * before it (a list item's text for an item line); a blank line becomes "# "; on a comment point goes to its text, and a comment that has
 * indentation moves out to column 32 by tabs; in an Emacs Lisp source block the line gets a ";" comment in column 40. A heading is the caller's.
 */
export function orgComment(text, pos) {
  const ls = lineStart(text, pos);
  const own = editLispBlock(text, [pos], commentDwim);
  if (own) return own;
  const line = text.slice(ls, lineEnd(text, pos));
  const mark = /^([ \t]*)#(?: |$)/.exec(line);
  if (mark) {
    if (mark[1]) return { text: `${text.slice(0, ls)}\t\t\t\t${line}${text.slice(ls + line.length)}`, pos: ls + 4 + mark[0].length };
    return { text, pos: ls + mark[0].length }; // an existing comment: point goes to its text
  }
  const indentHere = () => spaces(newLineIndent(text, text.slice(0, ls).split('\n').length - 1)); // where TAB would put a new line here
  if (line.trim() === '') { const at = indentHere(); return { text: `${text.slice(0, ls)}${at}# ${text.slice(ls + line.length)}`, pos: ls + at.length + 2 }; }
  const ind = indentHere();
  return { text: `${text.slice(0, ls)}${ind}# \n${text.slice(ls)}`, pos: ls + ind.length + 2 };
}

/** The Emacs Lisp source block that holds every one of these places in its code: its lines as [first, after the last] and the indentation of its #+BEGIN_SRC; null when there is none. */
function lispBlockAt(rows, at) {
  const lo = Math.min(...at); const hi = Math.max(...at);
  let b = lo; while (b >= 0 && !/^[ \t]*#\+(?:BEGIN|END)_SRC\b/i.test(rows[b])) b--;
  const m = /^([ \t]*)#\+BEGIN_SRC[ \t]+(\S+)/i.exec(rows[b] ?? '');
  if (!m || b === lo || !/^(?:emacs-lisp|elisp)$/i.test(m[2])) return null;
  let e = b + 1; while (e < rows.length && !/^[ \t]*#\+END_SRC\b/i.test(rows[e])) e++;
  return e < rows.length && hi < e ? { from: b + 1, to: e, margin: m[1] } : null;
}
/**
 * Runs an Emacs Lisp editing command on the code of the source block that holds the places, as Emacs does in an edit buffer: the code without its
 * common indentation, put back two columns in from the block (org-edit-src-content-indentation; conformance 0.1.254 cm-*). Null outside such a block.
 * @param {string} text  @param {number[]} places  point, and the mark when there is a region
 * @param {(code: string, ...places: number[]) => { text: string, pos: number, mark?: number, error?: string }} fn
 */
export function editLispBlock(text, places, fn) {
  const rows = text.split('\n');
  const spot = (t, p) => { const before = t.slice(0, p).split('\n'); return [before.length - 1, before.at(-1).length]; };
  const at = places.map((p) => spot(text, p));
  const block = lispBlockAt(rows, at.map(([r]) => r));
  if (!block) return null;
  const body = rows.slice(block.from, block.to);
  const common = Math.min(...body.filter((x) => x.trim()).map((x) => /^[ \t]*/.exec(x)[0].length), Infinity);
  const cut = common === Infinity ? 0 : common;
  const code = body.map((x) => (x.trim() ? x.slice(cut) : x));
  const offset = (ls, r, c) => ls.slice(0, r).reduce((n, x) => n + x.length + 1, 0) + c;
  const r = fn(code.join('\n'), ...at.map(([row, col]) => offset(code, row - block.from, Math.min(code[row - block.from].length, Math.max(0, col - (body[row - block.from].trim() ? cut : 0))))));
  if (r.error) return r;
  if (places.length === 1 && r.text === code.join('\n')) return { text, pos: places[0] };
  const lines = r.text.split('\n');
  const out = lines.map((x) => (x.trim() ? `${block.margin}  ${x}` : x));
  const whole = [...rows.slice(0, block.from), ...out, ...rows.slice(block.to)];
  const back = (p) => { const [row, col] = spot(r.text, p); return offset(whole, block.from + row, col === 0 || !lines[row].trim() ? col : col + block.margin.length + 2); };
  return { text: whole.join('\n'), pos: back(r.pos), ...(r.mark === undefined ? {} : { mark: back(r.mark) }) };
}

/** C-u M-; in an Org buffer: the comment of the line is removed, and the line is left empty. */
export function orgCommentKill(text, pos, n = null) {
  const ls = lineStart(text, pos);
  const le = lineEnd(text, pos);
  if (text.slice(ls, le).trim() === '') return editLispBlock(text, [pos], commentRaw) ?? { text: `${text.slice(0, ls)}# ${text.slice(le)}`, pos: ls + 2 }; // on an empty line C-u starts a comment too (conformance 0.1.254 cm-*)
  if (n !== null) { // a number: the comments of that many lines, and point goes to the line after them
    if (n < 1) return { text, pos };
    const rows = text.split('\n');
    const from = text.slice(0, ls).split('\n').length - 1;
    const to = Math.min(rows.length, from + n);
    for (let i = from; i < to; i++) if (/^[ \t]*#(?: |$)/.test(rows[i])) rows[i] = '';
    const t = rows.join('\n');
    return { text: t, pos: to >= rows.length ? t.length : rows.slice(0, to).join('\n').length + 1 };
  }
  if (!/^[ \t]*#(?: |$)/.test(text.slice(ls, le))) return { text, pos };
  return { text: text.slice(0, ls) + text.slice(le), pos: ls };
}

/** C-u N M-; in Emacs Lisp without a region: the comments of N lines are killed and point goes to the start of the line after them. */
export function commentKillLines(text, pos, n) {
  let t = text; let p = pos;
  for (let k = 0; k < n; k++) {
    const r = commentKill(t, p);
    t = r.text;
    const le = lineEnd(t, r.pos);
    p = le >= t.length ? t.length : le + 1;
  }
  return { text: t, pos: n > 0 ? p : pos };
}
