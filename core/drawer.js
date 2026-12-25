// C-c C-x d (org-insert-drawer): a drawer at the cursor, or around a region. No DOM here.
// Written from the Org manual's description and from observed Emacs results (conformance 0.1.259 drawer, drawer-region).

/** Puts :NAME: and :END: at `from`, or around `from` to `to`; the cursor goes to the empty line inside, or to the end of what was wrapped. */
export function insertDrawer(text, name, from, to = null) {
  const bol = (p) => p === 0 || text[p - 1] === '\n';
  if (to === null) {
    const lead = `${bol(from) ? '' : '\n'}:${name}:\n`;
    return { text: `${text.slice(0, from)}${lead}\n:END:\n${text.slice(from)}`, pos: from + lead.length };
  }
  const start = text.lastIndexOf('\n', from - 1) + 1;
  if (/^\*+ /m.test(text.slice(start, to))) return { error: 'Drawers cannot contain headlines' };
  const lead = `:${name}:\n`;
  let end = to;
  while (end > start && /\s/.test(text[end - 1])) end--; // the blanks before the end stay outside
  const rest = text.slice(end);
  return { text: `${text.slice(0, start)}${lead}${text.slice(start, end)}\n:END:${rest.startsWith('\n') ? '' : '\n'}${rest}`, pos: end + lead.length };
}
