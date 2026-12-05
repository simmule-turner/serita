// Editing keys of emacs-lisp-mode on top of the Lisp indentation (core/lisp-indent.js): TAB, RET, DEL, C-M-q, M-; and C-M-t, with tab
// characters in the indentation as Emacs's indent-tabs-mode gives them. Written from behavior Emacs 30.1 showed in conformance probes
// (0.1.138); no Emacs source was read.

import { indentOf } from './lisp-indent.js';
import { TAB_WIDTH, columnOf, indentTo } from './plaintext.js';
import { backwardSexp, forwardSexp } from './sexpkeys.js';
import { fillParagraph } from './fill.js';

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
  const gap = code === '' ? leading(line) : indentTo(base, Math.max(COMMENT_COLUMN, base + 1));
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

/**
 * M-q on a comment: the run of comment lines around point with the same prefix (indentation, semicolons, space) is joined and wrapped at the fill column.
 * Returns null when point is not on a comment line, so the caller leaves the text alone (M-q elsewhere in Emacs Lisp only reindents).
 */
export function fillComment(text, pos, { column = 70 } = {}) {
  const lines = text.split('\n');
  const starts = [];
  for (let i = 0, a = 0; i < lines.length; i++) { starts.push(a); a += lines[i].length + 1; }
  let row = 0;
  while (row + 1 < lines.length && starts[row + 1] <= pos) row++;
  const prefixOf = (l) => /^[ \t]*;+[ \t]?/.exec(l)?.[0] ?? null;
  const prefix = prefixOf(lines[row]);
  if (prefix === null || lines[row].slice(prefix.length).trim() === '') return null;
  const same = (l) => prefixOf(l) === prefix && l.slice(prefix.length).trim() !== '';
  let from = row; let to = row;
  while (from > 0 && same(lines[from - 1])) from--;
  while (to + 1 < lines.length && same(lines[to + 1])) to++;
  const body = lines.slice(from, to + 1).map((l) => l.slice(prefix.length)).join('\n');
  let off = 0;
  for (let i = from; i < row; i++) off += lines[i].length + 1 - prefix.length;
  off += Math.max(0, pos - starts[row] - prefix.length);
  const r = fillParagraph(`${body}\n`, off, { column: column - columnOf(prefix), plain: true });
  const out = r.text.replace(/\n$/, '').split('\n').map((l) => prefix + l);
  const head = lines.slice(0, from).join('\n') + (from > 0 ? '\n' : '');
  const tail = (to + 1 < lines.length ? '\n' : '') + lines.slice(to + 1).join('\n');
  // point: the same place among the words, counted past the prefixes
  let rest = r.pos;
  let at = head.length;
  for (const l of r.text.replace(/\n$/, '').split('\n')) { if (rest <= l.length) { at += prefix.length + rest; rest = -1; break; } rest -= l.length + 1; at += prefix.length + l.length + 1; }
  if (rest !== -1) at = head.length + out.join('\n').length;
  return { text: head + out.join('\n') + tail, pos: at };
}
