// The keys of the Contacts list, a view of the agenda in Emacs: the ones that move in it and act on a line, from the Org manual's section on commands in the agenda.

export const CONTACT_KEYS = Object.freeze({
  n: 'next', 'C-n': 'next', '<down>': 'next', p: 'previous', 'C-p': 'previous', '<up>': 'previous', RET: 'goto', TAB: 'goto', SPC: 'show', '/': 'filter', g: 'redo', r: 'redo', q: 'quit', 'M-x': 'execute-command',
});
/** The keys that work while something is typed in the search field. */
export const CONTACT_FIELD_KEYS = Object.freeze(['C-n', '<down>', 'C-p', '<up>']);
