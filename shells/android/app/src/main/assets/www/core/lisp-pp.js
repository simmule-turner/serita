// pp and pp-to-string: a Lisp value printed on one line when it fits, otherwise filled to 70 columns with the continuation lines
// indented as the Lisp indenter does. The columns follow the Emacs 30.1 oracle (conformance v0.1.129: x24-pp-*); no Emacs source was read.

import { indentOf, SPECIAL } from './lisp-indent.js';

const FILL = 70;
const isList = (s) => /^[([]/.test(s) && s.length > 1;

/** The elements of the text between a list's brackets: split at the spaces outside strings and nested brackets. */
function elements(s) {
  const out = [];
  let depth = 0; let start = 0; let inStr = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inStr) { if (c === '\\') i++; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (c === ' ' && depth === 0) { out.push(s.slice(start, i)); start = i + 1; }
  }
  out.push(s.slice(start));
  return out;
}

/**
 * Writes the printed list `s` into `acc` (the lines so far; the last one is where it starts). An element that fits on the line goes
 * there, one that does not starts a new line, and one too long for a line is filled in turn. The brackets that close the lists
 * around an element do not count toward the 70 columns.
 */
function fill(s, acc) {
  acc[acc.length - 1] += s[0];
  const parts = elements(s.slice(1, -1));
  // a special form that does not fit on a line puts its body on the line after the distinguished arguments
  const n = SPECIAL[parts[0]];
  const bodyAt = s[0] === '(' && typeof n === 'number' ? n + 1 : typeof n === 'string' ? 3 : -1;
  parts.forEach((p, i) => {
    if (i > 0 && i !== bodyAt && width(acc[acc.length - 1]) + 1 + width(p) <= FILL) { acc[acc.length - 1] += ` ${p}`; return; }
    if (i > 0) {
      acc.push('');
      const as = acc.map((l) => l.replace(/^\t+/, (t) => ' '.repeat(8 * t.length))).map((l) => (s[0] === '[' ? l.replace(/^( *)\[/, '$1(') : l)); // a vector's continuation lines up as a list's do
      const n = indentOf(`${as.join('\n')}${p}`, acc.length - 1) ?? 0;
      acc[acc.length - 1] = '\t'.repeat(Math.floor(n / 8)) + ' '.repeat(n % 8);
    }
    if (isList(p) && width(acc[acc.length - 1]) + width(p) > FILL) fill(p, acc);
    else acc[acc.length - 1] += p;
  });
  acc[acc.length - 1] += s.at(-1);
}

/** Display width of a line: a tab goes to the next multiple of 8. */
const width = (l) => { let w = 0; for (const c of l) w = c === '\t' ? (Math.floor(w / 8) + 1) * 8 : w + 1; return w; };

/** The text pp gives for a value whose one-line print is `one`: with a final line break. */
export function pretty(text) {
  const one = text.replace(/\n/g, '\\n').replace(/\f/g, '\\f'); // a line break inside a string is printed as its escape
  if (one.length <= FILL || !isList(one)) return `${one}\n`;
  const acc = [''];
  fill(one, acc);
  return `${acc.join('\n')}\n`;
}
