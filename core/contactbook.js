// The contact book: the contacts of Org files (the flat layout, where a heading's properties are the fields, and org-vcard's tree layout, where
// each field is a heading below one with FIELDTYPE name), found, searched and changed. Written from the behavior Emacs 30.1 with org-contacts 1.3
// showed (conformance rounds 170 and 171) and its public description. Where it differs on purpose: a phone number keeps its spaces (org-contacts
// splits "+1 555 0100" into three), and a changed contact keeps its own layout.
import { isContactDate } from './contacts.js';
import { FIELDS, BY_FLAT, BY_TREE, orgHeadings, headProp, verseOf } from './vcard.js';

const LABELS = {
  EMAIL: 'Email', EMAIL_HOME: 'Email (home)', EMAIL_WORK: 'Email (work)', PHONE: 'Phone', CELL: 'Cell', LANDLINE: 'Landline', WORK_PHONE: 'Phone (work)',
  HOME_PHONE: 'Phone (home)', FAX: 'Fax', ADDRESS: 'Address', ADDRESS_HOME: 'Address (home)', ADDRESS_WORK: 'Address (work)', ORG: 'Organization',
  TITLE: 'Job title', ROLE: 'Role', URL: 'URL', CATEGORIES: 'Categories', NICKNAME: 'Nickname', BIRTHDAY: 'Birthday', ANNIVERSARY: 'Anniversary', NOTE: 'Note', PHOTO: 'Photo',
};
/** The fields a contact can have, in the order the card lists them. */
export const FIELD_KEYS = Object.keys(LABELS).filter((k) => k !== 'CATEGORIES');
/** The fields the form of a new contact starts with. */
export const COMMON_KEYS = ['EMAIL', 'PHONE', 'ADDRESS', 'NOTE'];
const PHOTO_FIELDS = new Set(['PHOTO', 'ICON', 'AVATAR']);
/**
 * The keys in the order a card and the edit form show them: e-mail, phone, address (each home, then work, then the rest), the other fields,
 * then the note, then the photo. Keys that rank alike keep their order.
 */
export function orderKeys(keys) {
  const kind = (k) => (PHOTO_FIELDS.has(k) ? 5 : k === 'NOTE' ? 4 : k.startsWith('EMAIL') ? 0 : /^(PHONE|CELL|LANDLINE|WORK_PHONE|HOME_PHONE|FAX)$/.test(k) ? 1 : k.startsWith('ADDRESS') ? 2 : 3);
  const place = (k) => (/(^|_)HOME(_|$)/.test(k) ? 0 : /(^|_)WORK(_|$)/.test(k) ? 1 : 2);
  return keys.map((k, i) => [k, i]).sort((a, b) => kind(a[0]) - kind(b[0]) || (kind(a[0]) < 3 ? place(a[0]) - place(b[0]) : 0) || a[1] - b[1]).map(([k]) => k);
}
export { isContactDate };
export const fieldLabel = (key) => LABELS[key] ?? key[0] + key.slice(1).toLowerCase().replace(/_/g, ' ');
/** The properties that make a heading a contact (org-contacts's own names). */
const CONTACT_PROPERTIES = new Set(['ICON', 'NAME', 'NICKNAME', 'ALIAS', 'EMAIL', 'PHONE', 'ADDRESS', 'BIRTHDAY']);

const canonical = (key) => BY_FLAT.get(key)?.[0] ?? key;
const kindOf = (key) => (key.startsWith('EMAIL') ? 'email' : /^(PHONE|CELL|LANDLINE|WORK_PHONE|HOME_PHONE|FAX)$/.test(key) ? 'phone' : key.startsWith('ADDRESS') ? 'address' : 'text');

/** The separate values of a field's text: e-mail addresses split at commas, semicolons and spaces (an Org link stays whole), phone numbers at commas and semicolons only. */
export function splitValues(key, text) {
  const t = text.trim();
  if (!t) return [];
  const kind = kindOf(canonical(key));
  if (kind === 'email') return t.match(/\[\[[^\]]*\](?:\[[^\]]*\])?\]|[^\s,;]+/g) ?? [];
  if (kind === 'phone') return t.split(/\s*[;,]\s*/).filter(Boolean);
  return [t];
}
const display = (key, value) => {
  const link = /^\[\[(?:mailto:)?([^\]]*)\](?:\[[^\]]*\])?\]$/.exec(value);
  return link ? link[1] : value;
};

/**
 * The contacts of the files ({ name, text }): { file, line, title, layout, tags, kind, fields }, a field being { key, label, value, values,
 * line (the property line, or the heading line of its field heading), end (one past its last line, tree only) }. A heading with FIELDTYPE name is
 * a tree contact; any other heading with a contact property (and no IGNORE: t, and no FIELDTYPE of its own) is a flat contact.
 */
export function listContacts(files) {
  const out = [];
  for (const f of files) {
    const lines = f.text.split('\n');
    const heads = orgHeadings(f.text);
    const endOf = (k) => { let n = k + 1; while (n < heads.length && heads[n].level > heads[k].level) n++; return n < heads.length ? heads[n].line : lines.length; };
    const archived = (k) => { let lvl = Infinity; for (let n = k; n >= 0; n--) if (heads[n].level < lvl) { lvl = heads[n].level; if (heads[n].tags.includes('ARCHIVE')) return true; } return false; };
    heads.forEach((h, k) => {
      if (archived(k)) return;
      const ft = headProp(h, 'FIELDTYPE')?.toLowerCase();
      if (ft && ft !== 'name') return;
      if (/^(t|yes|true)$/i.test(headProp(h, 'IGNORE') ?? '')) return;
      const kind = headProp(h, 'KIND')?.toLowerCase() === 'org' ? 'org' : 'individual';
      const fields = [];
      if (ft === 'name') {
        for (let n = k + 1; n < heads.length && heads[n].level > h.level; n++) {
          const t = headProp(heads[n], 'FIELDTYPE')?.toLowerCase();
          if (t === 'name') { const lvl = heads[n].level; while (heads[n + 1] && heads[n + 1].level > lvl) n++; continue; }
          const row = t && BY_TREE.get(t);
          if (!t) continue;
          const raw = headProp(heads[n], 'RAW');
          const verse = raw === undefined ? verseOf(heads[n]) : null; // a long or several-line value is in a verse block, the heading holding only the field's name
          const value = raw !== undefined ? raw.replace(/\\([,;\\])/g, '$1').split(';').map((x) => x.trim()).filter(Boolean).join(', ') : verse ? verse.join('\n') : heads[n].title;
          const key = row ? row[0] : t.toUpperCase().replace(/-/g, '_');
          fields.push({ key, label: fieldLabel(key), value, values: [display(key, value)], line: heads[n].line, end: endOf(n), ...(row ? {} : { extra: true }) });
        }
      } else {
        // a heading is a contact when it has one of the properties org-contacts looks for; its other properties show too
        if (!h.props.some(([name]) => CONTACT_PROPERTIES.has(name))) return;
        for (const [name, value] of h.props) {
          const row = BY_FLAT.get(name);
          const key = name === 'ALIAS' ? 'ALIAS' : row ? row[0] : name;
          const at = lines.findIndex((l, i) => i > h.line && i < endOf(k) && new RegExp(`^[ \\t]*:${name}:`, 'i').test(l));
          fields.push({ key, label: name === 'ALIAS' ? 'Alias' : fieldLabel(key), value, values: row ? splitValues(key, value).map((v) => display(key, v)) : [value], line: at, ...(row ? {} : { extra: true }) });
        }
      }
      const own = h.body.filter((l) => !PLANNING.test(l));
      while (own.length && !own[own.length - 1].trim()) own.pop();
      out.push({ file: f.name, line: h.line, end: endOf(k), level: h.level, title: h.title, layout: ft === 'name' ? 'tree' : 'flat', tags: h.tags, kind, fields, body: own.join('\n') });
    });
  }
  return out;
}

/** The contacts whose name matches `name` (an Emacs regexp, any case, or the text itself when it is not a valid one) or whose nickname or alias holds it, and that have `tag`. */
export function findContacts(contacts, { name = '', tag = '', regexp = null, props = [] } = {}) {
  let re = null;
  if (name) {
    try { re = regexp ? regexp(name) : new RegExp(name, 'i'); } catch { re = null; }
    if (!re) re = new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  }
  const test = (s) => { re.lastIndex = 0; return re.test(s); };
  const same = (a, b) => a.toLowerCase().replace(/[\s_-]+/g, '') === b.toLowerCase().replace(/[\s_-]+/g, '');
  return contacts.filter((c) => (!tag || c.tags.includes(tag))
    && props.every((p) => c.fields.some((f) => (same(f.key, p.key) || same(f.label, p.key)) && f.value.toLowerCase().includes(p.value.toLowerCase())))
    && (!re || test(c.title) || c.fields.some((f) => (f.key === 'NICKNAME' || f.key === 'ALIAS') && test(f.value))));
}

// ---- Changing the text --------------------------------------------------------------------------------------------------------

const PLANNING = /^[ \t]*(SCHEDULED|DEADLINE|CLOSED):/;
const treeType = (key) => BY_FLAT.get(key)?.[1] ?? key.toLowerCase().replace(/_/g, '-');
const treeLines = (level, key, value) => {
  if (!value.includes('\n')) return [`${'*'.repeat(level)} ${value}`, ':PROPERTIES:', `:FIELDTYPE: ${treeType(key)}`, ':END:'];
  const type = treeType(key); // several lines: the heading names the field and a verse block holds the text
  return [`${'*'.repeat(level)} ${type[0].toUpperCase()}${type.slice(1)}`, ':PROPERTIES:', `:FIELDTYPE: ${type}`, ':END:', '#+BEGIN_VERSE', ...value.split('\n').map((l) => (/^(\*|#\+)/.test(l) ? `,${l}` : l)), '#+END_VERSE'];
};

/** The lines of a new contact in the flat or the tree layout. `fields` is a list of [key, value]. */
export function contactLines({ title, layout = 'flat', kind = 'individual', fields = [] }) {
  const f = fields.filter(([, v]) => v.trim());
  if (layout === 'tree') {
    return [`* ${title}`, ':PROPERTIES:', `:KIND: ${kind}`, ':FIELDTYPE: name', ':END:', ...f.flatMap(([k, v]) => splitValues(k, v).flatMap((x) => treeLines(2, k, x)))];
  }
  return [`* ${title}`, ':PROPERTIES:', ...(kind === 'org' ? [':KIND: org'] : []), ...f.map(([k, v]) => `:${k}: ${v.trim()}`), ':END:'];
}

/** The text with a new contact at its end. */
export function addContact(text, spec) {
  const lines = contactLines(spec);
  return `${text}${text === '' || text.endsWith('\n') ? '' : '\n'}${lines.join('\n')}\n`;
}

/** The text without the contact. */
export function deleteContact(text, c) {
  const lines = text.split('\n');
  // the empty piece after the last newline is not a line of the contact
  const end = Math.min(c.end, lines.at(-1) === '' ? lines.length - 1 : lines.length);
  lines.splice(c.line, end - c.line);
  return lines.join('\n');
}

/** The text with the contact's heading renamed (its tags stay). */
export function renameContact(text, c, title) {
  const lines = text.split('\n');
  const m = /^(\*+[ \t]+)(.*?)((?:[ \t]+:[\w@#%:]+:)?)[ \t]*$/.exec(lines[c.line]);
  if (m) lines[c.line] = `${m[1]}${title}${m[3]}`;
  return lines.join('\n');
}

/** The text with the field `key` of the contact set to `value` ('' takes it away). A flat contact has the property; a tree contact a field heading for each value. */
export function setField(text, c, key, value) {
  const lines = text.split('\n');
  const v = value.trim();
  if (c.layout === 'tree') {
    const mine = c.fields.filter((f) => f.key === canonical(key));
    const at = mine.length ? mine[0].line : c.end;
    for (const f of [...mine].reverse()) lines.splice(f.line, f.end - f.line);
    // the new headings go where the first one was; with none, at the end of the contact
    lines.splice(mine.length ? at : c.end, 0, ...splitValues(key, v).flatMap((x) => treeLines(c.level + 1, key, x)));
    return lines.join('\n');
  }
  const stop = Math.min(c.end, lines.length);
  let a = c.line + 1;
  if (PLANNING.test(lines[a] ?? '')) a++;
  const hasDrawer = /^[ \t]*:PROPERTIES:[ \t]*$/i.test(lines[a] ?? '');
  const prop = (l) => new RegExp(`^[ \\t]*:${key}:`, 'i').test(l);
  if (hasDrawer) {
    let end = a + 1;
    while (end < stop && !/^[ \t]*:END:[ \t]*$/i.test(lines[end])) end++;
    const at = lines.findIndex((l, i) => i > a && i < end && prop(l));
    if (at >= 0) { if (v) lines[at] = `:${key}: ${v}`; else lines.splice(at, 1); }
    else if (v) lines.splice(end, 0, `:${key}: ${v}`);
    if (lines[a + 1] && /^[ \t]*:END:[ \t]*$/i.test(lines[a + 1])) lines.splice(a, 2);
  } else if (v) lines.splice(a, 0, ':PROPERTIES:', `:${key}: ${v}`, ':END:');
  return lines.join('\n');
}

/** The text with the contact changed: its name and the fields whose text differs from what it holds. `values` is { KEY: text }. */
export function updateContact(text, c, { title, values }) {
  let t = text;
  let cur = c;
  const refresh = () => { cur = listContacts([{ name: c.file, text: t }]).find((x) => x.line === c.line) ?? cur; };
  if (title && title !== c.title) { t = renameContact(t, cur, title); refresh(); }
  for (const [key, value] of Object.entries(values)) {
    const was = cur.fields.filter((f) => f.key === key).map((f) => f.value).join(', ');
    if (value.trim() === was.trim()) continue;
    t = setField(t, cur, key, value);
    refresh();
  }
  return t;
}
