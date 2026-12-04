// Motion by sentence and by element: M-a, M-e (org-backward-sentence, org-forward-sentence) and M-{, M-} (org-backward-element, org-forward-element).
// Pure functions over the text and the offset of point; each returns { text, pos } or { error, pos }.
import { emacsRegexp } from './regexp.js';
import { elementAt } from './elements.js';

/** paragraph-start and paragraph-separate in Org mode: blank lines and every line that begins another element. */
const PARAGRAPH_LINE = '\\(?:\\*+ \\|\\[fn:[-_[:word:]]+\\]\\|%%(\\|[ \t]*\\(?:$\\||\\|\\+\\(?:-+\\+\\)+[ \t]*$\\|#\\(?: \\|$\\|\\+\\(?:BEGIN_\\S-+\\|\\S-+\\(?:\\[.*\\]\\)?:[ \t]*\\)\\)\\|:\\(?: \\|$\\|[-_[:word:]]+:[ \t]*$\\)\\|-\\{5,\\}[ \t]*$\\|\\\\begin{\\([A-Za-z0-9*]+\\)}\\|\\(?:^[\t ]*CLOCK:\\(?:[\t ]+\\(?:\\[\\([[:digit:]]\\{4\\}-[[:digit:]]\\{2\\}-[[:digit:]]\\{2\\}\\(?: .*?\\)?\\)\\]\\)\\(?:--\\(?:\\[\\([[:digit:]]\\{4\\}-[[:digit:]]\\{2\\}-[[:digit:]]\\{2\\}\\(?: .*?\\)?\\)\\]\\)[\t ]+=>[\t ]+[[:digit:]]+:[[:digit:]][[:digit:]]\\)?\\|[\t ]+=>[\t ]+[[:digit:]]+:[[:digit:]][[:digit:]]\\)[\t ]*$\\)\\|\\(?:[-+*]\\|\\(?:[0-9]+\\)[.)]\\)\\(?:[ \t]\\|$\\)\\)\\)';
const sepRe = (() => { const r = emacsRegexp(PARAGRAPH_LINE, false); return new RegExp(r.source, r.flags.replace('g', '') + 'y'); })();

const lineStart = (t, p) => (p <= 0 ? 0 : t.lastIndexOf('\n', p - 1) + 1);
const lineEnd = (t, p) => { const e = t.indexOf('\n', p); return e < 0 ? t.length : e; };
const isSeparator = (t, ls) => { sepRe.lastIndex = ls; return sepRe.test(t); };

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
  const parEnd = endOfParagraphText(t, p);
  for (let i = p; i <= parEnd; i++) {
    const e = sentenceEndAt(t, i);
    if (e >= 0 && e <= parEnd + (t[parEnd] === '\n' ? 1 : 0) && e > p) { let k = e; while (k > p && /[ \t\n]/.test(t[k - 1])) k--; return k; }
  }
  return parEnd;
}
/** M-a: to the start of the sentence. */
function backwardOne(t, p) {
  const parTextBeg = startOfParagraphText(t, p);
  const parBeg = lineStart(t, parTextBeg);
  const search = (from) => { for (let i = from; i >= parBeg; i--) { const e = sentenceEndAt(t, i); if (e >= 0) return { start: i, end: e }; } return null; };
  let m = search(p);
  if (m && !(m.end < p)) m = search(m.start - 1);
  return m ? m.end : parTextBeg;
}

export function forwardSentence(text, p, n = 1) {
  let at = p;
  for (let k = 0; k < Math.abs(n); k++) at = n > 0 ? forwardOne(text, at) : backwardOne(text, at);
  return { text, pos: at };
}
export const backwardSentence = (text, p, n = 1) => forwardSentence(text, p, -n);

/** M-}: to the start of the next element. */
export function forwardElement(text, p) {
  if (p >= text.length) return { error: 'Cannot move further down', pos: p };
  const el = elementAt(text, p);
  return { text, pos: el && el.end > p ? el.end : text.length };
}
/** M-{: to the start of the element, or of the one before it when point is already there. */
export function backwardElement(text, p) {
  if (p <= 0) return { error: 'Cannot move further up', pos: p };
  const el = elementAt(text, p);
  if (el && el.begin < p) return { text, pos: el.begin };
  let q = p;
  while (q > 0 && /\s/.test(text[q - 1])) q--;
  if (q === 0) return { error: 'Cannot move further up', pos: p };
  const prev = elementAt(text, q - 1);
  return { text, pos: prev ? prev.begin : 0 };
}
