// Contacts as vCard: export of the flat and the tree layout (the layouts org-vcard reads), and import of .vcf into either.
// Written from the behavior org-vcard showed in Emacs 30.1 (conformance probes vcard-probe and vcard-probe2) and the author's description
// (SPEC 13.6); no code from org-vcard. Where it differs on purpose: a single N: line (derived from the heading when absent), the properties in
// document order, the work and home phones, GEO, TZ and UID round-trip, X-* properties are kept, lines are folded at 75 octets, and a :RAW: property on a field heading is the value as it is.

/** One row per field: the flat property, the tree FIELDTYPE, the vCard property and its TYPE parameter. */
const FIELDS = [
  ['N', 'n', 'N'],
  ['EMAIL', 'email', 'EMAIL'], ['EMAIL_HOME', 'email-home', 'EMAIL', 'home'], ['EMAIL_WORK', 'email-work', 'EMAIL', 'work'],
  ['PHONE', 'phone', 'TEL'], ['CELL', 'cell', 'TEL', 'cell'], ['LANDLINE', 'landline', 'TEL', 'voice'],
  ['WORK_PHONE', 'phone-work', 'TEL', 'work'], ['HOME_PHONE', 'phone-home', 'TEL', 'home'], ['FAX', 'fax', 'TEL', 'fax'],
  ['ADDRESS', 'address', 'ADR'], ['ADDRESS_HOME', 'address-home', 'ADR', 'home'], ['ADDRESS_WORK', 'address-work', 'ADR', 'work'],
  ['ORG', 'org', 'ORG'], ['TITLE', 'job-title', 'TITLE'], ['ROLE', 'role', 'ROLE'], ['URL', 'url', 'URL'], ['CATEGORIES', 'categories', 'CATEGORIES'],
  ['NICKNAME', 'nickname', 'NICKNAME'], ['BIRTHDAY', 'birthday', 'BDAY'], ['ANNIVERSARY', 'anniversary', 'ANNIVERSARY'],
  ['NOTE', 'note', 'NOTE'], ['PHOTO', 'photo', 'PHOTO'], ['GEO', 'geo', 'GEO'], ['TZ', 'tz', 'TZ'], ['UID', 'uid', 'UID'],
];
const BY_FLAT = new Map(FIELDS.map((f) => [f[0], f]));
BY_FLAT.set('ADR', BY_FLAT.get('ADDRESS'));
// Names org-vcard's own import writes for the same fields; read on export, and written back under the names above.
BY_FLAT.set('ALIAS', BY_FLAT.get('NICKNAME'));
BY_FLAT.set('LANDLINE_WORK', BY_FLAT.get('WORK_PHONE'));
BY_FLAT.set('LANDLINE_HOME', BY_FLAT.get('HOME_PHONE'));
const BY_TYPE = new Map(FIELDS.map((f) => [f[2] + (f[3] ? `;${f[3]}` : ''), f]));
const BY_TREE = new Map(FIELDS.map((f) => [f[1], f]));
BY_TREE.set('alias', BY_TREE.get('nickname'));
BY_TREE.set('landline-work', BY_TREE.get('phone-work'));
BY_TREE.set('landline-home', BY_TREE.get('phone-home'));
BY_TREE.set('work-phone', BY_TREE.get('phone-work'));
BY_TREE.set('home-phone', BY_TREE.get('phone-home'));
BY_TREE.set('title', BY_TREE.get('job-title'));
export const VERSIONS = ['3.0', '4.0', '2.1'];

// ---- Org side -----------------------------------------------------------------------------------------------------------------

/** The headings of a text: level, title (without tags) and the properties in their order. */
function headings(text) {
  const lines = text.split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /^(\*+)[ \t]+(.*?)[ \t]*$/.exec(lines[i]);
    if (!m) continue;
    const props = [];
    let j = i + 1;
    if (/^[ \t]*:PROPERTIES:[ \t]*$/i.test(lines[j] ?? '')) {
      for (j = i + 2; j < lines.length && !/^[ \t]*:END:[ \t]*$/i.test(lines[j]); j++) {
        const p = /^[ \t]*:([^:\s]+):[ \t]*(.*?)[ \t]*$/.exec(lines[j]);
        if (p) props.push([p[1].toUpperCase(), p[2]]);
      }
      j++;
    }
    const body = [];
    for (; j < lines.length && !/^\*+[ \t]/.test(lines[j]); j++) body.push(lines[j]);
    out.push({ line: i, level: m[1].length, title: m[2].replace(/[ \t]+:[\w@#%:]+:$/, ''), tags: (/[ \t]+:([\w@#%:]+):$/.exec(m[2]) ?? [])[1]?.split(':').filter(Boolean) ?? [], props, body });
  }
  return out;
}
/** The lines of the first verse block of a heading's body (a leading comma on a line is Org's escape for * and #+), or null. */
function verseOf(h) {
  const a = h.body.findIndex((l) => /^[ \t]*#\+begin_verse\b/i.test(l));
  if (a < 0) return null;
  const b = h.body.findIndex((l, k) => k > a && /^[ \t]*#\+end_verse\b/i.test(l));
  return h.body.slice(a + 1, b < 0 ? undefined : b).map((l) => l.replace(/^,(?=[*]|#\+)/, ''));
}
/** Text escapes of a vCard value. */
const escapeText = (lines) => lines.join('\n').replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\n/g, '\\n');
const unescapeText = (v) => v.replace(/\\([nN,;\\])/g, (_, c) => (c === 'n' || c === 'N' ? '\n' : c));
/** Fields whose value is free text: commas, semicolons, backslashes and line breaks are escaped in the vCard and not in Org. */
const TEXTY = new Set(['NOTE', 'TITLE', 'ROLE', 'NICKNAME']);
const prop = (h, name) => h.props.find((p) => p[0] === name)?.[1];
export { FIELDS, BY_FLAT, BY_TREE, headings as orgHeadings, prop as headProp, verseOf };

/** Family;Given;;; from a name: "Ada Lovelace" and "Lovelace, Ada" both give Lovelace;Ada;;;. */
export function nameOf(title) {
  const c = /^([^,]+),\s*(.+)$/.exec(title);
  if (c) return `${c[1].trim()};${c[2].trim()};;;`;
  const w = title.trim().split(/\s+/);
  return w.length > 1 ? `${w[w.length - 1]};${w.slice(0, -1).join(' ')};;;` : `${w[0] ?? ''};;;;`;
}

// ---- vCard side ---------------------------------------------------------------------------------------------------------------

/** One content line for a version: 4.0 quotes the TYPE, 3.0 does not, 2.1 writes the type as a bare parameter. */
function line(name, type, value, version, extra = '') {
  let params = '';
  if (type) params = version === '2.1' ? `;${type.toUpperCase()}` : version === '4.0' ? `;TYPE="${type}"` : `;TYPE=${type}`;
  params += extra;
  // eslint-disable-next-line no-control-regex
  if (version === '2.1' && /[^\x00-\x7f]/.test(value)) params += ';CHARSET=UTF-8';
  return fold(`${name}${params}:${value}`);
}

/** Lines longer than 75 octets continue on the next line after a space. */
function fold(s) {
  const enc = new TextEncoder();
  if (enc.encode(s).length <= 75) return s;
  const out = [];
  let cur = '';
  let limit = 75;
  for (const ch of s) {
    if (enc.encode(cur + ch).length > limit) { out.push(cur); cur = ''; limit = 74; }
    cur += ch;
  }
  out.push(cur);
  return out.join('\r\n ');
}

function card(name, kind, fields, version) {
  const out = ['BEGIN:VCARD', `VERSION:${version}`, line('FN', null, name, version)];
  if (kind === 'org' && version === '4.0') out.push(line('KIND', null, 'org', version));
  const own = fields.find((f) => f[0] === 'N');
  out.push(line('N', null, own ? own[1] : kind === 'org' ? `${name};;;;` : nameOf(name), version));
  for (const [key, value, label] of fields) {
    if (key === 'N') continue;
    if (key.startsWith('X_')) { out.push(line(key.replace(/_/g, '-'), null, value, version)); continue; }
    const f = BY_FLAT.get(key) ?? BY_TREE.get(key.toLowerCase());
    if (!f) continue;
    if (f[2] === 'ANNIVERSARY' && version !== '4.0') out.push(line('X-ANNIVERSARY', null, value, version));
    else if (label && version === '4.0') out.push(line(f[2], f[3], value, version, `;LABEL="${label.join('\\n').replace(/"/g, "'")}"`)); // 4.0 keeps the formatted address in the LABEL parameter
    else {
      out.push(line(f[2], f[3], f[2] === 'ORG' ? value.replace(/(?<!\\),/g, '\\,') : value, version)); // a comma in an organization name is escaped, or a strict server reads it as a list and refuses the card
      if (label && version === '3.0') out.push(line('LABEL', f[3], escapeText(label), version)); // 3.0 has a LABEL line of its own; 2.1 has no way to write the line breaks
    }
  }
  out.push('END:VCARD');
  return out.join('\r\n');
}

/**
 * The vCards of an Org text, one per contact, as one string with CRLF line ends.
 * Flat: a heading with at least one contact property (and no IGNORE: t). Tree: a heading with FIELDTYPE name, its fields the descendants that have a
 * FIELDTYPE, at any depth, except those below a contact heading of their own.
 */
export function exportVcard(text, { style = 'tree', version = '3.0' } = {}) {
  const heads = headings(text);
  const cards = [];
  if (style === 'flat') {
    for (const h of heads) {
      if (/^(t|yes|true)$/i.test(prop(h, 'IGNORE') ?? '')) continue;
      const fields = h.props.filter(([k]) => BY_FLAT.has(k) || k.startsWith('X_'));
      if (fields.some(([k]) => BY_FLAT.has(k))) cards.push(card(h.title, prop(h, 'KIND'), fields, version));
    }
  } else {
    heads.forEach((h, k) => {
      if (prop(h, 'FIELDTYPE')?.toLowerCase() !== 'name') return;
      const fields = [];
      for (let n = k + 1; n < heads.length && heads[n].level > h.level; n++) {
        const ft = prop(heads[n], 'FIELDTYPE')?.toLowerCase();
        if (ft === 'name') { const lvl = heads[n].level; while (heads[n + 1] && heads[n + 1].level > lvl) n++; continue; }
        if (ft && (BY_TREE.has(ft) || ft.startsWith('x-'))) {
          const verse = verseOf(heads[n]);
          const key = ft.startsWith('x-') ? ft.toUpperCase().replace(/-/g, '_') : BY_TREE.get(ft)[0];
          const raw = prop(heads[n], 'RAW'); // the value already in vCard form, such as an address's ;;street;city;region;postcode;country
          const f = BY_TREE.get(ft);
          fields.push([key, raw !== undefined ? raw : verse ? escapeText(verse) : TEXTY.has(key) ? escapeText([heads[n].title]) : heads[n].title, ...(raw !== undefined && verse && f?.[2] === 'ADR' ? [verse] : [])]); // the verse of an address with a :RAW: value is its LABEL
        }
      }
      const raw = prop(h, 'CATEGORIES_RAW');
      if (raw && !fields.some(([k]) => k === 'CATEGORIES')) fields.push(['CATEGORIES', raw]);
      cards.push(card(h.title, prop(h, 'KIND')?.toLowerCase(), fields, version));
    });
  }
  return cards.length ? `${cards.join('\r\n')}\r\n` : '';
}

// ---- Import -------------------------------------------------------------------------------------------------------------------

/** The cards of a .vcf: each a list of { name, params, value } with the continuation lines joined. */
export function parseVcf(text) {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const cards = [];
  let cur = null;
  for (const l of lines) {
    if (/^BEGIN:VCARD$/i.test(l)) { cur = []; continue; }
    if (/^END:VCARD$/i.test(l)) { if (cur) cards.push(cur); cur = null; continue; }
    if (!cur || !l) continue;
    let q = false; let at = -1;
    for (let i = 0; i < l.length; i++) { if (l[i] === '"') q = !q; else if (l[i] === ':' && !q) { at = i; break; } }
    if (at < 0) continue;
    const [name, ...ps] = l.slice(0, at).split(';');
    const value = l.slice(at + 1);
    const params = ps.flatMap((x) => { const e = x.indexOf('='); return (e < 0 ? [x] : x.slice(e + 1).replace(/"/g, '').split(',')).map((y) => y.toLowerCase()); });
    cur.push({ name: name.toUpperCase().replace(/^[^.]*\./, ''), params, value });
  }
  return cards;
}

/** The kind of a vCard property with TYPE parameters, e.g. TEL with cell. The most specific type wins. */
function fieldOf(p) {
  const has = (t) => p.params.includes(t);
  const pick = (order) => order.find(has) ?? null;
  if (p.name === 'TEL') { const t = pick(['cell', 'fax', 'work', 'home', 'voice']); return BY_TYPE.get(`TEL${t ? `;${t === 'cell' ? 'cell' : t}` : ''}`); }
  if (p.name === 'EMAIL' || p.name === 'ADR') { const t = pick(['work', 'home']); return BY_TYPE.get(p.name + (t ? `;${t}` : '')); }
  return BY_TYPE.get(p.name);
}

const SKIP = new Set(['VERSION', 'FN', 'REV', 'PRODID', 'KIND', 'END']);
const isoDate = (v) => v.replace(/^(\d{4})(\d\d)(\d\d)(?=$|T)/, '$1-$2-$3');

/** The Org text for the cards of a .vcf, in the flat or the tree layout. */
export function importVcf(text, { style = 'tree' } = {}) {
  const out = [];
  for (const c of parseVcf(text)) {
    const fn = c.find((p) => p.name === 'FN')?.value ?? '';
    const n = c.find((p) => p.name === 'N')?.value ?? '';
    const name = fn || n.split(';').slice(0, 2).reverse().join(' ').trim();
    const kind = c.find((p) => p.name === 'KIND')?.value.toLowerCase() === 'org' ? 'org' : 'individual';
    const fields = [];
    for (const p of c) {
      if (SKIP.has(p.name) || !p.value) continue;
      const f = fieldOf(p);
      const value = f?.[2] === 'BDAY' || f?.[2] === 'ANNIVERSARY' ? isoDate(p.value) : p.value;
      if (f) fields.push([f[0], f[1], value]);
      else if (p.name === 'X-ANNIVERSARY') fields.push(['ANNIVERSARY', 'anniversary', isoDate(p.value)]);
      else if (/^X-/.test(p.name)) fields.push([p.name.replace(/-/g, '_'), p.name.toLowerCase(), value]);
    }
    if (style === 'flat') {
      out.push(`* ${name}`, ':PROPERTIES:', ...(kind === 'org' ? [':KIND: org'] : []), ...fields.map(([k, , v]) => `:${k}: ${v}`), ':END:');
    } else {
      const cats = fields.find(([k]) => k === 'CATEGORIES')?.[2];
      const tags = cats ? ` :${cats.split(',').map((x) => x.trim().replace(/[^\w@#%]+/g, '_')).filter(Boolean).join(':')}:` : '';
      out.push(`* ${name}${tags}`, ':PROPERTIES:', `:KIND: ${kind}`, ':FIELDTYPE: name', ...(cats ? [`:CATEGORIES_RAW: ${cats}`] : []), ':END:');
      for (const [k, t, v] of fields) {
        if (k === 'CATEGORIES') continue;
        const text = TEXTY.has(k) ? unescapeText(v) : v;
        if (/\n/.test(text) || (!TEXTY.has(k) && /(?<!\\)(?:\\\\)*\\[nN]/.test(v))) {
          out.push(`** ${t[0].toUpperCase()}${t.slice(1)}`, ':PROPERTIES:', `:FIELDTYPE: ${t}`, ':END:', '#+BEGIN_VERSE', ...unescapeText(v).split('\n').map((l) => (/^(\*|#\+)/.test(l) ? `,${l}` : l)), '#+END_VERSE');
        } else out.push(`** ${text}`, ':PROPERTIES:', `:FIELDTYPE: ${t}`, ':END:');
      }
    }
  }
  return out.length ? `${out.join('\n')}\n` : '';
}
