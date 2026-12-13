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

/** The line after the planning line, the property drawer and a :LOGBOOK: drawer (Emacs 30.1, 0.1.177). */
function metaEnd(lines, h) {
  const d = drawerOf(lines, h);
  let at = d.begin === null ? d.at : d.end + 1;
  if (at < h.end && /^[ \t]*:LOGBOOK:[ \t]*$/i.test(lines[at].text)) {
    let end = at + 1;
    while (end < h.end && !/^[ \t]*:END:[ \t]*$/i.test(lines[end].text)) end++;
    if (end < h.end) return end + 1;
  }
  while (at < h.end && /^[ \t]*CLOCK:/.test(lines[at].text)) at++; // a CLOCK line outside a drawer stays in the clear too
  return at;
}
function locate(text, line) {
  const a = analyze(text);
  const h = a.heads.find((x) => x.line === line);
  if (!h) throw new Error('Not at a heading');
  const lines = splitLines(text);
  const meta = Math.min(metaEnd(lines, h), h.end);
  let start = meta;
  while (start < h.end && BLANK.test(lines[start].text)) start++; // blank lines before the text stay outside (Emacs 30.1, 0.1.151)
  return { a, h, lines, start, meta };
}

/** org-at-encrypted-entry-p for the heading at `line`. */
export function isEncrypted(text, line) {
  const { lines, start } = locate(text, line);
  return start < lines.length && lines[start].text.startsWith(BEGIN);
}

/** The text org-encrypt-entry encrypts for the heading at `line`, or null when the entry is already encrypted. */
export function plainOf(text, line) {
  const { h, lines, start, meta } = locate(text, line);
  if (start < lines.length && lines[start].text.startsWith(BEGIN)) return null;
  if (start === h.end) return { plain: join(lines.slice(meta, h.end)), start: meta, end: h.end }; // a body of only blank lines is encrypted whole (Emacs 30.1, 0.1.149)
  let end = h.end;
  while (end > start && BLANK.test(lines[end - 1].text)) end--;
  return { plain: join(lines.slice(start, end)), start, end };
}

/** Replaces the entry's body by the armored message `armored`. */
export function withEncrypted(text, line, armored) {
  const { lines } = locate(text, line);
  const r = plainOf(text, line);
  const before = lines.slice(0, r.start);
  if (before.length && before[before.length - 1].eol === '') before[before.length - 1] = { ...before[before.length - 1], eol: '\n' }; // a heading at the end of the buffer gets its line break, so the block starts a line and org-decrypt-entry finds it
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

/**
 * `text` with the entries that were decrypted in this session put back as they were encrypted, so that a copy kept for a restart holds no decrypted text.
 * Each record is the heading line as it was and the armored message that came out of it; an entry whose heading changed since cannot be matched and is kept as it is.
 * @param {string} text
 * @param {{ head: string, armored: string }[]} records
 */
export function withoutDecrypted(text, records) {
  let out = text;
  for (const r of records) {
    const lines = out.split('\n');
    for (const l of cryptHeadings(out, { encrypted: false })) {
      if (lines[l] !== r.head) continue;
      out = withEncrypted(out, l, r.armored);
      break;
    }
  }
  return out;
}
