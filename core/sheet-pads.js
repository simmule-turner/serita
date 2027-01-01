/**
 * The buttons of the sheets that say what can be done with a heading, a list item, a table cell or a block, and those that slide up in Info and Contacts:
 * pages of rows of four { key, label, name, value }. `key` is Emacs's key, which works on a keyboard while the sheet is open, or a pencil where Emacs has none;
 * `name` is what the button is called in full; `value` is what the sheet closes with. `tap`: the key is only shown, as M-x is, or one that begins with another key of the sheet.
 */
const PEN = '✎';
const k = (key, label, name, value, more = {}) => ({ key, label, name, value, ...(key === PEN || key.startsWith('M-x') ? { tap: true } : {}), ...more });

export const HEADING_PAD = Object.freeze([[
  [k(PEN, 'title', 'Edit title', 'edit'), k(PEN, 'entry', 'Edit entry', 'body'), k('C-c C-z', 'note', 'Add note', 'note'), k('C-c .', 'timestamp', 'Timestamp', 'timestamp')],
  [k('M-S-<left>', 'promote', 'Promote', 'promote-subtree'), k('M-S-<right>', 'demote', 'Demote', 'demote-subtree'), k('M-<up>', 'move up', 'Move up', 'move-up'), k('M-<down>', 'move down', 'Move down', 'move-down')],
  [k('C-c C-x C-w', 'cut', 'Cut', 'cut-subtree'), k('C-c C-x M-w', 'copy', 'Copy', 'copy-subtree'), k('C-c C-x C-y', 'paste', 'Paste after', 'paste-after'), k('C-c C-x C-q', 'cancel clock', 'Cancel clock', 'clock-cancel')],
  [k('C-RET', 'heading', 'Heading below', 'insert'), k('C-S-RET', 'TODO', 'TODO heading', 'insert-todo'), k('C-c C-x C-i', 'clock in', 'Clock in', 'clock-in'), k('C-c C-x C-o', 'clock out', 'Clock out', 'clock-out')],
], [
  [k('C-c C-w', 'refile', 'Refile', 'refile'), k('C-c C-a', 'attach…', 'Attach…', 'attach-menu'), k('C-c C-a a', 'attach file', 'Attach a file', 'attach-file', { tap: true }), k('C-c C-a f', 'folder', 'Folder', 'attach-folder', { tap: true })],
  [k('C-c M-w', 'refile copy', 'Refile copy', 'refile-copy'), k('C-c C-x C-a', 'archive', 'Archive', 'archive'), k('C-c C-x A', 'to sibling', 'To sibling', 'archive-sibling'), k('C-c C-x a', 'ARCHIVE', 'ARCHIVE tag', 'archive-tag')],
  [k('C-c *', '↔ text', 'Heading ↔ text', 'heading-text'), k('C-c C-x p', 'property', 'Property', 'property')],
]]);

export const itemPad = (cookie) => [[
  [k(PEN, 'edit', 'Edit item', 'edit'), k('M-RET', 'new item', 'New item below', 'new'), k('M-S-RET', 'new box', 'With checkbox', 'new-box'), k('C-c C-c', 'check', 'Toggle checkbox', 'box')],
  [k('M-<left>', 'outdent', 'Outdent', 'out'), k('M-<right>', 'indent', 'Indent', 'in'), k('M-<up>', 'move up', 'Move up', 'up'), k('M-<down>', 'move down', 'Move down', 'down')],
  [k('M-S-<left>', '‹ with sublist', 'Outdent with sublist', 'out-all'), k('M-S-<right>', 'with sublist ›', 'Indent with sublist', 'in-all'), k('C-c -', 'bullet', 'Change bullet', 'bullet'), k('C-c ^', 'sort…', 'Sort', 'sort')],
  [k('C-c *', 'heading', 'Item ↔ heading', 'heading'), k('M-x', 'renumber', 'Repair numbers', 'repair'), ...(cookie ? [k('C-c #', 'cookie', 'Update cookie', 'cookie')] : [])],
]];

export const cellPad = ({ formulas = null, debug = false, numbers = false, shrunk = false } = {}) => [[
  [k(PEN, 'edit', 'Edit cell', 'edit'), k('C-c " g', 'plot', 'Plot', 'plot'), k('C-c *', 'recalculate…', 'Recalculate', 'recalculate'), k('C-c ?', 'field info', 'Field info', 'field-info')],
  [k('M-S-<down>', '+ row', 'Insert row above', 'row-above'), k('M-S-<up>', '− row', 'Delete row', 'row-delete'), k('M-S-<right>', '+ column', 'Insert column left', 'column-left'), k('M-S-<left>', '− column', 'Delete column', 'column-delete')],
  [k('M-<up>', 'row up', 'Move row up', 'row-up'), k('M-<down>', 'row down', 'Move row down', 'row-down'), k('M-<left>', '‹ column', 'Move column left', 'column-back'), k('M-<right>', 'column ›', 'Move column right', 'column-on')],
  [k('C-c C-x M-w', 'copy cells', 'Copy cells', 'copy-cells'), k('C-c C-x C-w', 'cut cells', 'Cut cells', 'cut-cells'), k('C-c C-x C-y', 'paste cells', 'Paste cells', 'paste-cells'), k('C-c }', numbers ? 'numbers: on' : 'numbers: off', 'Row and column numbers', 'numbers')],
], [
  [k('S-RET', 'copy down', 'Copy down', 'copy-down'), k('C-c +', 'sum', 'Sum column', 'sum'), k("C-c '", formulas ? `formulas ${formulas}` : 'formulas', 'Formulas', 'formulas'), k('C-c -', 'rule', 'Add rule below', 'rule')],
  [k('C-u M-S-↓', 'row below', 'Insert row below', 'row-below', { tap: true }), k('M-x', 'column right', 'Insert column right', 'column-right'), k('C-#', 'recalc mark', 'Recalc mark', 'mark'), k('C-c {', debug ? 'debug: on' : 'debug: off', 'Debug formulas', 'debug')],
  [k('M-x', 'import text', 'Import text', 'import'), k('M-x', 'export', 'Export', 'export'), k('M-x', 'transpose', 'Transpose', 'transpose'), k('C-c SPC', 'blank', 'Blank field', 'blank')],
  [k('C-c ^', 'sort…', 'Sort', 'sort'), k('C-c TAB', shrunk ? 'expand' : 'shrink', shrunk ? 'Expand column' : 'Shrink column', 'shrink')],
]];

const ENTRY = k(PEN, 'entry', 'Edit entry', 'edit');
/** One row for a line that does something: a source block, a call, a dynamic block, a table's formulas, a result or a clock line. */
export const LINE_PADS = Object.freeze({
  block: [[[k('C-c C-c', 'run', 'Run block', 'run'), k("C-c '", 'edit code', 'Edit code', 'code'), k('C-c C-v k', 'no result', 'Remove result', 'remove'), ENTRY]]],
  call: [[[k('C-c C-c', 'run', 'Run call', 'run'), k('C-c C-v k', 'no result', 'Remove result', 'remove'), ENTRY]]],
  clock: [[[k('C-c C-c', 'update', 'Update time', 'clock'), ENTRY]]],
  results: [[[k('C-c C-v k', 'remove', 'Remove result', 'remove'), ENTRY]]],
  dynamic: [[[k('C-c C-c', 'update', 'Update block', 'update'), ENTRY]]],
  formulas: [[[k('C-c C-c', 'recalculate', 'Recalculate table', 'recalc'), ENTRY]]],
});

export const INFO_PAD = Object.freeze([[
  [{ key: 'n', label: 'next' }, { key: 'p', label: 'previous' }, { key: 'u', label: 'up' }, { key: 't', label: 'top' }],
  [{ key: '[', label: '‹ page' }, { key: ']', label: 'page ›' }, { key: 'l', label: 'back' }, { key: 'r', label: 'forward' }],
  [{ key: 's', label: 'search' }, { key: 'i', label: 'index' }, { key: 'g', label: 'go to…' }, { key: 'T', label: 'contents' }],
]]);

/** `entry`: it acts on the highlighted contact or moves to one, so there must be one. */
export const CONTACT_PAD = Object.freeze([[
  [{ key: PEN, label: 'new', name: 'New contact' }, { key: 'p', label: '↑ contact', entry: true }, { key: 'n', label: '↓ contact', entry: true }, { key: 'SPC', label: 'card', entry: true }],
  [{ key: 'RET', label: 'heading', entry: true }, { key: '/', label: 'search' }, { key: 'g', label: 'refresh' }],
]]);

/** The keys of a sheet's buttons as a table for a keymap: { key: value }. */
export const keysOfPad = (pages) => Object.fromEntries(pages.flat(2).filter((x) => !x.tap).map((x) => [x.key, x.value]));
