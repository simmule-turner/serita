// org-enforce-todo-dependencies and org-enforce-todo-checkbox-dependencies: what keeps a heading from reaching a done state, as the Agenda's t shows it in Emacs 30.1 (conformance 0.1.195 to 0.1.201).
import { analyze } from './outline.js';
import { propertiesOf } from './properties.js';
import { info } from './lists.js';

const prop = (text, line, name) => propertiesOf(text, line).find(([k]) => k.toUpperCase() === name)?.[1];
const on = (v) => v !== undefined && v !== '' && v !== 'nil';

/**
 * Why the heading at `line` may not be finished, as the text of Emacs's message, or null when nothing blocks it.
 * `todo` is org-enforce-todo-dependencies, `checkbox` org-enforce-todo-checkbox-dependencies.
 *  - An open keyword on any heading below it blocks it, and so does an earlier open sibling, or an open heading below one, when the parent has :ORDERED: (the first in document order is named).
 *  - With the checkbox setting, an unchecked box in the entry's own text blocks it.
 *  - :NOBLOCKING: on the heading lets it through.
 */
export function blockedBy(text, line, { todo = false, checkbox = false } = {}) {
  if (!todo && !checkbox) return null;
  const a = analyze(text);
  const h = a.heads.find((x) => x.line === line);
  if (!h || on(prop(text, line, 'NOBLOCKING'))) return null;
  const open = new Set(a.todo.open);
  const said = (x) => `"${x.todo} ${x.title}"`;
  if (todo) {
    const below = (x) => x.children.flatMap((c) => [c, ...below(c)]);
    const kid = below(h).find((c) => open.has(c.todo));
    if (kid) return said(kid);
    if (h.parent && on(prop(text, h.parent.line, 'ORDERED')) && open.has(h.todo)) {
      const before = h.parent.children.slice(0, h.parent.children.indexOf(h)).flatMap((c) => [c, ...below(c)]).find((c) => open.has(c.todo));
      if (before) return `"${'*'.repeat(before.level)} ${before.todo} ${before.title}"`;
    }
    // a heading under one that waits for an earlier open sibling waits too; Emacs names that sibling without its stars (0.1.201, one case)
    for (let p = h.parent; p?.parent; p = p.parent) {
      if (!on(prop(text, p.parent.line, 'ORDERED')) || !open.has(p.todo)) continue;
      const before = p.parent.children.slice(0, p.parent.children.indexOf(p)).flatMap((c) => [c, ...below(c)]).find((c) => open.has(c.todo));
      if (before) return said(before);
    }
  }
  if (checkbox) {
    const lines = text.split('\n');
    const to = h.children[0]?.line ?? h.end;
    for (let i = h.line + 1; i < to; i++) { const it = info(lines[i]); if (it && (it.box === ' ' || it.box === '-')) return 'contained checkboxes'; }
  }
  return null;
}

/** Whether an agenda entry is an open TODO entry that something blocks, which org-agenda-dim-blocked-tasks shows dimmed. */
export const isBlockedEntry = (files, e, rules) => !!e.todo && !e.done && e.file >= 0 && blockedBy(files[e.file].text, e.line, rules) !== null;
