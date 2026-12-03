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

/**
 * C-c C-f and C-c C-b: the next or previous heading with the same parent. With none, the cursor goes to the start of the heading it is in
 * and nothing is said. Before the first heading, forward goes to the first heading and backward to the start of the line.
 * @returns {number | null} the heading's line, or null for the start of the cursor's own line
 */
export function sameLevelHeading(heads, line, dir) {
  const hd = headAt(heads, line);
  if (!hd) return dir > 0 ? (heads[0]?.line ?? null) : null;
  const sibs = hd.parent ? hd.parent.children : heads.filter((h) => !h.parent);
  return (sibs[sibs.indexOf(hd) + dir] ?? hd).line;
}

/** C-c C-u: the parent of the heading the cursor is in (outline-up-heading). */
export function upHeading(heads, line) {
  const hd = headAt(heads, line);
  if (!hd) throw new Error('Before first heading');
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
  if (!stars || L[stars[0].length] !== ' ') throw new Error('Before first headline');
  let end = stars[0].length;
  if (todo) { const t = new RegExp(`^ +${todo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?= |$)`).exec(L.slice(end)); if (t) end += t[0].length; }
  const pr = /^ +\[#[A-Z0-9]+\]/.exec(L.slice(end));
  if (pr) end += pr[0].length;
  let at = end;
  while (L[at] === ' ' || L[at] === '\t') at++;
  const after = L.slice(at);
  if (/^COMMENT(?: |$)/.test(after)) lines[line] = L.slice(0, at) + after.slice(after.startsWith('COMMENT ') ? 8 : 7);
  else if (at < L.length) lines[line] = `${L.slice(0, at)}COMMENT ${after}`;
  else lines[line] = /[ \t]$/.test(L) ? `${L}COMMENT` : `${L} COMMENT`;
  return { text: lines.join('\n'), line };
}

/** The templates of org-structure-template-alist, in the order of its menu: [key, text after #+begin_]. */
export const STRUCTURE_TEMPLATES = [
  ['a', 'export ascii'], ['c', 'center'], ['C', 'comment'], ['e', 'example'], ['E', 'export'], ['h', 'export html'],
  ['l', 'export latex'], ['q', 'quote'], ['s', 'src'], ['v', 'verse'],
];

/**
 * C-c C-,: wraps the region in #+begin_TYPE and #+end_TYPE, or inserts an empty block at `at`, as Org 9.7 does (Emacs 30.1 results).
 * A region is taken as whole lines from the one it starts in to the one it ends in (a region that ends at the start of a line leaves that line
 * out); the block's lines take the indentation of the line the block starts in. With no region the line is split at the cursor.
 * The bare types src and export get a space after the type and the cursor goes to the end of that line; for the others it goes to the start of
 * the first line inside the block (or of #+end_TYPE when there is none), after the indentation.
 * @param {{ at: number, from?: number | null, to?: number | null }} where  offsets; from < to for a region
 * @returns {{ text: string, point: number }}
 */
export function structureTemplate(text, type, { at, from = null, to = null }) {
  const word = type.split(' ')[0];
  const bare = type === 'src' || type === 'export';
  const ls = (p) => text.lastIndexOf('\n', p - 1) + 1;
  const le = (p) => { const n = text.indexOf('\n', p); return n < 0 ? text.length : n; };
  const start = from ?? at;
  const indent = /^[ \t]*/.exec(text.slice(ls(start), le(start)))[0];
  const begin = `${indent}#+begin_${type}${bare ? ' ' : ''}`;
  const end = `${indent}#+end_${word}`;
  if (from === null) {
    const bol = at === ls(at);
    const eol = at === le(at);
    const ins = `${bol ? '' : '\n'}${begin}\n${end}${eol && at < text.length ? '' : '\n'}`;
    const head = at + (bol ? 0 : 1) + begin.length;
    return { text: text.slice(0, at) + ins + text.slice(at), point: bare ? head : head + 1 + indent.length };
  }
  const bol = from === ls(from);
  const prefix = bol ? '' : '\n';
  const at2 = to === ls(to) ? to : le(to);
  const tail = to === ls(to) ? `${end}\n` : `\n${end}`;
  const out = text.slice(0, from) + prefix + begin + '\n' + text.slice(from, at2) + tail + text.slice(at2);
  const head = from + prefix.length + begin.length;
  return { text: out, point: bare ? head : head + 1 + (bol ? indent.length : 0) };
}
