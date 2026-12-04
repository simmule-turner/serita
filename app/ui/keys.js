// Emacs key chords: naming them as Emacs does ("C-c", "M-<up>", "<backtab>") and following a
// prefix such as "C-c" to the key after it. No DOM here.

const NAMES = { ArrowUp: '<up>', ArrowDown: '<down>', ArrowLeft: '<left>', ArrowRight: '<right>', Enter: 'RET', Tab: 'TAB', Backspace: 'DEL', Escape: 'ESC', ' ': 'SPC' };
const mods = (c, m, s) => (c ? 'C-' : '') + (m ? 'M-' : '') + (s ? 'S-' : '');

/**
 * The Emacs name of a key press, or null for a plain character and for the modifier keys themselves.
 * @param {{ key: string, ctrl?: boolean, meta?: boolean, shift?: boolean }} e
 */
export function chordOf({ key, ctrl = false, meta = false, shift = false }) {
  const printable = key.length === 1;
  const name = NAMES[key] ?? (printable ? key.toLowerCase() : null);
  if (name === null || (printable && !ctrl && !meta)) return null;
  if (key === 'Tab' && shift) return `${mods(ctrl, meta, false)}<backtab>`;
  return mods(ctrl, meta, shift && !printable) + name;
}

/**
 * @param {Record<string, string>} bindings  chord or "chord chord" to command name
 */
export function createKeymap(bindings) {
  const seqs = Object.keys(bindings);
  let pending = [];
  return {
    pending: () => pending.join(' '),
    reset() { pending = []; },
    /** Goes back into a prefix (C-c / c shows the sparse-tree menu again and reads the next key). */
    enter(seq) { pending = seq.split(' '); },
    /** @returns {{ kind: 'run', command: string } | { kind: 'prefix', echo: string } | { kind: 'none', echo?: string }} */
    press(chord) {
      if (chord === 'C-g' && pending.length > 0) { pending = []; return { kind: 'none', echo: 'Quit' }; }
      const seq = [...pending, chord].join(' ');
      if (bindings[seq]) { pending = []; return { kind: 'run', command: bindings[seq] }; }
      if (seqs.some((s) => s.startsWith(`${seq} `))) { pending = [...pending, chord]; return { kind: 'prefix', echo: `${seq}-` }; }
      const had = pending.length > 0;
      pending = [];
      return had ? { kind: 'none', echo: `${seq} is undefined` } : { kind: 'none' };
    },
  };
}

/** The keys the Text view answers to, and what each does (the commands are in app/main.js). */
export const TEXT_KEYS = Object.freeze({
  'C-u': 'universal-argument',
  'C--': 'negative-argument',
  'C-0': 'argument-0', 'C-1': 'argument-1', 'C-2': 'argument-2', 'C-3': 'argument-3', 'C-4': 'argument-4',
  'C-5': 'argument-5', 'C-6': 'argument-6', 'C-7': 'argument-7', 'C-8': 'argument-8', 'C-9': 'argument-9',
  'TAB': 'cycle',
  'C-TAB': 'force-cycle-archived',
  '<backtab>': 'cycle-global',
  'M-<up>': 'move-up',
  'M-<down>': 'move-down',
  'M-<left>': 'promote',
  'M-<right>': 'demote',
  'M-S-<left>': 'promote-subtree',
  'M-S-<right>': 'demote-subtree',
  'C-RET': 'insert-heading',
  'S-<up>': 'priority-up',
  'S-<down>': 'priority-down',
  'S-<right>': 'todo-next',
  'S-<left>': 'todo-previous',
  'C-c C-t': 'todo',
  'C-c ,': 'priority',
  'C-c C-q': 'set-tags',
  'C-c C-x p': 'set-property',
  'C-c C-x C-v': 'toggle-inline-images',
  'C-c C-e': 'export',
  'M-x': 'execute-command',
  'C-c C-c': 'toggle-checkbox',
  'C-c a a': 'agenda',
  'C-c a t': 'agenda-todo',
  'C-c a m': 'agenda-tags',
  'C-c a s': 'agenda-search',
  'C-c C-s': 'schedule',
  'C-c C-d': 'deadline',
  'C-c .': 'timestamp',
  'C-c !': 'timestamp-inactive',
  'C-c / r': 'sparse-tree-regexp',
  'C-c / m': 'sparse-tree-match',
  'C-c / t': 'sparse-tree-todo',
  'C-c / T': 'sparse-tree-todo-keyword',
  'C-c / d': 'sparse-tree-deadlines',
  'C-c / b': 'sparse-tree-before',
  'C-c / a': 'sparse-tree-after',
  'C-c / D': 'sparse-tree-between',
  'C-c / c': 'sparse-tree-date-type',
  'M-RET': 'insert-heading-here',
  'M-S-RET': 'insert-todo-item',
  'RET': 'table-next-row',
  'S-RET': 'table-copy-down',
  'M-S-<up>': 'shiftmetaup',
  'M-S-<down>': 'shiftmetadown',
  'C-c -': 'ctrl-c-minus',
  'C-c RET': 'table-hline-and-move',
  'C-c ^': 'sort',
  'C-c C-z': 'add-note',
  'C-c C-a': 'attach',
  'C-c |': 'table-create',
  'C-c ?': 'table-field-info',
  'C-c *': 'ctrl-c-star',
  'C-c =': 'table-formula',
  "C-c '": 'edit-special',
  'C-c C-k': 'src-edit-abort',
  'C-c C-v e': 'babel-execute-src-block', 'C-c C-v C-e': 'babel-execute-src-block',
  'C-c C-v b': 'babel-execute-buffer', 'C-c C-v C-b': 'babel-execute-buffer',
  'C-c C-v s': 'babel-execute-subtree', 'C-c C-v C-s': 'babel-execute-subtree',
  'C-c C-v t': 'babel-tangle', 'C-c C-v C-t': 'babel-tangle',
  'C-c C-v v': 'babel-expand-src-block', 'C-c C-v C-v': 'babel-expand-src-block', 'C-c C-v d': 'babel-demarcate-block', 'C-c C-v C-d': 'babel-demarcate-block',
  'C-c C-v k': 'babel-remove-result', 'C-c C-v C-k': 'babel-remove-result',
  'C-c " g': 'table-plot',
  'C-c }': 'table-toggle-numbers',
  'C-c {': 'table-toggle-debug',
  'C-c +': 'table-sum',
  'C-c C-x M-w': 'copy-special',
  'C-c C-x C-w': 'cut-special',
  'C-c C-x C-y': 'paste-special',
  'C-#': 'table-rotate-recalc-marks',
  'C-/': 'undo',
  'C-_': 'undo',
  'C-x u': 'undo',
  'C-?': 'redo',
  'C-x h': 'mark-whole-buffer',
  'M-h': 'mark-element',
  'C-SPC': 'set-mark-command',
  'C-x C-x': 'exchange-point-and-mark',
  'C-w': 'kill-region',
  'M-w': 'kill-ring-save',
  'M-y': 'yank-pop',
  'C-x C-q': 'read-only-mode',
  'M-g g': 'goto-line',
  'C-h i': 'info',
  'C-h f': 'describe-function',
  'C-h v': 'describe-variable',
  'C-h k': 'describe-key',
  'C-h a': 'apropos-command',
  'C-x C-SPC': 'back',
  'C-c &': 'back',
  'C-c %': 'mark-ring-push',
  'M-TAB': 'complete-at-point',
  'C-x n s': 'narrow-to-subtree',
  'C-x n w': 'widen',
  'C-c C-n': 'next-visible-heading',
  'C-c C-p': 'previous-visible-heading',
  'C-c C-f': 'forward-heading-same-level',
  'C-c C-b': 'backward-heading-same-level',
  'C-c C-u': 'up-heading',
  'C-c ;': 'toggle-comment',
  'C-c C-,': 'structure-template',
  'C-c \\': 'sparse-tree-match',
  'C-c C-o': 'open-link',
  'C-c l': 'store-link',
  'C-c C-l': 'insert-link',
  'C-c C-x f': 'footnote',
  'C-c C-x C-f': 'emphasize',
  'C-c C-x e': 'effort',
  'C-c c': 'capture',
  'C-c C-w': 'refile', 'C-c M-w': 'refile-copy', 'C-c C-x C-a': 'archive-subtree', 'C-c C-x C-s': 'archive-subtree', 'C-c $': 'archive-subtree', 'C-c C-x A': 'archive-sibling', 'C-c C-x a': 'archive-tag',
  'C-c C-x C-i': 'clock-in',
  'C-c C-x C-o': 'clock-out',
  'C-c C-x C-x': 'clock-in-last',
  'C-c C-x C-e': 'clock-modify-effort',
  'C-c C-x C-q': 'clock-cancel',
  'C-c C-x C-j': 'clock-goto',
  'C-c C-x C-u': 'update-dblock',
  'C-c C-x C-r': 'clock-report',
  'C-c [': 'agenda-file-add',
  'C-c ]': 'agenda-file-remove',
  'C-k': 'kill-line',
  'C-d': 'delete-char',
  'M-d': 'kill-word',
  'M-DEL': 'backward-kill-word',
  'C-t': 'transpose-chars',
  'M-t': 'transpose-words',
  'C-o': 'open-line',
  'M-u': 'upcase-word',
  'M-l': 'downcase-word',
  'M-c': 'capitalize-word',
  'C-S-DEL': 'kill-whole-line',
  'C-y': 'yank',
  'C-n': 'next-line',
  'C-p': 'previous-line',
  'C-f': 'forward-char',
  'C-b': 'backward-char',
  'M-f': 'forward-word',
  'M-b': 'backward-word',
  'C-a': 'beginning-of-line',
  'C-e': 'end-of-line',
  'M-<': 'beginning-of-buffer',
  'M->': 'end-of-buffer',
  'C-v': 'scroll-up',
  'M-v': 'scroll-down',
  'C-s': 'isearch-forward',
  'C-r': 'isearch-backward',
  'C-M-s': 'isearch-forward-regexp',
  'C-M-r': 'isearch-backward-regexp',
  'M-%': 'query-replace',
  'C-M-%': 'query-replace-regexp',
  'C-g': 'quit',
});
