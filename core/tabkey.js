// What TAB does on a line that is not a headline or a list item (org-cycle outside them).
// org-cycle-emulate-tab says whether TAB indents there (t), cycles the section (nil), or indents only in the blanks that begin a line (whitestart);
// tab-always-indent says whether the indenting is a real indentation (t, complete) or a TAB character (nil).
import { tab } from './indentline.js';

/**
 * @returns {{text:string,pos:number}|{cycle:true}} the new text and point, or `cycle` when the section should be cycled instead
 */
export function tabKey(text, pos, { emulate = 't', always = 't', adapt = 'nil' } = {}) {
  const ls = text.lastIndexOf('\n', pos - 1) + 1;
  const inWhite = /^[ \t]*$/.test(text.slice(ls, pos));
  if (emulate === 'nil' || (emulate === 'whitestart' && !inWhite)) return { cycle: true };
  if (always === 'nil') return { text: text.slice(0, pos) + '\t' + text.slice(pos), pos: pos + 1 };
  return tab(text, pos, { adapt }) ?? { text, pos };
}
