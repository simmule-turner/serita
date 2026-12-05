// Motion by sentence and by element: M-a, M-e (org-backward-sentence, org-forward-sentence) and M-{, M-} (org-backward-element, org-forward-element).
// Pure functions over the text and the offset of point; each returns { text, pos } or { error, pos }.
import { emacsRegexp } from './regexp.js';
import { elementAt } from './elements.js';

/** paragraph-start and paragraph-separate in Org mode: blank lines and every line that begins another element. */
const PARAGRAPH_LINE = '\\(?:\\*+ \\|\\[fn:[-_[:word:]]+\\]\\|%%(\\|[ \t]*\\(?:$\\||\\|\\+\\(?:-+\\+\\)+[ \t]*$\\|#\\(?: \\|$\\|\\+\\(?:BEGIN_\\S-+\\|\\S-+\\(?:\\[.*\\]\\)?:[ \t]*\\)\\)\\|:\\(?: \\|$\\|[-_[:word:]]+:[ \t]*$\\)\\|-\\{5,\\}[ \t]*$\\|\\\\begin{\\([A-Za-z0-9*]+\\)}\\|\\(?:^[\t ]*CLOCK:\\(?:[\t ]+\\(?:\\[\\([[:digit:]]\\{4\\}-[[:digit:]]\\{2\\}-[[:digit:]]\\{2\\}\\(?: .*?\\)?\\)\\]\\)\\(?:--\\(?:\\[\\([[:digit:]]\\{4\\}-[[:digit:]]\\{2\\}-[[:digit:]]\\{2\\}\\(?: .*?\\)?\\)\\]\\)[\t ]+=>[\t ]+[[:digit:]]+:[[:digit:]][[:digit:]]\\)?\\|[\t ]+=>[\t ]+[[:digit:]]+:[[:digit:]][[:digit:]]\\)[\t ]*$\\)\\|\\(?:[-+*]\\|\\(?:[0-9]+\\)[.)]\\)\\(?:[ \t]\\|$\\)\\)\\)';
const sepRe = (() => { const r = emacsRegexp(PARAGRAPH_LINE, false); return new RegExp(r.source, r.flags.replace('g', '') + 'y'); })();

const lineStart = (t, p) => (p <= 0 ? 0 : t.lastIndexOf('\n', p - 1) + 1);
const lineEnd = (t, p) => { const e = t.indexOf('\n', p); return e < 0 ? t.length : e; };
let plainMode = false; // outside Org only blank lines separate paragraphs
const isSeparator = (t, ls) => { if (plainMode) return /^[ \t]*(?:\n|$)/.test(t.slice(ls, lineEnd(t, ls) + 1)); sepRe.lastIndex = ls; return sepRe.test(t); };
const HEADING = /^\*+ /;
const ITEM = /^[ \t]*(?:[-+*]|\d+[.)])[ \t]+(?:\[[ X-]\][ \t]+)?/;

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
  let at = forwardParagraph(t, p);
  if (t[at - 1] === '\n') at--;
  if (at <= p) { at = p + 1; if (at < t.length) return endOfParagraphText(t, at); }
  return Math.min(at, t.length);
}
function startOfParagraphText(t, p) {
  const npoint = backwardParagraph(t, p);
  let at = npoint;
  if (at < p && isSeparator(t, at) && !/^[ \t]*$/.test(t.slice(at, lineEnd(t, at)))) at = Math.min(lineEnd(t, at) + 1, t.length); // a heading, item or keyword line is not part of the text that follows it
  while (at < t.length && /[ \t\n]/.test(t[at])) at++;
  if (at >= p) { if (npoint > 0) return startOfParagraphText(t, npoint); return at; }
  return at;
}

const SENTENCE_END = /(?:[.?!…‽][\]"'”’)}»›]*(?:$| $|\t|  )|[?!‼-⁉][\]"'”’)}»›]*(?:$|[\t ]))[ \t\n]*/my;
function sentenceEndAt(t, i) { SENTENCE_END.lastIndex = i; const m = SENTENCE_END.exec(t); return m ? i + m[0].length : -1; }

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
/** M-a: to the start of the sentence. */
function backwardOne(t, p) {
  const ls = lineStart(t, p);
  const row = t.slice(ls, lineEnd(t, p));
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

export function forwardSentence(text, p, n = 1, { plain = false } = {}) {
  let at = p;
  plainMode = plain;
  try { for (let k = 0; k < Math.abs(n); k++) at = n > 0 ? forwardOne(text, at) : backwardOne(text, at); } finally { plainMode = false; }
  return { text, pos: at };
}
export const backwardSentence = (text, p, n = 1, o) => forwardSentence(text, p, -n, o);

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
/** M-}: to the start of the next element (conformance 0.1.141): blank lines after it are passed, and the last heading has none to go to. */
export function forwardElement(text, p) {
  if (p >= text.length) return { error: 'Cannot move further down', pos: p };
  const ls = text.lastIndexOf('\n', p - 1) + 1;
  const line = text.slice(ls, text.indexOf('\n', ls) < 0 ? text.length : text.indexOf('\n', ls));
  if (HEADING.test(line) && !/^\*+[ \t]/m.test(text.slice(text.indexOf('\n', ls) < 0 ? text.length : text.indexOf('\n', ls)))) return { error: 'Cannot move further down', pos: p };
  const el = elementAt(text, p);
  let e = el && el.end > p ? el.end : text.length;
  const d = propertyDrawerEnd(text, p);
  if (d && d > e) e = d;
  while (e < text.length && text[e] === '\n') e++;
  return { text, pos: e };
}
/** M-{: to the start of the element, or of the one before it when point is already there. */
export function backwardElement(text, p) {
  if (p <= 0) return { error: 'Cannot move further up', pos: p };
  const el = elementAt(text, p);
  if (el && el.begin < p) return { text, pos: el.begin };
  let q = p;
  while (q > 0 && /\s/.test(text[q - 1])) q--;
  if (q === 0) return { error: 'Cannot move further up', pos: p };
  // At a heading: the heading before it of the same level, or the parent (conformance 0.1.140).
  const here = /^(\*+)[ \t]/.exec(text.slice(p, text.indexOf('\n', p) < 0 ? text.length : text.indexOf('\n', p)));
  if (here) {
    const re = /^(\*+)[ \t]/gm;
    let found = null;
    for (let m = re.exec(text); m && m.index < p; m = re.exec(text)) if (m[1].length <= here[1].length) found = m.index;
    if (found !== null) return { text, pos: found };
    return { error: 'Cannot move further up', pos: p };
  }
  const ind = /^([ \t]*)(?:[-+*]|\d+[.)])[ \t]/.exec(text.slice(p, text.indexOf('\n', p) < 0 ? text.length : text.indexOf('\n', p)));
  if (ind && p === text.lastIndexOf('\n', p - 1) + 1) {
    // A list item: the item before it in the same list (conformance 0.1.141).
    let ls = p;
    while (ls > 0) {
      const bs = text.lastIndexOf('\n', ls - 2) + 1;
      const ln = text.slice(bs, ls - 1);
      const m = /^([ \t]*)(?:[-+*]|\d+[.)])[ \t]/.exec(ln);
      if (m && m[1].length === ind[1].length) return { text, pos: bs };
      if (ln.trim() && /^[ \t]*/.exec(ln)[0].length < ind[1].length) break;
      if (!ln.trim() || HEADING.test(ln)) break;
      ls = bs;
    }
  }
  // The element before: its start is found from the start of its last line, so a list item is the item and not its first paragraph.
  const ls = text.lastIndexOf('\n', q - 1) + 1;
  const prev = elementAt(text, ls);
  return { text, pos: prev ? prev.begin : 0 };
}
