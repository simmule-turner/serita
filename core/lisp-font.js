// Coloring of Emacs Lisp code: the ranges of each line that emacs-lisp-mode's font-lock gives a face. Written from the Emacs Lisp manual's
// list of font-lock faces; which words count as keywords is to be checked against Emacs 30.1 (see the conformance probes x20-fl-*).

const KEYWORDS = new Set([
  'and', 'catch', 'cond', 'condition-case', 'dolist', 'dotimes', 'if', 'ignore-errors', 'lambda', 'let', 'let*', 'letrec', 'or', 'pcase', 'pcase-let', 'pcase-let*',
  'prog1', 'prog2', 'progn', 'save-excursion', 'save-restriction', 'save-match-data', 'setq', 'setq-local', 'throw', 'unless', 'unwind-protect', 'when', 'while',
  'with-current-buffer', 'with-temp-buffer', 'cl-loop', 'cl-case', 'cl-flet', 'cl-labels', 'cl-block', 'cl-return', 'cl-return-from', 'cl-dolist', 'cl-dotimes',
  'when-let', 'if-let', 'when-let*', 'if-let*', 'and-let*', 'pcase-dolist', 'pcase-lambda', 'seq-let', 'let-alist', 'named-let', 'dlet',
]);
const DEFINERS = new Set(['defun', 'defmacro', 'defsubst', 'cl-defun', 'cl-defmacro', 'cl-defgeneric', 'cl-defmethod', 'define-minor-mode', 'define-derived-mode', 'define-error', 'cl-defstruct']);
const VARIABLES = new Set(['defvar', 'defconst', 'defcustom', 'defvar-local', 'defgroup', 'defface']);
const DEFINING = new Set([...DEFINERS, ...VARIABLES]);
const DELIM = /[\s()[\]";']/;

/**
 * The faces of one piece of Lisp: a list per line of { from, to, cls }, cls being fl-comment, fl-string, fl-keyword, fl-function,
 * fl-variable or fl-constant. Strings and comments may cover several lines.
 */
export function fontify(text) {
  const lines = text.split('\n');
  const starts = []; let at = 0;
  for (const l of lines) { starts.push(at); at += l.length + 1; }
  const out = lines.map(() => []);
  const put = (from, to, cls) => {
    let n = starts.findIndex((s, i) => from < s + lines[i].length + 1 && from >= s);
    for (let f = from; f < to; n++) {
      const s = starts[n]; const e = s + lines[n].length;
      const z = Math.min(to, e);
      if (z > f) out[n].push({ from: f - s, to: z - s, cls });
      f = e + 1;
    }
  };
  const heads = []; // for each open list: the word that started it, and how many elements it has seen
  let i = 0; let quote = false; // a ' or ` just read: the list that follows is data, not a form
  while (i < text.length) {
    const c = text[i];
    if (c === "'" || c === '`') { quote = true; i++; continue; }
    if (c === ';') { let j = i; while (j < text.length && text[j] !== '\n') j++; put(i, j, 'fl-comment'); i = j; continue; }
    if (c === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
      put(i, Math.min(j + 1, text.length), 'fl-string');
      const top = heads[heads.length - 1]; if (top) top.n++;
      quote = false; i = j + 1; continue;
    }
    if (c === '(' || c === '[') { const top = heads[heads.length - 1]; if (top) top.n++; heads.push({ word: null, n: quote ? 2 : 0 }); quote = false; i++; continue; }
    if (c === ')' || c === ']') { heads.pop(); i++; continue; }
    if (c === '?') { let j = i + 1; if (text[j] === '\\') j++; j++; const top = heads[heads.length - 1]; if (top) top.n++; i = j; continue; }
    if (/\s|'|`|,|#|@/.test(c)) { i++; continue; }
    let j = i; while (j < text.length && !DELIM.test(text[j])) j += text[j] === '\\' ? 2 : 1;
    const word = text.slice(i, j);
    const top = heads[heads.length - 1];
    if (top) {
      if (top.n === 0) {
        top.word = word;
        if (KEYWORDS.has(word) || DEFINING.has(word)) put(i, j, 'fl-keyword');
      } else if (top.n === 1 && DEFINERS.has(top.word)) put(i, j, 'fl-function');
      else if (top.n === 1 && VARIABLES.has(top.word)) put(i, j, 'fl-variable');
      else if (/^(nil|t)$/.test(word) || word[0] === ':') put(i, j, 'fl-constant');
      top.n++;
    } else if (/^(nil|t)$/.test(word) || word[0] === ':') put(i, j, 'fl-constant');
    quote = false; i = j;
  }
  return out;
}
