// What a calendar or an address book gets from Org files: the pieces to send, and which to send or delete.
// A CalDAV or CardDAV collection holds one object per resource, so the iCalendar and vCard exports are split into objects, each named
// serita-<hash>.ics or .vcf. Only resources with that prefix are ever replaced or deleted. No code from any other program.

import { fold } from './export-ics.js';

export const PREFIX = 'serita-';

/** A short stable name from a text: two FNV-1a passes of 32 bits, as 16 hex digits. */
export function hash(text) {
  let a = 0x811c9dc5; let b = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 0x01000193) >>> 0;
    b = Math.imul(b ^ text.charCodeAt(i), 0x811c9dc5) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

const unfold = (s) => s.replace(/\r?\n[ \t]/g, '');

/** The events and tasks of an iCalendar text, each as a calendar of its own: [{ name, text }]. */
export function calendarObjects(ics) {
  const lines = ics.split(/\r?\n/).filter((l) => l !== '');
  const first = lines.findIndex((l) => /^BEGIN:(VEVENT|VTODO)$/.test(l));
  if (first < 0) return [];
  const head = lines.slice(0, first);
  const out = [];
  for (let i = first; i < lines.length; i++) {
    const m = /^BEGIN:(VEVENT|VTODO)$/.exec(lines[i]);
    if (!m) continue;
    let j = i;
    while (j < lines.length && lines[j] !== `END:${m[1]}`) j++;
    const part = lines.slice(i, j + 1);
    const uid = /^UID:(.*)$/m.exec(unfold(part.join('\n')))?.[1] ?? part.join('\n');
    out.push({ name: `${PREFIX}${hash(uid)}.ics`, text: `${[...head, ...part, 'END:VCALENDAR'].join('\r\n')}\r\n` });
    i = j;
  }
  return out;
}

/** The cards of a vCard text: [{ name, text }], named from the UID, or the formatted name when there is none. A card with no UID gets one made from that
 * name, because a CardDAV server may refuse an object without it (Radicale does). */
export function cardObjects(vcf) {
  const out = [];
  for (const m of vcf.matchAll(/BEGIN:VCARD\r?\n[\s\S]*?END:VCARD/g)) {
    let text = m[0].replace(/\r?\n/g, '\r\n');
    const flat = unfold(text);
    const uid = /^UID:(.*)$/m.exec(flat)?.[1];
    const key = uid ?? /^FN:(.*)$/m.exec(flat)?.[1] ?? flat;
    if (uid === undefined) text = text.replace(/^VERSION:.*\r\n/m, `$&UID:${hash(key)}@serita\r\n`); // after VERSION, which vCard 4.0 wants first
    // An ADR has seven fields (post box, extended address, street, city, region, post code, country); a card with fewer, such as an address written as one block of text, is given the empty ones, which is the form servers have accepted.
    text = text.split(/\r\n(?![ \t])/).map((l) => {
      const u = l.replace(/\r\n[ \t]/g, '');
      const colon = /^ADR(?:;(?:[^:;"]|"[^"]*")*)*:/i.exec(u)?.[0].length ?? -1; // after the parameters, which may hold a quoted LABEL with colons
      if (colon < 0) return l;
      let fields = 1;
      for (let i = colon; i < u.length; i++) { if (u[i] === '\\') i++; else if (u[i] === ';') fields++; }
      return fields >= 7 ? l : fold(u + ';'.repeat(7 - fields));
    }).join('\r\n');
    // In vCard 3.0 and 2.1 a PHOTO is binary unless it says it is a URL (VALUE=uri, VALUE=url); a strict server reads the web address as encoded data and refuses the card.
    const version = /^VERSION:(.*)$/m.exec(flat)?.[1]?.trim();
    if (version === '3.0' || version === '2.1') text = text.replace(/^PHOTO:(https?:)/gim, `PHOTO;VALUE=${version === '3.0' ? 'uri' : 'url'}:$1`);
    out.push({ name: `${PREFIX}${hash(key)}.vcf`, text: `${text}\r\n` });
  }
  return out;
}

/**
 * What to do to bring a collection to `desired` ([{ name, text }]): `put` the objects that are new, changed since the last sync (by the
 * `manifest` of name to hash) or missing from the server, and `remove` the objects of ours (the prefix) the server has that are no longer wanted.
 * Two objects with one name keep the last.
 * @param {{ name: string, text: string }[]} desired
 * @param {Iterable<string>} onServer names of the resources in the collection
 * @param {Record<string, string>} manifest
 */
export function plan(desired, onServer, manifest) {
  const want = new Map(desired.map((d) => [d.name, d]));
  const have = new Set(onServer);
  const put = [];
  const next = {};
  for (const [name, d] of want) {
    const h = hash(d.text);
    next[name] = h;
    if (!have.has(name) || manifest[name] !== h) put.push(d);
  }
  const remove = [...have].filter((n) => n.startsWith(PREFIX) && !want.has(n));
  return { put, remove, manifest: next };
}
