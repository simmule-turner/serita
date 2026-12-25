// The whitespace and line keys of Emacs: M-m, M-^, M-\, M-SPC, C-x C-o, C-x C-t and C-j.
// Pure functions over the text and the offset of point; each returns { text, pos } or { error, pos }. `n` is the numeric prefix argument (null when none).
import { transposeSubr, deleteChar } from './wordedit.js';
import { withTags, DEFAULT_TAGS_COLUMN } from './outline-edit.js';

const lineStart = (text, p) => text.lastIndexOf('\n', p - 1) + 1;
const lineEnd = (text, p) => { const e = text.indexOf('\n', p); return e < 0 ? text.length : e; };
const blankLine = (text, p) => /^[ \t]*$/.test(text.slice(lineStart(text, p), lineEnd(text, p)));
const cut = (text, a, b) => text.slice(0, a) + text.slice(b);
const OPEN = '([{';
const CLOSE = ')]}';

/** M-m: the first character of the line that is not a space or tab (the end of the line when it has none). The count is ignored. */
export function backToIndentation(text, p) {
  const s = lineStart(text, p);
  let q = s;
  while (q < text.length && (text[q] === ' ' || text[q] === '\t')) q++;
  return { text, pos: q };
}

/** The spaces and tabs around `p`: [from, to]. */
function blanksAround(text, p) {
  let a = p; let b = p;
  while (a > 0 && (text[a - 1] === ' ' || text[a - 1] === '\t')) a--;
  while (b < text.length && (text[b] === ' ' || text[b] === '\t')) b++;
  return [a, b];
}

/** fixup-whitespace: one space at `p` between two words, none at a line edge or next to an open or close bracket. */
function fixupWhitespace(text, p) {
  const [a, b] = blanksAround(text, p);
  let t = cut(text, a, b);
  const after = t[a];
  const before = t[a - 1];
  const tight = after === undefined || after === '\n' || CLOSE.includes(after) || before === undefined || before === '\n' || OPEN.includes(before);
  if (!tight) t = t.slice(0, a) + ' ' + t.slice(a);
  return { text: t, pos: a };
}

/** M-^ (delete-indentation): joins the line with the one before it; with a count, the line with the one after it. */
export function deleteIndentation(text, p, n = null) {
  let s = lineStart(text, p);
  if (n !== null) { const e = text.indexOf('\n', p); s = e < 0 ? text.length : e + 1; }
  if (s === 0 || text[s - 1] !== '\n') return { text, pos: s };
  return fixupWhitespace(cut(text, s - 1, s), s - 1);
}

/** M-\ (delete-horizontal-space): the spaces and tabs around point; with a count, only those before it. */
export function deleteHorizontalSpace(text, p, n = null) {
  const [a, b] = blanksAround(text, p);
  const to = n === null ? b : p;
  return { text: cut(text, a, to), pos: a };
}

/** M-SPC (just-one-space): the spaces around point become |n| spaces (one without a count); a negative count also takes in line breaks. */
export function justOneSpace(text, p, n = null) {
  const k = n ?? 1;
  const set = k < 0 ? /[ \t\n]/ : /[ \t]/;
  let a = p; let b = p;
  while (a > 0 && set.test(text[a - 1])) a--;
  while (b < text.length && set.test(text[b])) b++;
  const sp = ' '.repeat(Math.abs(k));
  return { text: text.slice(0, a) + sp + text.slice(b), pos: a + sp.length };
}

/** C-x C-o (delete-blank-lines). */
export function deleteBlankLines(text, p) {
  let t = text;
  let at = p; // point follows the text around it as a marker does
  const del = (a, b) => { if (b <= a) return; t = cut(t, a, b); if (at >= b) at -= b - a; else if (at > a) at = a; };
  const s = lineStart(t, p);
  const thisBlank = blankLine(t, s);
  const nextBlank = /^[ \t]*\n[ \t]*$/.test(t.slice(s, lineEnd(t, lineEnd(t, s) + 1)));
  const single = thisBlank && !nextBlank && (s === 0 || !blankLine(t, s - 1));
  if (thisBlank) {
    let from = single ? lineEnd(t, s) + 1 : s;
    if (from > t.length) from = t.length;
    const head = t.slice(0, s).search(/[^ \t\n][ \t\n]*$/);
    const to = head < 0 ? 0 : lineEnd(t, head) + 1;
    del(head < 0 ? 0 : Math.min(to, s), single ? from : s);
    if (!(head < 0)) { /* region [to, s) was removed above */ }
  }
  if (!(thisBlank && single)) {
    const here = lineStart(t, at);
    const e = lineEnd(t, here) + 1;
    if (e <= t.length) {
      const m = /[^ \t\n]/.exec(t.slice(e));
      del(e, m ? lineStart(t, e + m.index) : t.length);
    }
  }
  if (/^[ \t]*\n$/.test(t.slice(lineStart(t, at))) && at === lineStart(t, at)) del(at, t.length);
  return { text: t, pos: at };
}

/** forward-line as transpose-lines uses it. */
function lineMover(getText) {
  return (q, k) => {
    const text = getText();
    if (k > 0) {
      let at = q;
      for (let i = 0; i < k; i++) {
        const e = text.indexOf('\n', at);
        if (e < 0) return text.length;
        at = e + 1;
      }
      return at;
    }
    let at = lineStart(text, q);
    for (let i = 0; i < -k && at > 0; i++) at = lineStart(text, at - 1);
    return at;
  };
}

/** C-x C-t (transpose-lines): the line before point and the current line change places. */
export function transposeLines(text, p, count = 1) {
  const n = count ?? 1;
  let t = text;
  const lastLine = lineEnd(t, p) === t.length;
  if (n > 0 && lastLine && !t.endsWith('\n')) t += '\n';
  return transposeSubr(t, p, n, lineMover(() => t));
}

const HEAD = /^(\*+[ \t]+(?:(?:TODO|DONE|NEXT|WAIT|CANCELED)[ \t]+)?(?:\[#[A-Z]\][ \t]+)?)(.*?)(?:[ \t]+(:[\p{L}\p{N}_@#%:]+:))?[ \t]*$/u;

/** The parts of the headline at `line`: where its title starts and ends and its tags, or null when it is not a headline. */
function headlineParts(text, p) {
  const s = lineStart(text, p);
  const line = text.slice(s, lineEnd(text, p));
  const m = HEAD.exec(line);
  if (!m) return null;
  return { start: s, line, prefix: m[1], title: m[2], tags: m[3] ? m[3].split(':').filter(Boolean) : [], titleFrom: s + m[1].length, titleTo: s + m[1].length + m[2].length, tagsFrom: m[3] ? s + line.lastIndexOf(m[3]) : null };
}

/** After an edit in a headline's title or TODO word the tags are lined up again, as org-fix-tags-on-the-fly does; an edit inside the tags leaves them alone. */
export function alignTagsAfterEdit(text, pos, column = DEFAULT_TAGS_COLUMN) {
  const h = headlineParts(text, pos);
  if (!h || !h.tags.length || pos >= h.tagsFrom) return text;
  const base = h.line.slice(0, h.tagsFrom - h.start).replace(/[ \t]+$/, '');
  return text.slice(0, h.start) + withTags(base, h.tags, column, h.line) + text.slice(h.start + h.line.length);
}

/** C-d: deletes the character after point; in a headline the tags are lined up again. */
export function deleteForward(text, p, n = null, column = DEFAULT_TAGS_COLUMN) {
  const r = deleteChar(text, p, n ?? 1);
  return r.error ? r : { text: alignTagsAfterEdit(r.text, r.pos, column), pos: r.pos };
}

/** DEL with a count: the same delete backward, and on a headline the tags stay aligned afterward (org-delete-backward-char). */
export function deleteBackward(text, p, n = null, column = DEFAULT_TAGS_COLUMN) {
  const r = deleteChar(text, p, -(n ?? 1));
  return r.error ? r : { text: alignTagsAfterEdit(r.text, r.pos, column), pos: r.pos };
}

/** C-j: a line break at point. In the title of a headline the rest of the title moves to the new line and the tags stay on the headline; elsewhere in a headline the break goes after the headline. The count is ignored. */
export function newlineAtPoint(text, p, column = DEFAULT_TAGS_COLUMN) {
  const h = headlineParts(text, p);
  if (h && p >= h.titleFrom && p < h.titleTo) {
    const head = text.slice(h.start, p).replace(/[ \t]+$/, '');
    const tail = text.slice(p, h.titleTo);
    const first = h.tags.length ? withTags(head, h.tags, column, h.line) : head;
    return { text: `${text.slice(0, h.start)}${first}\n${tail}${text.slice(h.start + h.line.length)}`, pos: h.start + first.length + 1 };
  }
  if (h) { const e = lineEnd(text, p); return { text: `${text.slice(0, e)}\n${text.slice(e)}`, pos: e + 1 }; }
  return { text: text.slice(0, p) + '\n' + text.slice(p), pos: p + 1 };
}

/** M-z (zap-to-char): cuts from point through the `n`-th next occurrence of `ch` (back to it when n is negative). */
export function zapToChar(text, p, ch, n = 1) {
  let at = p;
  for (let k = 0; k < Math.abs(n); k++) {
    const i = n > 0 ? text.indexOf(ch, at) : text.lastIndexOf(ch, at - 1);
    if (i < 0) return { error: `Search failed: ${JSON.stringify(ch)}`, pos: p };
    at = n > 0 ? i + ch.length : i;
  }
  const a = Math.min(p, at); const b = Math.max(p, at);
  return { text: text.slice(0, a) + text.slice(b), pos: a, killed: text.slice(a, b), before: n < 0 };
}
