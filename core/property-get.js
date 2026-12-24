// Reading a property the way org-entry-get does: the entry's own drawer with its NAME+ lines, and by inheritance the headings above, the drawer
// before the first heading and the #+PROPERTY: lines. Written from the Org manual and results recorded from Emacs 30.1 (conformance 0.1.244 pr-*);
// no Emacs or Org source was read.

import { splitLines } from './parse.js';
import { analyze } from './outline.js';
import { settingsText } from './setupfile.js';
import { emacsRegexp } from './regexp.js';
import { propertiesOf, fileDrawerOf, pairsIn } from './properties.js';

let source = () => '';
let known = null;
/** Where org-use-property-inheritance comes from: a function giving its text: nil (or nothing), t, names separated by spaces, or a regexp in double quotes. */
export function propertyInheritanceFrom(fn) { source = fn; known = null; }

/** Whether searches and other readers that inherit by choice look above an entry for this property. */
export function inheritsProperty(name) {
  const text = (source() ?? '').trim();
  if (known?.text !== text) {
    const re = text.startsWith('"') ? emacsRegexp(JSON.parse(text), true) : null;
    const list = text.split(/\s+/).map((w) => w.toUpperCase());
    known = { text, test: text === '' || text === 'nil' ? () => false : text === 't' ? () => true : re ? (n) => { re.lastIndex = 0; return re.test(n); } : (n) => list.includes(n.toUpperCase()) };
  }
  return known.test(name);
}

/** What some name and value pairs say about a property: its value, or undefined when only NAME+ lines (or none) are there, and what those add. */
function read(pairs, key) {
  let base; const more = [];
  for (const [n, v] of pairs) { const N = n.toUpperCase(); if (N === key) base = v; else if (N === `${key}+`) more.push(v); }
  return { base, more };
}
/** The pairs of the #+PROPERTY: lines, setup files included. */
const keywordPairs = (text) => [...settingsText(text).matchAll(/^[ \t]*#\+PROPERTY:[ \t]+(\S+)[ \t]*(.*?)[ \t]*$/gim)].map((m) => [m[1], m[2]]);

/**
 * The value of a property of the entry `h`, or of the file when `h` is null; null when it has none.
 * @param {string} text
 * @param {any} h a heading of the text's outline, or null for the text before the first heading
 * @param {string} name
 * @param {boolean | 'selective'} inherit true looks above, 'selective' does when org-use-property-inheritance names the property
 */
export function propertyValue(text, h, name, inherit = false, lines = splitLines(text)) {
  const key = name.toUpperCase();
  const above = inherit === 'selective' ? inheritsProperty(name) : inherit;
  const file = () => { const d = fileDrawerOf(lines); return d.begin === null ? [] : pairsIn(lines, d); };
  let added = [];
  const places = [];
  for (let x = h; x; x = above ? x.parent : null) places.push(() => propertiesOf(text, x.line, lines));
  if (!h || above) places.push(file);
  if (above) places.push(() => keywordPairs(text));
  for (const pairs of places) {
    const { base, more } = read(pairs(), key);
    added = [...more, ...added];
    if (base !== undefined) return [base, ...added].join(' ');
  }
  return added.length ? added.join(' ') : null;
}

/** The words of a NAME_ALL value: "a b" is one word, and :ETC (which allows other values too) is not a value. */
export const allowedWords = (value) => [...String(value).matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]).filter((w) => w !== ':ETC');

/** The values NAME_ALL allows for a property of an entry; NAME_ALL is always looked for above the entry too. */
export function valuesFor(text, line, name) {
  const h = line === null ? null : analyze(text).heads.find((x) => x.line === line);
  const all = propertyValue(text, h ?? null, `${name}_ALL`, true);
  return all === null ? [] : allowedWords(all);
}
