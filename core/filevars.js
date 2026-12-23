// File-local variables of an Org file, as Emacs reads them: the first line (`# -*- buffer-read-only: t; -*-`, or the second after a #! line)
// and a `Local Variables:` block in the last 3000 characters. Only the variables Serita acts on are returned.
// Written from the Emacs manual's description of file variables; no code from Emacs.

import { lastText } from './memo.js';

const VARIABLES = new Set(['buffer-read-only', 'truncate-lines']);

/** `t` and `nil` as Lisp values; anything else is left out. */
const lisp = (v) => (v === 't' ? true : v === 'nil' ? false : undefined);

/** The `name: value` pairs of a `-*- … -*-` line; a lone word is a mode name and gives no pair. */
function pairsOfLine(line) {
  const m = /-\*-(.*?)-\*-/.exec(line);
  if (!m) return [];
  return m[1].split(';').map((s) => /^\s*([^:\s]+)\s*:\s*(.*?)\s*$/.exec(s)).filter(Boolean).map((x) => [x[1], x[2]]);
}

/** The pairs of a `Local Variables:` block: each line has the same prefix, and `End:` closes it. */
function pairsOfBlock(text) {
  const tail = text.slice(-3000);
  const at = tail.lastIndexOf('Local Variables:');
  if (at < 0) return [];
  const lineStart = tail.lastIndexOf('\n', at) + 1;
  const prefix = tail.slice(lineStart, at);
  const out = [];
  for (const line of tail.slice(at).split('\n').slice(1)) {
    if (!line.startsWith(prefix)) break;
    const body = line.slice(prefix.length).replace(/\s+$/, '');
    if (/^End:/.test(body)) break;
    const m = /^([^:\s]+):\s*(.*)$/.exec(body);
    if (m) out.push([m[1], m[2]]);
  }
  return out;
}

/** @returns {{ 'buffer-read-only'?: boolean, 'truncate-lines'?: boolean }} the variables the file sets; the block comes after the first line, so it wins */
export function fileVariables(text) {
  const lines = text.split('\n', 2);
  const first = lines[0].startsWith('#!') ? lines[1] ?? '' : lines[0];
  const out = {};
  for (const [k, v] of [...pairsOfLine(first), ...pairsOfBlock(text)]) {
    if (!VARIABLES.has(k)) continue;
    const value = lisp(v);
    if (value !== undefined) out[k] = value;
  }
  return out;
}

/** Whether the file asks to be opened read-only. */
export const fileReadOnly = (text) => fileVariables(text)['buffer-read-only'] === true;

/** Whether the file itself says how its long lines are drawn: true cuts them, false wraps them, undefined when it says nothing. */
export const fileTruncates = lastText(function fileTruncates(text) { return fileVariables(text)['truncate-lines']; });
