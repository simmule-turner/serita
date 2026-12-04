// Emacs Lisp indentation: where each line of Lisp code starts, as emacs-lisp-mode's indent-region would put it, with spaces only.
// Written from the Emacs Lisp manual's description of indentation (a form's arguments line up under the first one; a function with a
// number N has its first N arguments indented four and the rest two; `defun`-style forms indent their body two) and checked against
// Emacs 30.1 results; no Emacs source was read.

/** How many arguments a function's form treats as "distinguished" (indented four); 'defun' is the defun-style: name and arguments, then a body. */
export const SPECIAL = {
  if: 2, when: 1, unless: 1, while: 1, let: 1, 'let*': 1, letrec: 1, progn: 0, prog1: 1, prog2: 2, 'unwind-protect': 1, 'condition-case': 2, catch: 1,
  'save-excursion': 0, 'save-restriction': 0, 'save-match-data': 0, 'save-current-buffer': 0, 'with-temp-buffer': 0, 'with-current-buffer': 1, 'with-output-to-string': 0,
  dolist: 1, dotimes: 1, 'cl-dolist': 1, 'cl-dotimes': 1, pcase: 1, 'pcase-let': 1, 'pcase-let*': 1, 'pcase-dolist': 1, 'seq-let': 2, 'cl-case': 1, 'cl-ecase': 1, 'cl-typecase': 1, 'cl-flet': 1, 'cl-labels': 1,
  'cl-block': 1, 'cl-destructuring-bind': 2, 'cl-multiple-value-bind': 2, 'when-let': 1, 'if-let': 2, 'when-let*': 1, 'if-let*': 2, 'and-let*': 1, 'dlet': 1, 'named-let': 2,
  'condition-case-unless-debug': 2, 'ignore-errors': 0, 'with-demoted-errors': 1, 'let-alist': 1, 'cl-letf': 1, 'cl-letf*': 1, 'with-memoization': 1,
  defun: 'defun', defmacro: 'defun', 'cl-defun': 'defun', 'cl-defmacro': 'defun', 'cl-defstruct': 1, defsubst: 'defun', 'define-minor-mode': 'defun', lambda: 'defun', 'pcase-lambda': 'defun',
  defvar: 'defun', defconst: 'defun', defcustom: 'defun', 'defvar-local': 'defun', defgroup: 'defun', defface: 'defun', 'cl-defgeneric': 'defun', 'cl-defmethod': 'defun', 'define-derived-mode': 'defun', 'define-error': 'defun',
};

const isOpen = (c) => c === '(' || c === '[';
const isClose = (c) => c === ')' || c === ']';
const DELIM = /[\s()[\]";]/;

/**
 * The indentation, in columns, each line of `text` should have; null for a line that starts inside a string (it is left alone) and for blank lines.
 * @returns {(number|null)[]}
 */
function indents(text, { keep = false, force = -1 } = {}) {
  const out = [];
  const stack = []; // open forms: { col, elems: [{ col, line }], head }
  let line = 0; let col = 0; let i = 0; let inString = false;
  let pendingCol = null; // the column a quote prefix gave the element that follows it
  const startElement = (c) => {
    const top = stack[stack.length - 1];
    const at = pendingCol ?? c; pendingCol = null;
    if (top) top.elems.push({ col: at, line });
    return top;
  };
  const decide = () => {
    // called at the first non-blank character of a line, when not in a string
    const c = text[i];
    if (c === undefined || c === '\n') { out.push(line === force ? indentFor() : null); return; }
    if (c === ';' && text[i + 1] === ';' && text[i + 2] === ';') { out.push(0); return; }
    if (c === ';' && text[i + 1] !== ';') { out.push(undefined); return; } // a single ; comment: left as it is
    out.push(indentFor());
  };
  const indentFor = () => {
    const top = stack[stack.length - 1];
    if (!top) return 0;
    const n = top.elems.length;
    if (n === 0) return top.col + 1;
    if (top.head === null) return top.elems[0].col;
    const spec = SPECIAL[top.head];
    if (spec !== undefined) {
      const k = n - 1; // the index of the argument this line starts
      if (spec === 'defun') { // the line after the form's first line is indented two; later ones line up with the sibling above
        if (k < 1) return top.col + 4;
        if (top.elems.every((e) => e.line === top.elems[0].line)) return top.col + 2;
        const prev = top.elems[n - 1];
        return top.elems.find((e) => e.line === prev.line).col;
      }
      if (k < spec) {
        if (k <= 1) return top.col + 4;
        const prev = [...top.elems].reverse().find((e) => e.line < line && top.elems.findIndex((x) => x.line === e.line) === top.elems.indexOf(e));
        return (prev ?? top.elems[n - 1]).col;
      }
      return top.col + 2;
    }
    if (n === 1) return top.col + 1;
    return top.elems[1].col;
  };
  let atLineStart = true;
  while (i <= text.length) {
    if (atLineStart) {
      atLineStart = false;
      if (inString) out.push(null);
      else {
        let j = i; while (text[j] === ' ' || text[j] === '\t') j++;
        const save = i; i = j; decide(); i = j;
        const t = out[out.length - 1];
        col = keep || typeof t !== 'number' ? j - save : t;
      }
    }
    if (i >= text.length) break;
    const c = text[i];
    if (c === '\n') { i++; line++; col = 0; atLineStart = true; continue; }
    if (inString) {
      if (c === '\\') { i += 2; col += 2; if (text[i - 1] === '\n') { line++; col = 0; atLineStart = true; } continue; }
      if (c === '"') inString = false;
      i++; col++; continue;
    }
    if (c === ' ' || c === '\t') { i++; col++; continue; }
    if (c === ';') { while (i < text.length && text[i] !== '\n') i++; continue; }
    if (c === '"') { startElement(col); inString = true; i++; col++; continue; }
    if (c === "'" || c === '`') { pendingCol ??= col; i++; col++; continue; }
    if (c === ',') { pendingCol ??= col; i++; col++; if (text[i] === '@') { i++; col++; } continue; }
    if (c === '#' && (text[i + 1] === "'" )) { pendingCol ??= col; i += 2; col += 2; continue; }
    if (c === '#' && text[i + 1] === 's' && text[i + 2] === '(') { pendingCol ??= col; i += 2; col += 2; continue; }
    if (isOpen(c)) {
      startElement(col);
      stack.push({ col, elems: [], head: null, opened: c });
      i++; col++; continue;
    }
    if (isClose(c)) { stack.pop(); i++; col++; pendingCol = null; continue; }
    if (c === '?') { // a character: ?a, ?\n, ?\( ...
      startElement(col);
      i++; col++;
      if (text[i] === '\\') { i += 2; col += 2; } else { i++; col++; }
      while (i < text.length && !DELIM.test(text[i])) { i++; col++; }
      continue;
    }
    // an atom
    const start = i; const startCol = col;
    while (i < text.length && !DELIM.test(text[i])) { if (text[i] === '\\') { i++; col++; } i++; col++; }
    const word = text.slice(start, i);
    const top = startElement(startCol);
    if (top && top.elems.length === 1 && top.opened === '(' && word && !/^[-+]?\d/.test(word) && !/^[:?#]/.test(word) && !/^[`',]/.test(word)) top.head = word;
    else if (top && top.elems.length === 1 && top.opened === '(' && /^[-+]?\d/.test(word)) top.head = word;
  }
  return out;
}

/** The text with every line's indentation replaced by the Lisp indentation; lines inside strings, blank lines and `;` comment lines are left alone. */
export function indentLisp(text) {
  const levels = indents(text);
  return text.split('\n').map((l, k) => (levels[k] === null || levels[k] === undefined ? l : ' '.repeat(levels[k]) + l.replace(/^[ \t]+/, ''))).join('\n');
}

/**
 * The indentation line `n` (0-based) of `text` should have as TAB gives it: the lines above stay as they are. Null when the line is left alone.
 * Blank lines get the indentation a line there would have.
 */
export function indentOf(text, n) {
  const v = indents(text, { keep: true, force: n })[n];
  return v === undefined ? null : v;
}
