// org-tempo: `<s` and the other template keys, expanded by TAB at the start of a line (results of run 0.1.189, Emacs 30.1, Org 9.7.11; no source read).
import { STRUCTURE_TEMPLATES } from './headmotion.js';
import { info } from './lists.js';

/** The keyword templates of org-tempo-keywords-alist: key, keyword. */
export const TEMPO_KEYWORDS = [['A', 'ascii'], ['H', 'html'], ['I', 'include'], ['L', 'latex'], ['i', 'index']];

/** True when the line `line` of `lines`, typed with `indent` spaces, continues a list item above it. */
function inList(lines, line, indent) {
  for (let i = line - 1; i >= 0; i--) {
    const t = lines[i];
    if (/^\*+ /.test(t)) return false;
    if (t.trim() === '') continue;
    const li = info(t);
    if (li) { if (li.indent < indent) return true; continue; }
    if (/^[ \t]*/.exec(t)[0].length < indent) return false;
  }
  return false;
}

/** True when `pos` is inside a source block that is still open. */
function inSource(text, pos) {
  let open = false;
  for (const l of text.slice(0, pos).split('\n').slice(0, -1)) {
    if (/^[ \t]*#\+begin_src(?:\s|$)/i.test(l)) open = true;
    else if (/^[ \t]*#\+end_src\s*$/i.test(l)) open = false;
  }
  return open;
}

/**
 * What TAB does when the text before `pos` on its line is only blanks and `<key`. Returns null when it expands nothing (the key is unknown, the
 * line holds other text, or `pos` is inside a source block), `{ ask }` when the template needs a file name first (`<I`; pass it as `file`), or
 * the new text and point. A block gets an empty line between #+begin_ and #+end_; src and export leave the point after "src " so the language
 * can be typed. The block keeps the indentation typed when it continues a list item and goes to the margin elsewhere.
 * @returns {null | { ask: string } | { text: string, point: number }}
 */
export function expandTemplate(text, pos, { file } = {}) {
  const ls = text.lastIndexOf('\n', pos - 1) + 1;
  const m = /^([ \t]*)<(\S)$/.exec(text.slice(ls, pos));
  if (!m) return null;
  const key = m[2];
  const block = STRUCTURE_TEMPLATES.find(([k]) => k === key);
  const word = TEMPO_KEYWORDS.find(([k]) => k === key);
  if (!block && !word) return null;
  if (inSource(text, pos)) return null;
  const lineNo = text.slice(0, ls).split('\n').length - 1;
  const pad = inList(text.split('\n'), lineNo, m[1].length) ? m[1] : '';
  const head = text.slice(0, ls);
  const tail = text.slice(pos);
  if (block) {
    const type = block[1];
    const bare = type === 'src' || type === 'export';
    const begin = `${pad}#+begin_${type}${bare ? ' ' : ''}`;
    const out = `${head}${begin}\n\n${pad}#+end_${type.split(' ')[0]}${tail}`;
    return { text: out, point: bare ? head.length + begin.length : head.length + begin.length + 1 };
  }
  if (word[1] === 'include') {
    if (file === undefined) return { ask: 'Include file: ' };
    const line = `${pad}#+include: "${file}" `;
    return { text: head + line + tail, point: head.length + line.length };
  }
  const line = `${pad}#+${word[1]}: `;
  return { text: head + line + tail, point: head.length + line.length };
}
