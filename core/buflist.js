// The *Buffer List* text (C-x C-b): one row a buffer, in the columns Emacs 30.1 uses (conformance 0.1.161).
// C is "." for the current buffer, R is "%" for a read-only one, M is "*" for a modified one; then the name (19 wide), the size (7 wide, right-aligned), the mode (16 wide) and the file.

export const MODE_NAMES = { org: 'Org', text: 'Text', fundamental: 'Fundamental', 'emacs-lisp': 'ELisp', diff: 'Diff' };
export const BUFFER_LIST_TITLE = '*Buffer List*';
export const BUFFER_LIST_HEADER = `CRM ${'Buffer'.padEnd(19)} ${'Size'.padStart(7)} ${'Mode'.padEnd(16)} File`;

/**
 * @param {{ id: number, title: string, name: string|null, size: number, dirty: boolean, readOnly: boolean, mode: string }[]} buffers the buffers to list, in order
 * @param {number} currentId the buffer the list was asked from
 * @param {Map<number, string>} marks ids with their marks: D (delete), > (display), S (save), or S and one of the others; S shows in the third column and the others in the first
 * @returns {string} the header line, then one line per buffer, each ending in a newline
 */
export function bufferListText(buffers, currentId, marks = new Map()) {
  const rows = buffers.map((b) => {
    const marked = marks.get(b.id) ?? '';
    const mark = marked.includes('D') ? 'D' : marked.includes('>') ? '>' : b.id === currentId ? '.' : ' ';
    const name = b.title.length > 19 ? b.title : b.title.padEnd(19);
    return `${mark}${b.readOnly ? '%' : ' '}${marked.includes('S') ? 'S' : b.dirty ? '*' : ' '} ${name} ${String(b.size).padStart(7)} ${(MODE_NAMES[b.mode] ?? b.mode).padEnd(16)} ${b.name ?? ''}`.trimEnd();
  });
  return `${BUFFER_LIST_HEADER}\n${rows.map((r) => `${r}\n`).join('')}`;
}

/** S in the list: the buffers sorted by the column the cursor is in, those that are equal in the order they had. `desc` turns it round. */
export function sortBuffers(buffers, currentId, col, desc = false) {
  const key = col < 1 ? (b) => (b.id === currentId ? '.' : ' ') : col < 2 ? (b) => (b.readOnly ? '%' : ' ') : col < 4 ? (b) => (b.dirty ? '*' : ' ')
    : col < 24 ? (b) => b.title : col < 32 ? (b) => b.size : col < 49 ? (b) => MODE_NAMES[b.mode] ?? b.mode : (b) => b.name ?? '';
  return [...buffers].sort((x, y) => { const a = key(x), b = key(y); return (a < b ? -1 : a > b ? 1 : 0) * (desc ? -1 : 1); });
}
