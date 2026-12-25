// Attachments (org-attach): where a heading's files live, which names are safe, and what a heading needs (ID, DIR, the ATTACH tag).
// Pure functions over text and names; the app does the storage work. Written from the Org manual's description of attachments and
// the variable documentation; no Emacs source was read.

import { splitLines } from './parse.js';
import { analyze } from './outline.js';
import { propertiesOf, setProperty, drawerOf, fileDrawerOf, headOf } from './properties.js';
import { inheritsProperty } from './property-get.js';
import { setTags } from './outline-edit.js';
import { parseName, formatName } from './names.js';

/** The folder layouts an ID can have, as org-attach-id-to-path-function-list names them. */
export const LAYOUT_SYMBOLS = Object.freeze({
  'org-attach-id-uuid-folder-format': 'uuid',
  'org-attach-id-ts-folder-format': 'ts',
  'org-attach-id-fallback-folder-format': 'fallback',
  'serita-attach-id-prefix-folder-format': 'prefix-id',
});
export const DEFAULT_LAYOUTS = Object.freeze(['uuid', 'ts', 'fallback']);

const LAYOUT_FN = {
  /** 8de8ca1c-c362-… is 8d/e8ca1c-c362-…: the first two characters, then the rest, for any ID of three characters or more. */
  uuid: (id) => (id.length > 2 ? `${id.slice(0, 2)}/${id.slice(2)}` : null),
  /** The first six characters, then the rest, for an ID of more than six. */
  ts: (id) => (id.length > 6 ? `${id.slice(0, 6)}/${id.slice(6)}` : null),
  /** Any other ID: __/X/ID, X being its first character. */
  fallback: (id) => (id ? `__/${id[0]}/${id}` : null),
  /** 8de8ca1c-c362-… is 8d/8de8ca1c-c362-…: the first two characters, then the whole ID. */
  'prefix-id': (id) => (id.length > 2 ? `${id.slice(0, 2)}/${id}` : null),
};

/** The candidate folders of an ID under org-attach-id-dir, in the order of the layout list. Only layouts that apply to the ID are listed. */
export function idFolders(id, idDir = 'data/', layouts = DEFAULT_LAYOUTS) {
  const base = idDir.endsWith('/') || idDir === '' ? idDir : `${idDir}/`;
  const out = [];
  for (const l of layouts) {
    const rel = LAYOUT_FN[l]?.(String(id));
    if (rel && !out.includes(base + rel)) out.push(base + rel);
  }
  return out;
}

/** Why a DIR property value cannot hold attachments (a home directory, a backslash, the root), or null. An empty DIR is the folder of the file itself, as in Emacs. */
export function dirProblem(dir) {
  if (dir.startsWith('~')) return 'DIR cannot start with ~';
  if (dir.includes('\\')) return 'DIR cannot contain a backslash';
  if (/^\/+$/.test(dir.trim())) return 'DIR cannot be the root';
  if (/[\u0000-\u001f]/.test(dir)) return 'DIR cannot contain control characters';
  return null;
}

/**
 * The storage name of a folder given relative to the buffer `from`, or from the provider's top when it starts with /.
 * `..` steps out of a folder and never above the top.
 */
export function folderName(rel, from) {
  const p = parseName(from ?? 'local:untitled');
  const dir = rel.startsWith('/') ? [] : p.path.split('/').slice(0, -1);
  for (const part of rel.split('/')) {
    if (part === '.' || part === '') continue;
    if (part === '..') dir.pop(); else dir.push(part);
  }
  return formatName(p.provider, dir.join('/'));
}

/** The name `target` as a path relative to the folder of the buffer `from` (both storage names of one provider). */
export function relName(target, from) {
  const t = parseName(target).path.split('/').filter(Boolean);
  const f = parseName(from).path.split('/').slice(0, -1).filter(Boolean);
  let i = 0;
  while (i < t.length && i < f.length && t[i] === f[i]) i++;
  return [...f.slice(i).map(() => '..'), ...t.slice(i)].join('/');
}

/** A name written in a link or typed for a file inside a folder: refused when it could leave the folder. Sub-folders are allowed. */
export function insideName(name) {
  if (typeof name !== 'string' || name === '') return null;
  if (/[\u0000-\u001f\\]/.test(name) || name.startsWith('/') || name.startsWith('~')) return null;
  const parts = name.split('/');
  if (parts.some((p) => p === '' || p === '.' || p === '..')) return null;
  return parts.join('/');
}

const RESERVED = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i;

/** The name a picked file is saved under: no path, no control characters, and nothing the file systems treat as special. */
export function safeFileName(name) {
  let n = String(name).split(/[\\/]/).pop().replace(/[\u0000-\u001f]/g, '_').trim();
  if (n === '' || n === '.' || n === '..' || n === '.git' || RESERVED.test(n)) n = `_${n === '' ? 'file' : n}`;
  return n;
}

/** The file name at the end of a path, or a URL. */
export const baseName = (path) => decodeURIComponent(String(path).split(/[?#]/)[0].split('/').filter(Boolean).pop() ?? '');

/** [[attachment:NAME]] as the dispatcher's link command writes it. */
export const attachmentLink = (name, desc) => (desc === undefined ? `[[attachment:${name}]]` : `[[attachment:${name}][${desc}]]`);

/** The file name of an attachment: link path `calendar.org::12` is the name and a search. */
export function linkName(path) {
  const i = path.indexOf('::');
  return i < 0 ? { name: path, search: undefined } : { name: path.slice(0, i), search: path.slice(i + 2) };
}

/**
 * The ID and DIR of the heading at `line`, as Emacs reads them: with `inherit`, the nearest ancestor that has the property.
 * `line` of each says which heading holds it (null when absent).
 */
export function attachProps(text, line, { inherit = false } = {}) {
  const a = analyze(text);
  const lines = splitLines(text);
  const chain = [];
  let h = a.heads.find((x) => x.line === line);
  if (!h) throw new Error('Not at a heading');
  chain.push(h);
  if (inherit) { // 'selective' looks above only for a property that org-use-property-inheritance names
    for (let i = a.heads.indexOf(h) - 1, level = h.level; i >= 0; i--) {
      if (a.heads[i].level < level) { chain.push(a.heads[i]); level = a.heads[i].level; }
    }
  }
  const find = (name) => {
    for (const x of inherit === 'selective' && !inheritsProperty(name) ? [h] : chain) {
      const v = propertiesOf(text, x.line, lines).find(([n]) => n.toUpperCase() === name);
      if (v) return { value: v[1], line: x.line };
    }
    return null;
  };
  return { id: find('ID'), dir: find('DIR'), tagged: (h.tags ?? []).includes('ATTACH') };
}

/**
 * The properties an entry can take from the file: a function from a name to its value, or undefined. The drawer at the top of the file and #+PROPERTY
 * lines count for a heading that inherits the property; the text before the first heading (`inherit` null) has the drawer as its own.
 */
export function fileProps(text, inherit) {
  const lines = splitLines(text);
  const { begin, end } = fileDrawerOf(lines);
  const own = begin === null ? [] : lines.slice(begin + 1, end).map((l) => /^[ \t]*:([^\s:]+):[ \t]+(\S.*?)[ \t]*$/.exec(l.text)).filter(Boolean);
  return (name) => {
    if (inherit === false || (inherit === 'selective' && !inheritsProperty(name))) return undefined;
    const found = own.find((m) => m[1].toUpperCase() === name)?.[2];
    return found ?? (inherit ? new RegExp(`^#\\+PROPERTY:[ \\t]+${name}[ \\t]+(\\S.*?)[ \\t]*$`, 'im').exec(text)?.[1] : undefined);
  };
}

/** The heading with an ID (the new one when it had none) and the tag. `tag` is org-attach-auto-tag, null for none. */
export function prepare(text, line, { newId, tag = 'ATTACH', needId = true } = {}) {
  let id = attachProps(text, line).id?.value;
  let out = text;
  if (needId && !id) { id = newId(); out = setProperty(out, line, 'ID', id).text; }
  if (tag) {
    const h = analyze(out).heads.find((x) => x.line === line);
    const tags = h.tags ?? [];
    if (!tags.includes(tag)) out = setTags(out, line, [...tags, tag]).text;
  }
  return { text: out, id };
}

/** The settings that matter here, with the defaults of Emacs 30.1 where a setting is empty. `get` reads a setting by its variable name. */
export function attachConfig(get) {
  const w = (k, d) => { const v = get(k); return v === undefined || v === '' ? d : v; };
  const layouts = w('org-attach-id-to-path-function-list', DEFAULT_LAYOUTS.join(' ')).split(/\s+/).filter((l) => LAYOUT_FN[l]);
  const mb = (k, d) => { const n = Number(get(k)); return Number.isFinite(n) && n > 0 ? n : d; };
  return {
    idDir: w('org-attach-id-dir', 'data/'),
    method: w('org-attach-method', 'cp'),
    newMethod: w('org-attach-preferred-new-method', 'id'),
    autoTag: ((t) => (t === 'nil' ? null : t))(w('org-attach-auto-tag', 'ATTACH')),
    relative: get('org-attach-dir-relative') === 't',
    inherit: ({ t: true, nil: false })[get('org-attach-use-inheritance')] ?? 'selective',
    storeLink: w('org-attach-store-link-p', 'attached'),
    archiveDelete: w('org-attach-archive-delete', 'nil'),
    expert: get('org-attach-expert') === 't',
    layouts: layouts.length ? layouts : [],
    warnBytes: mb('attach.warnMb', 20) * 1048576,
    maxBytes: mb('attach.maxMb', 95) * 1048576,
  };
}

/** Adds a line to the heading's body, below its planning line and property drawer. */
export function appendToBody(text, line, str) {
  const { h } = headOf(text, line);
  const lines = splitLines(text);
  const d = drawerOf(lines, h);
  const at = d.end !== null ? d.end + 1 : d.at;
  const last = at === lines.length;
  if (last && at > 0 && lines[at - 1].eol === '') lines[at - 1] = { ...lines[at - 1], eol: '\n' };
  lines.splice(at, 0, { text: str, eol: last ? '' : '\n' });
  return lines.map((l) => l.text + l.eol).join('');
}
