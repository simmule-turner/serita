// Tag groups: "#+TAGS: [ work : office meeting ]" makes work stand for office and meeting too when tags are matched (C-c C-x q turns that off and on).
// Written from the answers Emacs 30.1 gave in conformance 0.1.161; no Emacs source was read.

import { settingsText } from './setupfile.js';

/** Whether a tag that names a group also matches the tags in it (org-group-tags). */
export const tagGroupState = { on: true };

let memoText = null;
let memoGroups = [];
/**
 * The groups of a file's #+TAGS lines, in the order written: [[name, member, ...], ...]. A group is [ name : a b ] or { name : a b } with the colon; a list with no colon
 * is only a set of tags, and braces inside a group are not read. A key such as (w) after a tag is not part of its name.
 */
export function parseTagGroups(text) {
  text = settingsText(text);
  if (text === memoText) return memoGroups;
  const groups = [];
  for (const m of text.matchAll(/^[ \t]*#\+TAGS:(.*)$/gim)) {
    for (const g of m[1].matchAll(/([[{])\s*([^\s:\][{}]+(?:\([^)]*\))?)\s*:\s*([^\][{}]*?)\s*[\]}]/g)) {
      const clean = (s) => s.replace(/\([^)]*\)$/, '');
      groups.push([clean(g[2]), ...g[3].split(/\s+/).filter(Boolean).map(clean)]);
    }
  }
  memoText = text;
  memoGroups = groups;
  return groups;
}
/** A tag and, through the groups it names (and the groups those name), every tag it stands for. */
export function expandTag(groups, name) {
  const out = new Set([name]);
  for (let grew = true; grew;) {
    grew = false;
    for (const [head, ...members] of groups) {
      if (!out.has(head)) continue;
      for (const x of members) if (!out.has(x)) { out.add(x); grew = true; }
    }
  }
  return out;
}
