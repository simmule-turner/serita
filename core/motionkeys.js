// Motion by sentence and by element: M-a, M-e (org-backward-sentence, org-forward-sentence) and M-{, M-} (org-backward-element, org-forward-element).
// Pure functions over the text and the offset of point; each returns { text, pos } or { error, pos }.
import { isOn } from './editsettings.js';
import { emacsRegexp } from './regexp.js';
import { align, nextField, previousField } from './table.js';
import { backward as treeBackward, forward as treeForward, treeElement } from './orgtree.js';

/** paragraph-start and paragraph-separate in Org mode: blank lines and every line that begins another element. */
const PARAGRAPH_LINE = '\\(?:\\*+ \\|\\[fn:[-_[:word:]]+\\]\\|%%(\\|[ \t]*\\(?:$\\||\\|\\+\\(?:-+\\+\\)+[ \t]*$\\|#\\(?: \\|$\\|\\+\\(?:BEGIN_\\S-+\\|\\S-+\\(?:\\[.*\\]\\)?:[ \t]*\\)\\)\\|:\\(?: \\|$\\|[-_[:word:]]+:[ \t]*$\\)\\|-\\{5,\\}[ \t]*$\\|\\\\begin{\\([A-Za-z0-9*]+\\)}\\|\\(?:^[\t ]*CLOCK:\\(?:[\t ]+\\(?:\\[\\([[:digit:]]\\{4\\}-[[:digit:]]\\{2\\}-[[:digit:]]\\{2\\}\\(?: .*?\\)?\\)\\]\\)\\(?:--\\(?:\\[\\([[:digit:]]\\{4\\}-[[:digit:]]\\{2\\}-[[:digit:]]\\{2\\}\\(?: .*?\\)?\\)\\]\\)[\t ]+=>[\t ]+[[:digit:]]+:[[:digit:]][[:digit:]]\\)?\\|[\t ]+=>[\t ]+[[:digit:]]+:[[:digit:]][[:digit:]]\\)[\t ]*$\\)\\|\\(?:[-+*]\\|\\(?:[0-9]+\\)[.)]\\)\\(?:[ \t]\\|$\\)\\)\\)';
const sepRe = (() => { const r = emacsRegexp(PARAGRAPH_LINE, true); return new RegExp(r.source, r.flags.replace('g', '') + 'y'); })();

const lineStart = (t, p) => (p <= 0 ? 0 : t.lastIndexOf('\n', p - 1) + 1);
const lineEnd = (t, p) => { const e = t.indexOf('\n', p); return e < 0 ? t.length : e; };
let narrowed = true; // M-a stays in the element it starts in; M-e with a negative number does not
let plainMode = false; // outside Org only blank lines separate paragraphs
const isSeparator = (t, ls) => { if (plainMode) return /^[ \t]*(?:\n|$)/.test(t.slice(ls, lineEnd(t, ls) + 1)); sepRe.lastIndex = ls; return sepRe.test(t); };
const HEADING = /^\*+ /;
const TBLFM = /^[ \t]*#\+TBLFM:/i;
const ITEM = /^[ \t]*(?:[-+*]|\d+[.)])[ \t]+(?:\[@\d+\][ \t]+)?(?:\[[ X-]\][ \t]+)?/;

/** forward-paragraph: past the separator lines, then past the lines of one paragraph, to the start of the line that follows. */
function forwardParagraph(t, p) {
  let at = lineStart(t, p);
  while (at < t.length && isSeparator(t, at)) at = lineEnd(t, at) + 1;
  while (at < t.length && !isSeparator(t, at)) at = lineEnd(t, at) + 1;
  return Math.min(at, t.length);
}
/** forward-paragraph -1: the separator line before the paragraph point is in (or before the one above when point is on a separator). */
function backwardParagraph(t, p) {
  let at = lineStart(t, p);
  if (at > 0 && !isSeparator(t, at)) { /* inside a paragraph: back to its separator */ } else { at = lineStart(t, Math.max(at - 1, 0)); while (at > 0 && isSeparator(t, at)) at = lineStart(t, at - 1); if (at === 0 && isSeparator(t, 0)) return 0; }
  while (at > 0 && !isSeparator(t, at)) at = lineStart(t, at - 1);
  return at;
}
function endOfParagraphText(t, p) {
  if (!plainMode) for (let k = lineStart(t, p); k < t.length && isSeparator(t, k); k = lineEnd(t, k) + 1) if (HEADING.test(t.slice(k, lineEnd(t, k))) && lineEnd(t, k) > p) return lineEnd(t, k); // a heading on the way ends there
  let at = forwardParagraph(t, p);
  if (t[at - 1] === '\n') at--;
  if (at <= p) { at = p + 1; if (at < t.length) return endOfParagraphText(t, at); }
  return Math.min(at, t.length);
}
function startOfParagraphText(t, p) {
  const npoint = backwardParagraph(t, p);
  let at = npoint;
  if (at < p && isSeparator(t, at) && !/^[ \t]*$/.test(t.slice(at, lineEnd(t, at)))) {
    const next = Math.min(lineEnd(t, at) + 1, t.length);
    if (plainMode || at > 0 || (next < p && !isSeparator(t, next))) at = next;
  } // a heading, item or keyword line is not part of the text that follows it
  while (at < t.length && /[ \t\n]/.test(t[at])) at++;
  if (at >= p) { if (npoint > 0) return startOfParagraphText(t, npoint); return at; }
  return at;
}

const SENTENCE_END = /(?:[.?!…‽][\]"'”’)}»›]*(?:$| $|\t|  )|[?!‼-⁉][\]"'”’)}»›]*(?:$|[\t ]))[ \t\n]*/my;
/** With sentence-end-double-space nil one blank after the period is enough. */
const SENTENCE_END_SINGLE = /[.?!…‽‼-⁉][\]"'”’)}»›]*(?:$|[ \t])[ \t\n]*/my;
function sentenceEndAt(t, i) { const re = isOn('sentence-end-double-space', true) ? SENTENCE_END : SENTENCE_END_SINGLE; re.lastIndex = i; const m = re.exec(t); return m ? i + m[0].length : -1; }

/** M-e: to the end of the sentence (just after its period), or the end of the paragraph's text when there is none. */
function forwardOne(t, p) {
  const ls = lineStart(t, p);
  const eol = lineEnd(t, p);
  if (!plainMode && HEADING.test(t.slice(ls, eol)) && p < eol) { // a heading is a paragraph of its own (conformance 0.1.139)
    for (let i = p; i < eol; i++) { const e = sentenceEndAt(t, i); if (e >= 0 && e <= eol && e > p) { let k = e; while (k > p && /[ \t\n]/.test(t[k - 1])) k--; return k; } }
    return eol;
  }
  const parEnd = endOfParagraphText(t, p);
  for (let i = p; i <= parEnd; i++) {
    const e = sentenceEndAt(t, i);
    if (e >= 0 && e <= parEnd + (t[parEnd] === '\n' ? 1 : 0) && e > p) { let k = e; while (k > p && /[ \t\n]/.test(t[k - 1])) k--; return k; }
  }
  return parEnd;
}
/** M-a inside an element: its own text bounds the motion. Null when point is not in one, or at its start. */
function ownStart(t, p, ls, row) {
  const text = (q) => { let k = q; while (k < p && /[ \t\n]/.test(t[k])) k++; return k < p ? k : q; };
  const x = treeElement(t, p);
  if (x.type === 'paragraph' && p > x.begin) {
    const from = text(x.begin);
    for (let i = p - 1; i >= x.begin; i--) { const e = sentenceEndAt(t, i); if (e >= 0 && e < p && e > x.begin) return e; }
    return from;
  }
  if (x.type === 'table' && p > x.begin && ((p > ls && TBLFM.test(row)) || row.trim() === '')) return x.begin;
  if (/^(?:property-)?drawer$/.test(x.type) && /^[ \t]*:END:/i.test(row)) return text(lineEnd(t, x.begin) + 1);
  if (x.type === 'block' && x.children.length && /^[ \t]*#\+end_/i.test(row)) return text(x.children[0].begin);
  return null;
}
/** M-a: to the start of the sentence. */
function backwardOne(t, p) {
  const ls = lineStart(t, p);
  const row = t.slice(ls, lineEnd(t, p));
  if (!plainMode && narrowed) {
    const own = ownStart(t, p, ls, row);
    if (own !== null) return own;
  }
  if (!plainMode && narrowed && HEADING.test(row) && p > ls && !/\n[ \t]*\n[ \t]*\n$/.test(t.slice(0, ls))) { // a heading right below something is no start of its own
    for (let i = p - 1; i >= ls; i--) { const e = sentenceEndAt(t, i); if (e >= 0 && e < p && e > ls) return e; }
    return ls === 0 ? 0 : backwardOne(t, ls);
  }
  const lead = plainMode ? null : HEADING.test(row) ? { from: ls } : ITEM.exec(row) ? { from: ls + ITEM.exec(row)[0].length } : null;
  if (lead && p > lead.from) { // a heading starts at its stars and an item after its bullet; sentences end inside the line as usual
    for (let i = p - 1; i >= lead.from; i--) { const e = sentenceEndAt(t, i); if (e >= 0 && e < p && e > lead.from) return e; }
    return lead.from;
  }
  const parTextBeg = startOfParagraphText(t, p);
  const parBeg = lineStart(t, parTextBeg);
  const search = (from) => { for (let i = from; i >= parBeg; i--) { const e = sentenceEndAt(t, i); if (e >= 0) return { start: i, end: e }; } return null; };
  let m = search(p);
  if (m && !(m.end < p)) m = search(m.start - 1);
  return m ? m.end : parTextBeg;
}

const ROW = /^[ \t]*\|/;
const isRule = (s) => /^[ \t]*\|-/.test(s);
/**
 * M-a and M-e in a table (conformance 0.1.258, 0.1.259): point goes to the start or the end of its field; when it is there already the table is aligned and point goes to the
 * start of the field before or the end of the next one. Null when point is not in a row.
 */
function inTable(t, p, down) {
  if (plainMode) return null;
  const at = lineStart(t, p), eol = lineEnd(t, p), x = p - at;
  const row = t.slice(at, eol);
  if (!ROW.test(row)) return null;
  if (isRule(row)) return { pos: p, text: t, error: 'Not in a table field' };
  const line = t.slice(0, at).split('\n').length - 1;
  const bars = [...row.matchAll(/\|/g)].map((m) => m.index);
  const field = (s, b) => { const e = s.indexOf('|', b + 1); return s.slice(b + 1, e < 0 ? s.length : e); };
  const endOf = (s, b) => { const f = field(s, b); return f.trim() === '' ? b + Math.min(2, f.length + 1) : b + 1 + f.trimEnd().length; };
  if (down ? p >= eol : x <= bars[0]) return null;
  if (x <= bars[0]) { const a = align(t, line, bars[0] + 1); const s = lineStart(a.text, offsetAt(a.text, line, 0)); const b = a.text.indexOf('|', s); return { text: a.text, pos: s + endOf(a.text.slice(s, lineEnd(a.text, s)), b - s) }; }
  const k = Math.max(bars.findLastIndex((b) => b < x), 0);
  if (down ? x < endOf(row, bars[k]) : x > bars[k] + 2 && x <= bars[k] + 1 + field(row, bars[k]).length) return { text: t, pos: at + (down ? endOf(row, bars[k]) : bars[k] + 2) };
  const r = (down ? nextField : previousField)(t, line, x);
  if (r.error) return { text: t, pos: p, error: 'Cannot move to previous table field' };
  const s = r.text.split('\n')[r.line];
  return { text: r.text, pos: offsetAt(r.text, r.line, down ? endOf(s, s.lastIndexOf('|', r.col - 1)) : r.col) };
}
const offsetAt = (t, line, col) => t.split('\n').slice(0, line).reduce((n, x) => n + x.length + 1, 0) + col;

/** With a number M-e stops at the end of the heading next to the text, below its last line or above its first (conformance 0.1.254 mc-103, 0.1.256 mc-82); null when there is none. */
function besideHeading(t, p, down) {
  if (down) {
    const next = lineEnd(t, p) + 1;
    return p === next - 1 && p > lineStart(t, p) && !HEADING.test(t.slice(lineStart(t, p), p)) && HEADING.test(t.slice(next, next + 80)) ? lineEnd(t, next) : null;
  }
  return p > 0 && t[p - 1] === '\n' && !HEADING.test(t.slice(p, p + 80)) && HEADING.test(t.slice(lineStart(t, p - 1), p)) ? p - 1 : null;
}
export function forwardSentence(text, p, n = 1, { plain = false, back = false } = {}) {
  let at = p; const t = text;
  plainMode = plain;
  narrowed = back;
  try {
    const cell = inTable(t, at, !back); // a number makes no difference in a table: M-a goes to the start of the field and M-e to its end
    if (cell) return cell.error ? cell : { text: cell.text, pos: cell.pos };
    for (let k = 0; k < Math.abs(n); k++) {
      at = (k > 0 && !plain ? besideHeading(t, at, n > 0) : null) ?? (n > 0 ? forwardOne(t, at) : backwardOne(t, at));
    }
  } finally { plainMode = false; narrowed = true; }
  return { text: t, pos: at };
}
/** M-a. With a number in Org it stays in the paragraph it starts in, either way (conformance 0.1.254 mc-102, mc-109). */
export function backwardSentence(text, p, n = 1, o = {}) {
  const from = lineStart(text, p);
  if (o.plain || n === 1 || isSeparator(text, from)) return forwardSentence(text, p, -n, { ...o, back: true });
  let lo = from; while (lo > 0 && !isSeparator(text, lineStart(text, lo - 1))) lo = lineStart(text, lo - 1);
  let hi = from; while (hi < text.length && !isSeparator(text, hi)) hi = Math.min(lineEnd(text, hi) + 1, text.length);
  let at = p;
  for (let k = 0; k < Math.abs(n); k++) at = Math.min(hi, Math.max(lo, forwardSentence(text, at, n > 0 ? -1 : 1, { back: true }).pos));
  return { text, pos: at };
}

/** The end of the property drawer when `p` is on one of its property lines, else null. */
export function propertyDrawerEnd(text, p) {
  const ls = text.lastIndexOf('\n', p - 1) + 1;
  const before = text.slice(0, ls).split('\n');
  for (let i = before.length - 2; i >= 0; i--) {
    if (/^[ \t]*:END:[ \t]*$/i.test(before[i])) return null;
    if (/^[ \t]*:PROPERTIES:[ \t]*$/i.test(before[i])) {
      const re = /^[ \t]*:END:[ \t]*$/gim;
      re.lastIndex = ls;
      const m = re.exec(text);
      if (!m) return null;
      const nl = text.indexOf('\n', m.index);
      return nl < 0 ? text.length : nl + 1;
    }
  }
  return null;
}
/** M-}: to the start of the next element of the same parent, or to the end of the parent when there is none (conformance 0.1.141, 0.1.145). */
export function forwardElement(text, p) {
  const r = treeForward(text, p);
  return r.error ? r : { text, pos: r.pos };
}
/** M-{: to the start of the element, or of the one before it when point is already there (conformance 0.1.141, 0.1.145). */
export function backwardElement(text, p) {
  const r = treeBackward(text, p);
  return r.error ? r : { text, pos: r.pos };
}
