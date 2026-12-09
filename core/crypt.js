// org-crypt: the text side of org-encrypt-entry and org-decrypt-entry.  An encrypted entry keeps its
// heading, planning line and property drawer; the rest of the subtree (children included) is replaced by
// one armored OpenPGP message.  Blank lines at the end of the subtree stay where they are.

import { analyze } from './outline.js';
import { splitLines } from './parse.js';
import { drawerOf } from './properties.js';

export const CRYPT_TAG = 'crypt';
const BEGIN = '-----BEGIN PGP MESSAGE-----';
const END = '-----END PGP MESSAGE-----';
const BLANK = /^[ \t]*$/;

const join = (lines) => lines.map((l) => l.text + l.eol).join('');

/** The line after the planning line and the property drawer: org-end-of-meta-data. */
function metaEnd(lines, h) {
  const d = drawerOf(lines, h);
  return d.begin === null ? d.at : d.end + 1;
}

function locate(text, line) {
  const a = analyze(text);
  const h = a.heads.find((x) => x.line === line);
  if (!h) throw new Error('Not at a heading');
  const lines = splitLines(text);
  const start = Math.min(metaEnd(lines, h), h.end);
  return { a, h, lines, start };
}

/** org-at-encrypted-entry-p for the heading at `line`. */
export function isEncrypted(text, line) {
  const { lines, start } = locate(text, line);
  return start < lines.length && lines[start].text.startsWith(BEGIN);
}

/** The text org-encrypt-entry encrypts for the heading at `line`, or null when the entry is already encrypted. */
export function plainOf(text, line) {
  const { h, lines, start } = locate(text, line);
  if (start < lines.length && lines[start].text.startsWith(BEGIN)) return null;
  let end = h.end;
  while (end > start && BLANK.test(lines[end - 1].text)) end--;
  return { plain: join(lines.slice(start, end)), start, end };
}

/** Replaces the entry's body by the armored message `armored`. */
export function withEncrypted(text, line, armored) {
  const { lines } = locate(text, line);
  const r = plainOf(text, line);
  const before = lines.slice(0, r.start);
  if (before.length && before[before.length - 1].eol === '') before[before.length - 1] = { ...before[before.length - 1], eol: '\n' };
  return join(before) + armored + join(lines.slice(r.end));
}

/** The armored message of the entry at `line`, or null when the entry is not encrypted. */
export function armoredOf(text, line) {
  const { h, lines, start } = locate(text, line);
  if (!(start < lines.length && lines[start].text.startsWith(BEGIN))) return null;
  let end = start;
  while (end < h.end && lines[end].text !== END) end++;
  if (end >= h.end) return null;
  return { armored: join(lines.slice(start, end + 1)).replace(/\r\n/g, '\n').replace(/\n?$/, '\n'), start, end: end + 1 };
}

/** Replaces the armored message of the entry at `line` by `plain`. */
export function withDecrypted(text, line, plain) {
  const { lines } = locate(text, line);
  const r = armoredOf(text, line);
  return join(lines.slice(0, r.start)) + plain + join(lines.slice(r.end));
}

/** The headings org-encrypt-entries and org-decrypt-entries act on: tagged :crypt: directly (the tag is not inherited),
 *  outermost first and without those inside another one that is being encrypted. */
export function cryptHeadings(text, { encrypted }) {
  const a = analyze(text);
  const out = [];
  let skipTo = -1;
  for (const h of a.heads) {
    if (h.line < skipTo) continue;
    if (!h.tags.includes(CRYPT_TAG)) continue;
    if (isEncrypted(text, h.line) !== encrypted) continue;
    out.push(h.line);
    if (!encrypted) skipTo = h.end;
  }
  return out;
}
