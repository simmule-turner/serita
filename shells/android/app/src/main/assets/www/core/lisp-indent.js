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
  'condition-case-unless-debug': 2, 'ignore-errors': 0, 'with-demoted-errors': 1, 'let-alist': 1, 'cl-letf': 1, 'cl-letf*': 1, 'with-memoization': 1, 'with-eval-after-load': 1, 'thread-first': 0,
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
function indents(text, { keep = false, force = -1, comments = false } = {}) {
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
    if (c === ';' && text[i + 1] !== ';') { out.push(comments ? 40 : undefined); return; } // a single ; comment: left as it is, or in comment-column (40) for emacs-lisp-mode
    out.push(indentFor());
  };
  const indentFor = () => {
    const top = stack[stack.length - 1];
    if (!top) return 0;
    const n = top.elems.length;
    if (n === 0) return top.col + 1;
    if (top.head === null) return top.elems[0].col;
    const spec = SPECIAL[top.head] ?? (top.head.length > 3 && top.head.startsWith('def') ? 'defun' : undefined); // any def... form indents its body two
    // Without a rule of its own a line goes under the first element of the line holding the last element before it, or under the first argument when that is the form's own line.
    const normal = () => {
      const last = top.elems[n - 1];
      if (last.line === top.elems[0].line) return n === 1 ? top.col + 1 : top.elems[1].col;
      return top.elems.find((e) => e.line === last.line).col;
    };
    if (spec === 'defun') return top.elems[n - 1].line === top.elems[0].line ? top.col + 2 : normal();
    if (spec !== undefined) {
      const k = n - 1; // how many arguments come before this line
      if (k < spec) return k <= 1 ? top.col + 4 : normal();
      if (k === spec) { const body = top.col + 2; const at = normal(); return spec === 0 || body <= at ? body : at; }
      return normal();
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
export function indentLisp(text, { comments = false } = {}) {
  const levels = indents(text, { comments });
  return text.split('\n').map((l, k) => (levels[k] === null || levels[k] === undefined ? l : ' '.repeat(levels[k]) + l.replace(/^[ \t]+/, ''))).join('\n');
}

/**
 * The indentation line `n` (0-based) of `text` should have as TAB gives it: the lines above stay as they are. Null when the line is left alone.
 * Blank lines get the indentation a line there would have.
 */
export function indentOf(text, n, { comments = false } = {}) {
  const v = indents(text, { keep: true, force: n, comments })[n];
  return v === undefined ? null : v;
}
