// Heading motion, the COMMENT toggle and structure templates, as Emacs does them (outline-mode and Org 9.7).
// Pure functions over the analyzed headings (core/outline.js) and a text; the app supplies the cursor and the hidden lines.

/** The heading the line is in (the last one at or before it), or null before the first heading. */
export const headAt = (heads, line) => { let r = null; for (const h of heads) { if (h.line <= line) r = h; else break; } return r; };

/**
 * C-c C-n and C-c C-p: the next or previous heading that is not hidden. Past the last one the cursor goes to the end of the buffer
 * (past the first, to the start) with no error. @returns {{ line: number } | { edge: 'start' | 'end' }}
 */
export function visibleHeading(heads, hidden, line, dir) {
  const ok = (h) => !hidden.has(h.line);
  const found = dir > 0 ? heads.find((h) => h.line > line && ok(h)) : [...heads].reverse().find((h) => h.line < line && ok(h));
  return found ? { line: found.line } : { edge: dir > 0 ? 'end' : 'start' };
}

/** C-c C-f and C-c C-b: the next or previous heading with the same parent. Throws as Emacs's user-error does. */
export function sameLevelHeading(heads, line, dir) {
  const hd = headAt(heads, line);
  if (!hd) throw new Error('Before first headline');
  const sibs = hd.parent ? hd.parent.children : heads.filter((h) => !h.parent);
  const i = sibs.indexOf(hd) + dir;
  if (i < 0 || i >= sibs.length) throw new Error(dir > 0 ? 'No following same-level heading' : 'No previous same-level heading');
  return sibs[i].line;
}

/** C-c C-u: the parent of the heading the cursor is in (outline-up-heading). */
export function upHeading(heads, line) {
  const hd = headAt(heads, line);
  if (!hd) throw new Error('before first heading');
  if (!hd.parent) throw new Error('Already at top level of the outline');
  return hd.parent.line;
}

/**
 * C-c ;: puts COMMENT in front of the title of the heading at `line`, after the TODO keyword and the priority, or takes it out.
 * `todo` is the heading's keyword, if it has one.
 * @returns {{ text: string, line: number }}
 */
export function toggleComment(text, line, todo = null) {
  const lines = text.split('\n');
  const L = lines[line] ?? '';
  const stars = /^\*+/.exec(L);
  if (!stars || L[stars[0].length] !== ' ' && L.length > stars[0].length) throw new Error('Before first headline');
  let end = stars[0].length;
  if (todo) { const t = new RegExp(`^ +${todo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?= |$)`).exec(L.slice(end)); if (t) end += t[0].length; }
  const pr = /^ +\[#[A-Z0-9]+\]/.exec(L.slice(end));
  if (pr) end += pr[0].length;
  let at = end;
  while (L[at] === ' ' || L[at] === '\t') at++;
  const after = L.slice(at);
  if (/^COMMENT(?: |$)/.test(after)) lines[line] = L.slice(0, at) + after.slice(after.startsWith('COMMENT ') ? 8 : 7);
  else if (at < L.length) lines[line] = `${L.slice(0, at)}COMMENT ${after}`;
  else lines[line] = `${L.slice(0, at)} COMMENT`;
  return { text: lines.join('\n'), line };
}

/** The templates of org-structure-template-alist, in the order of its menu: [key, text after #+begin_]. */
export const STRUCTURE_TEMPLATES = [
  ['a', 'export ascii'], ['c', 'center'], ['C', 'comment'], ['e', 'example'], ['E', 'export'], ['h', 'export html'],
  ['l', 'export latex'], ['q', 'quote'], ['s', 'src'], ['v', 'verse'],
];

/**
 * C-c C-,: wraps the lines `from`..`to` (inclusive; null for none) in #+begin_TYPE and #+end_TYPE, or inserts an empty block above `line`
 * when nothing is selected. `where.col` is the cursor's column on that line, kept for the indentation.
 * @returns {{ text: string, line: number, col: number }} the line and column the cursor goes to
 */
export function structureTemplate(text, type, { line, from = null, to = null }) {
  const lines = text.split('\n');
  const word = type.split(' ')[0];
  const extended = /^(src|export)(?: |$)/.test(type);
  const indent = (/^[ \t]*/.exec(lines[from ?? line] ?? '') ?? [''])[0];
  const begin = `${indent}#+begin_${type}`;
  const end = `${indent}#+end_${word}`;
  if (from !== null) {
    lines.splice(to + 1, 0, end);
    lines.splice(from, 0, begin);
    return { text: lines.join('\n'), line: from, col: extended ? begin.length : 0 };
  }
  const blank = (lines[line] ?? '').trim() === '';
  if (blank) { lines.splice(line, 1, begin, indent, end); return { text: lines.join('\n'), line: extended ? line : line + 1, col: extended ? begin.length : indent.length }; }
  lines.splice(line + 1, 0, begin, indent, end);
  return { text: lines.join('\n'), line: extended ? line + 1 : line + 2, col: extended ? begin.length : indent.length };
}
