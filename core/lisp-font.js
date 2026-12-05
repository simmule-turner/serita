// Coloring of Emacs Lisp code: the ranges of each line that emacs-lisp-mode's font-lock gives a face, checked against Emacs 30.1 with the
// conformance probes x20-fl-* (what is not in the probes' word lists is still to be probed).

const KEYWORDS = new Set([ // keywords that a quote in front of the list switches off
  'and', 'or', 'if', 'when', 'unless', 'cond', 'pcase', 'while', 'dolist', 'dotimes', 'let', 'let*', 'letrec', 'progn', 'prog1', 'prog2', 'condition-case',
  'condition-case-unless-debug', 'ignore-error', 'ignore-errors', 'unwind-protect', 'save-excursion', 'save-restriction', 'save-match-data', 'save-current-buffer',
  'with-current-buffer', 'with-temp-buffer', 'with-output-to-string', 'with-silent-modifications', 'with-eval-after-load', 'lambda', 'function', 'quote',
  'setq', 'setq-local', 'setq-default', 'setf', 'push', 'pop', 'cl-loop', 'cl-case', 'cl-flet', 'cl-labels', 'cl-block', 'cl-return', 'cl-return-from',
  'cl-dolist', 'cl-dotimes', 'cl-incf', 'cl-decf', 'cl-letf', 'cl-destructuring-bind', 'cl-pushnew', 'declare-function', 'eval-when-compile', 'eval-and-compile',
  'declare', 'interactive', 'when-let', 'if-let', 'when-let*', 'if-let*', 'and-let*', 'named-let', 'pcase-let', 'pcase-let*', 'pcase-dolist', 'pcase-lambda',
  'seq-let', 'let-alist', 'dlet', 'thread-first', 'thread-last', 'use-package', 'inline', 'gv-define-setter', 'bound-and-true-p', 'featurep',
  'define-inline', 'cl-defsubst', 'defadvice',
]);
const SYMBOL_ARG = new Set(['catch', 'throw', 'require', 'provide', 'featurep']); // the word after these has the constant face
const WARNINGS = new Set(['cl-assert', 'error', 'signal', 'user-error', 'warn']);
const FUNCTION_NAMES = new Set(['defun', 'defmacro', 'defsubst', 'defalias', 'define-minor-mode', 'define-derived-mode', 'cl-defun', 'cl-defmacro', 'cl-defgeneric', 'cl-defmethod', 'ert-deftest', 'define-inline', 'cl-defsubst', 'defadvice']);
const VARIABLE_NAMES = new Set(['defvar', 'defconst', 'defcustom', 'defface', 'defvar-local', 'define-error']);
const TYPE_NAMES = new Set(['defgroup', 'cl-defstruct']);
const KEPT_AFTER_QUOTE = new Set([...FUNCTION_NAMES, ...VARIABLE_NAMES, ...TYPE_NAMES, ...WARNINGS, 'catch', 'throw', 'require', 'provide']);
for (const w of ['define-inline', 'cl-defsubst', 'defadvice', 'featurep']) KEPT_AFTER_QUOTE.delete(w);
const TYPES = new Set(['&optional', '&rest', '&key', '&aux', '&body', '&environment', '&whole', '&allow-other-keys']);
const DELIM = /[\s()[\]";']/;

/**
 * The faces of one piece of Lisp: a list per line of { from, to, cls }, cls being fl-comment, fl-string, fl-keyword, fl-function,
 * fl-variable, fl-constant, fl-builtin, fl-type or fl-warning. Strings and comments may cover several lines.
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
  const heads = []; // for each open list: the word that started it, how many elements it has seen, and whether a ' stands right before it
  let i = 0; let quote = null; // the ' or ` just read
  while (i < text.length) {
    const c = text[i];
    if (c === "'" && text[i - 1] === '#') { i++; continue; } // #'(lambda ...) is the function form, not a quoted list
    if (c === "'" || c === '`') { quote = c; i++; continue; }
    if (c === ';') { let j = i; while (j < text.length && text[j] !== '\n') j++; put(i, j, 'fl-comment'); if (/^;;;###autoload/.test(text.slice(i, j)) && (i === 0 || text[i - 1] === '\n')) put(i + 6, i + 14, 'fl-warning'); i = j; continue; }
    if (c === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
      put(i, Math.min(j + 1, text.length), 'fl-string');
      const top = heads[heads.length - 1]; if (top) top.n++;
      quote = null; i = j + 1; continue;
    }
    if (c === '(' || c === '[') { const top = heads[heads.length - 1]; if (top) top.n++; heads.push({ word: null, n: 0, quoted: quote === "'" }); quote = null; i++; continue; }
    if (c === ')' || c === ']') { heads.pop(); i++; continue; }
    if (c === '?') { let j = i + 1; if (text[j] === '\\') j++; j++; const top = heads[heads.length - 1]; if (top) top.n++; quote = null; i = j; continue; }
    if (/\s|,|#|@/.test(c)) { i++; continue; }
    let j = i; while (j < text.length && !DELIM.test(text[j])) j += text[j] === '\\' ? 2 : 1;
    const word = text.slice(i, j);
    const top = heads[heads.length - 1];
    if (TYPES.has(word)) put(i, j, 'fl-type');
    else if (word[0] === ':' && word.length > 1) put(i, j, 'fl-builtin');
    if (top) {
      if (top.n === 0) {
        top.word = word;
        const named = FUNCTION_NAMES.has(word) || VARIABLE_NAMES.has(word) || TYPE_NAMES.has(word);
        if (WARNINGS.has(word)) { if (!top.quoted || KEPT_AFTER_QUOTE.has(word)) put(i, j, 'fl-warning'); }
        else if (KEYWORDS.has(word) || named || SYMBOL_ARG.has(word)) { if (!top.quoted || KEPT_AFTER_QUOTE.has(word)) put(i, j, 'fl-keyword'); }
        else if (heads[heads.length - 2]?.word === 'cl-defstruct' && heads[heads.length - 2].n === 2) put(i, j, 'fl-type');
      } else if (top.n === 1 && (!top.quoted || KEPT_AFTER_QUOTE.has(top.word))) {
        if (top.word === 'cl-defstruct') put(i, j, 'fl-type');
        else if (TYPE_NAMES.has(top.word)) put(i, j, 'fl-type');
        else if (FUNCTION_NAMES.has(top.word)) put(i, j, 'fl-function');
        else if (VARIABLE_NAMES.has(top.word)) put(i, j, 'fl-variable');
        else if (SYMBOL_ARG.has(top.word)) put(i, j, 'fl-constant');
      }
      top.n++;
    }
    quote = null; i = j;
  }
  return out;
}
