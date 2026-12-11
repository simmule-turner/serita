// The *Buffer List* text (C-x C-b): one row a buffer, in the columns Emacs 30.1 uses (conformance 0.1.161).
// C is "." for the current buffer, R is "%" for a read-only one, M is "*" for a modified one; then the name (19 wide), the size (7 wide, right-aligned), the mode (16 wide) and the file.

export const MODE_NAMES = { org: 'Org', text: 'Text', fundamental: 'Fundamental', 'emacs-lisp': 'ELisp', diff: 'Diff' };
export const BUFFER_LIST_TITLE = '*Buffer List*';
export const BUFFER_LIST_HEADER = `CRM ${'Buffer'.padEnd(19)} ${'Size'.padStart(7)} ${'Mode'.padEnd(16)} File`;

/**
 * @param {{ id: number, title: string, name: string|null, size: number, dirty: boolean, readOnly: boolean, mode: string }[]} buffers the buffers to list, in order
 * @param {number} currentId the buffer the list was asked from
 * @param {Map<number, string>} marks ids marked with D (delete) or S (save)
 * @returns {string} the header line, then one line per buffer, each ending in a newline
 */
export function bufferListText(buffers, currentId, marks = new Map()) {
  const rows = buffers.map((b) => {
    const mark = marks.get(b.id) ?? (b.id === currentId ? '.' : ' ');
    const name = b.title.length > 19 ? b.title : b.title.padEnd(19);
    return `${mark}${b.readOnly ? '%' : ' '}${b.dirty ? '*' : ' '} ${name} ${String(b.size).padStart(7)} ${(MODE_NAMES[b.mode] ?? b.mode).padEnd(16)} ${b.name ?? ''}`.trimEnd();
  });
  return `${BUFFER_LIST_HEADER}\n${rows.map((r) => `${r}\n`).join('')}`;
}
