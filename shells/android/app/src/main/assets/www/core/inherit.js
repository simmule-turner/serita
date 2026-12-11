// How tags are inherited: org-use-tag-inheritance (t, nil, a list of tags or a regexp) and org-tags-exclude-from-inheritance.
// Written from the Org manual and results recorded from Emacs 30.1 (oracle v0.1.111 x4-taginh-*); no Emacs or Org source was read.

import { emacsRegexp } from './regexp.js';

let use = 'all'; // 'all', 'none', { list: [...] } or { regexp: RegExp }
let exclude = [];

let source = () => ['', ''];
let last = null;
/** Where the settings come from: a function that gives [org-use-tag-inheritance, org-tags-exclude-from-inheritance] as setting texts. */
export function tagInheritanceFrom(fn) { source = fn; last = null; }

/** The setting texts: `t`, `nil`, tags separated by spaces, or a regexp in double quotes; and the excluded tags separated by spaces. */
export function setTagInheritance(useText, excludeText) {
  const u = (useText ?? '').trim();
  use = u === '' || u === 't' ? 'all' : u === 'nil' ? 'none' : u.startsWith('"') ? { regexp: emacsRegexp(JSON.parse(u), false) } : { list: u.split(/\s+/) };
  exclude = (excludeText ?? '').trim().split(/\s+/).filter(Boolean);
}

const allowed = (tag) => {
  const now = source();
  if (!last || last[0] !== now[0] || last[1] !== now[1]) { setTagInheritance(now[0], now[1]); last = now; }
  return allowedNow(tag);
};
const allowedNow = (tag) => !exclude.includes(tag) && (use === 'all' || (use !== 'none' && (use.list ? use.list.includes(tag) : (use.regexp.lastIndex = 0, use.regexp.test(tag)))));

/** The tags a heading carries: the ones it inherits from the headings above (outermost first), then its own. */
export function tagsOf(h) {
  const own = h.tags ?? [];
  const up = [];
  for (let x = h.parent; x; x = x.parent) up.unshift(x);
  const out = [];
  for (const t of h.fileTags ?? []) if (!out.includes(t) && !own.includes(t) && allowed(t)) out.push(t);
  for (const x of up) for (const t of x.tags ?? []) if (!out.includes(t) && !own.includes(t) && allowed(t)) out.push(t);
  return [...out, ...own];
}
