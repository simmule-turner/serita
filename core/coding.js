// The encoding of a file: what its bytes say as text, and the same bytes back again.
// Written from the Emacs manual (Recognize Coding, Text Coding, Specify Coding) and the Encoding Standard; no Emacs source was read.
// UTF-8 is tried first. A file that is not UTF-8 is read as UTF-16 when it starts with that mark, else as Latin-1, or as Windows-1252 when it has bytes that Latin-1 has no letters for.
// Line endings are part of it, as in Emacs: Windows (-dos) and old Mac (-mac) endings show as plain line ends and are written back. In a file that mixes them the text cannot hold a
// carriage return (the browser's text area drops it), so it shows as ␍ where Emacs shows ^M, and is written back too (-cr).
// Whatever is chosen, writing the text again gives the same bytes; a reading that would not is not used.

import { parseName } from './names.js';

export const CODINGS = Object.freeze({ 'utf-8': 'UTF-8', 'utf-8-bom': 'UTF-8 with a byte order mark', 'latin-1': 'Latin-1', 'windows-1252': 'Windows-1252', 'utf-16le': 'UTF-16', 'utf-16be': 'UTF-16' });

const MARK = '\u240d'; // ␍
/** A coding as its two parts: the encoding, and the line endings (dos, mac, cr or nothing). */
export const partsOf = (coding) => { const m = /^(.*?)(?:-(dos|mac|cr))?$/.exec(coding ?? 'utf-8'); return { charset: m[1], eol: m[2] ?? null }; };
export const codingName = (coding) => CODINGS[partsOf(coding).charset];
/** The text with plain line ends, and which kind it had. */
function readEnds(text) {
  if (!text.includes('\r')) return { text, eol: null };
  const count = (re) => (text.match(re) ?? []).length;
  const cr = count(/\r/g), lf = count(/\n/g), both = count(/\r\n/g);
  if (both === lf && both === cr) return { text: text.replace(/\r\n/g, '\n'), eol: 'dos' };
  if (lf === 0) return { text: text.replace(/\r/g, '\n'), eol: 'mac' };
  return text.includes(MARK) ? { text, eol: null } : { text: text.replace(/\r/g, MARK), eol: 'cr' };
}
const writeEnds = (text, eol) => (eol === 'dos' ? text.replace(/\r?\n/g, '\r\n') : eol === 'mac' ? text.replace(/\n/g, '\r') : eol === 'cr' ? text.replaceAll(MARK, '\r') : text);
/** What a text read as `charset` is in the app: { text }, with `coding` when it is not plain UTF-8 with plain line ends. */
export function decodeText(raw, charset = 'utf-8') {
  const { text, eol } = readEnds(raw);
  const coding = eol ? `${charset}-${eol}` : charset;
  return coding === 'utf-8' ? { text } : { text, coding };
}

/** Thrown when a text has characters that its encoding does not. */
export class CodingError extends Error {
  constructor(coding, chars) { super(`${codingName(coding)} has no ${chars.slice(0, 5).join(' ')}`); this.name = 'CodingError'; this.coding = coding; this.chars = chars; }
}

/** The characters Windows-1252 has at 128 to 159, by code. */
const windows = new TextDecoder('windows-1252').decode(Uint8Array.from({ length: 32 }, (_, i) => 128 + i));
const windowsCode = new Map([...windows].map((c, i) => [c, 128 + i]));
const codeIn = (c, coding) => {
  const n = c.codePointAt(0);
  if (coding === 'windows-1252' && windowsCode.has(c)) return windowsCode.get(c);
  return n < (coding === 'windows-1252' ? 128 : 256) || (n >= 160 && n < 256) ? n : -1;
};

/** The characters of `text` that `coding` cannot write, each once. No coding is UTF-8, which writes all. */
export function unwritable(text, coding) {
  const { charset, eol } = partsOf(coding);
  if (charset !== 'latin-1' && charset !== 'windows-1252') return [];
  const out = new Set();
  for (const c of writeEnds(text, eol)) if (codeIn(c, charset) < 0) out.add(c);
  return [...out];
}

/** The bytes of `text`. Throws CodingError when the coding has no such character. */
export function encodeText(shown, whole) {
  const { charset: coding, eol } = partsOf(whole);
  const text = writeEnds(shown, eol);
  if (coding === 'utf-8') return new TextEncoder().encode(text);
  if (coding === 'utf-8-bom') { const b = new TextEncoder().encode(text); const out = new Uint8Array(b.length + 3); out.set([0xef, 0xbb, 0xbf]); out.set(b, 3); return out; }
  if (coding === 'utf-16le' || coding === 'utf-16be') {
    const out = new Uint8Array(2 * text.length + 2); const v = new DataView(out.buffer);
    v.setUint16(0, 0xfeff, coding === 'utf-16le');
    for (let i = 0; i < text.length; i++) v.setUint16(2 * i + 2, text.charCodeAt(i), coding === 'utf-16le');
    return out;
  }
  if (!Object.hasOwn(CODINGS, coding)) throw new Error(`Unknown encoding ${coding}`);
  const bad = unwritable(text, coding);
  if (bad.length) throw new CodingError(coding, bad);
  const out = new Uint8Array(text.length); // every character here is one unit
  for (let i = 0; i < text.length; i++) out[i] = codeIn(text[i], coding);
  return out;
}

const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

/** The text of a file: { text }, with `coding` when it is not plain UTF-8. */
export function decodeBytes(bytes) {
  try {
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    return text.startsWith('\ufeff') ? decodeText(text.slice(1), 'utf-8-bom') : decodeText(text);
  } catch { /* not UTF-8 */ }
  const wide = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : null;
  if (wide && bytes.length % 2 === 0) {
    const text = new TextDecoder(wide).decode(bytes);
    if (same(encodeText(text, wide), bytes)) return decodeText(text, wide);
  }
  if (bytes.some((b) => b >= 128 && b < 160)) return decodeText(new TextDecoder('windows-1252').decode(bytes), 'windows-1252');
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return decodeText(text, 'latin-1');
}

/**
 * Storage that remembers the encoding each file was read in and writes it back in the same one, as Emacs does. A text with characters that the encoding lacks is written as UTF-8 when `ask` says yes.
 * `kept` holds the encodings by file name ({ get, set }), so that they outlast a restart.
 */
export function withCoding(base, { kept, ask }) {
  return {
    ...base,
    async read(name, opts) {
      const r = await base.read(name, opts);
      if (r) kept.set(name, r.coding ?? null);
      return r;
    },
    /** `from` names the file the text was read from, when it is saved under another name: its encoding goes along. */
    async write(name, text, { from, ...opts } = {}) {
      let coding = kept.get(from ?? name) ?? undefined;
      const bad = unwritable(text, coding);
      if (bad.length) {
        if (!(await ask({ name, coding: codingName(coding), chars: bad }))) throw new CodingCanceled('Not saved');
        const { eol } = partsOf(coding); coding = eol ? `utf-8-${eol}` : undefined; // the line endings stay
      }
      const r = await base.write(name, text, { ...opts, ...(coding ? { coding } : {}) });
      if (r.ok) kept.set(name, coding ?? null);
      return r;
    },
    /** The bytes stay, so the encoding goes with the name; app storage keeps text and has none. */
    async move(name, to, opts) {
      const r = await base.move(name, to, opts);
      if (r.ok) { kept.set(to, parseName(to).provider === 'local' ? null : kept.get(name) ?? null); kept.set(name, null); }
      return r;
    },
  };
}
export class CodingCanceled extends Error {}
