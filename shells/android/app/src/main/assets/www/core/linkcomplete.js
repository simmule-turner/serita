// Candidates for the link prompt of C-c C-l: link types, the stored links, and, after a prefix, headings (*), custom IDs (#) or file names (file:).
// Pure: the app says what the buffer holds and which files it knows. Emacs completes types, abbreviations and stored links here, and file names after file:;
// headings and custom IDs are Serita's addition, since a tap on a phone has no other way to see them.
import { LINK_TYPES } from './links.js';
import { propertiesOf } from './properties.js';

const lower = (s) => s.toLowerCase();
const has = (s, part) => lower(s).includes(lower(part));

/** Link types that can start a link typed by hand (not the file+ variants). */
export const TYPES = LINK_TYPES.filter((t) => !t.startsWith('file+')).sort();

/**
 * `input` is what is typed. `ctx`: { stored: [{ link, title }], heads: [{ title, line }], text, abbrevs: [names], files: [names] }.
 * Returns [{ label, value, hint? }]; choosing one puts its value in the field.
 */
export function linkCandidates(input, { stored = [], heads = [], text = '', abbrevs = [], files = [] } = {}) {
  if (input.startsWith('*')) {
    const q = input.slice(1);
    return heads.filter((h) => h.title && has(h.title, q)).map((h) => ({ label: `*${h.title}`, value: `*${h.title}`, hint: `line ${h.line + 1}` }));
  }
  if (input.startsWith('#')) {
    const q = input.slice(1);
    const ids = [];
    for (const h of heads) for (const [k, v] of propertiesOf(text, h.line)) if (k.toUpperCase() === 'CUSTOM_ID' && v && has(v, q)) ids.push({ label: `#${v}`, value: `#${v}`, hint: h.title });
    return ids;
  }
  const file = /^file:(.*)$/s.exec(input);
  if (file) {
    if (file[1].includes('::')) return [];
    return files.filter((f) => has(f, file[1]) && f !== file[1]).map((f) => ({ label: f, value: `file:${f}` }));
  }
  const keep = stored.filter((s) => input === '' || has(s.link, input) || (s.title && has(s.title, input)));
  const names = [...TYPES, ...abbrevs].map((t) => `${t}:`).filter((t) => lower(t).startsWith(lower(input)) && t !== input).sort();
  return [
    ...keep.map((s) => ({ label: s.link, value: s.link, hint: s.title ?? undefined })),
    ...names.map((t) => ({ label: t, value: t })),
  ];
}
