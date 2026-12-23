// The #+ settings of an Org file, with its #+SETUPFILE: files read in where they are named. Emacs 30.1 / Org 9.7.11 (conformance 0.1.243, sf-*): the
// lines of a setup file count as if they stood at the #+SETUPFILE: line, those under its headings too; lines inside example, source, export, verse and
// comment blocks do not count; a setup file names others from its own folder; each file is read once along a chain; one that cannot be read is
// reported and skipped. Reading files is up to the app: `load` fetches them, and `settingsText` answers from what has been loaded.
import { parseName, formatName } from './names.js';

const LITERAL = new Set(['comment', 'example', 'export', 'src', 'verse']);
const HAS_SETUP = /^[ \t]*#\+SETUPFILE:/im;

/** The #+KEY: lines of a text that count as settings, without their indentation. */
function keywordLines(text) {
  const out = [];
  let block = null;
  for (const m of text.matchAll(/^[ \t]*#\+(.*)$/gm)) {
    const line = m[1].replace(/\r$/, '');
    const edge = /^(begin|end)_(\S+)/i.exec(line);
    if (edge) {
      const name = edge[2].toLowerCase();
      if (/^e/i.test(edge[1])) { if (name === block) block = null; }
      else if (block === null && LITERAL.has(name) && new RegExp(`^[ \\t]*#\\+end_${name}[ \\t]*\\r?$`, 'im').test(text.slice(m.index))) block = name;
      continue;
    }
    if (block === null && /^[^\s:]+:/.test(line)) out.push(`#+${line}`);
  }
  return out;
}

/** The name a #+SETUPFILE: line gives: all that follows, or what is in the quotes around it. */
function targetOf(line) {
  const v = /^#\+SETUPFILE:[ \t]*(.*?)[ \t]*$/i.exec(line)?.[1];
  return v === undefined || v === '' ? null : v.replace(/^"(.*)"$/, '$1');
}

/** The storage name of a setup file, named from the folder of the file `from`; null when it lies outside the app's own storage. */
function resolve(from, path) {
  if (/^([/~]|(\[\[)?[a-z]+:)/i.test(path)) return null;
  const base = from === null ? { provider: 'local', path: '' } : parseName(from);
  const parts = base.path.split('/').slice(0, -1);
  for (const seg of path.split('/')) {
    if (seg === '..') { if (!parts.length) return null; parts.pop(); } else if (seg !== '.' && seg !== '') parts.push(seg);
  }
  return parts.length ? formatName(base.provider, parts.join('/')) : null;
}

const files = new Map(); // storage name to the text of a setup file, or null when it could not be read
const owners = new Map(); // a text that names setup files, to the name of the file it is
let current = null; // the file being edited: the owner of a text not seen before, such as a step of an edit
let version = 0;

/** Notes which file a text belongs to, so its setup files are looked for in the right folder. */
export function ownText(name, text) {
  if (!HAS_SETUP.test(text)) return;
  owners.delete(text);
  owners.set(text, name);
  if (owners.size > 60) owners.delete(owners.keys().next().value);
}
export function currentFile(name) { current = name; }

const memo = new Map();
/** The #+ settings of the text, one to a line, setup files included. */
export function settingsText(text) {
  const setup = HAS_SETUP.test(text);
  const owner = setup ? (owners.has(text) ? owners.get(text) : current) : null;
  const key = setup ? `${version} ${owner}` : '';
  const hit = memo.get(text);
  if (hit && hit.key === key) return hit.value;
  const expand = (t, name, chain) => keywordLines(t).flatMap((line) => {
    if (!/^#\+SETUPFILE:/i.test(line)) return [line];
    const path = targetOf(line);
    const full = path === null ? null : resolve(name, path);
    const got = full === null || chain.includes(full) ? null : files.get(full);
    return typeof got === 'string' ? expand(got, full, [...chain, full]) : [];
  });
  const value = expand(text, owner, [owner]).join('\n');
  memo.delete(text);
  memo.set(text, { key, value });
  if (memo.size > 12) memo.delete(memo.keys().next().value);
  return value;
}

const unread = (path) => `Unable to read file "${path.replace(/[\\"]/g, '\\$&')}"`;

/**
 * Fetches the setup files a text names, and those they name. `read(name)` gives a file's text, or null when there is none.
 * @returns {Promise<{ changed: boolean, missing: string[] }>} whether any differs from before, and what Emacs says about each that cannot be read
 */
export async function loadSetups(name, text, read) {
  const missing = [];
  let changed = false;
  const seen = new Set([name]);
  const visit = async (t, from) => {
    if (!HAS_SETUP.test(t)) return;
    for (const line of keywordLines(t)) {
      const path = targetOf(line);
      if (path === null) continue;
      const full = resolve(from, path);
      if (full === null) { missing.push(/^(\[\[)?[a-z]+:/i.test(path) ? `The remote resource "${path}" is considered unsafe, and will not be downloaded.` : unread(path)); continue; }
      if (seen.has(full)) continue;
      seen.add(full);
      let got;
      try { got = await read(full); } catch { got = files.get(full) ?? null; } // offline: what was read before stays
      if (files.get(full) !== got) { files.set(full, got); changed = true; version++; }
      if (got === null) missing.push(unread(path));
      else await visit(got, full);
    }
  };
  await visit(text, name);
  return { changed, missing };
}

/** A storage whose files come with their setup files read; `report` gets what could not be read, `updated` runs when a setup file changed. */
export function withSetups(base, { report = () => {}, updated = () => {} } = {}) {
  return {
    ...base,
    async read(name, opts) {
      const r = await base.read(name, opts);
      if (!r || typeof r.text !== 'string' || !HAS_SETUP.test(r.text)) return r;
      ownText(name, r.text);
      const got = await loadSetups(name, r.text, async (n) => (await base.read(n, opts))?.text ?? null);
      if (got.missing.length) report(got.missing[0]);
      if (got.changed) updated();
      return r;
    },
  };
}

/** The first value of a keyword, as Emacs takes #+ARCHIVE, #+COLUMNS and #+PRIORITIES; null when there is none. */
export const firstSetting = (text, key) => new RegExp(`^#\\+${key}:[ \\t]*(\\S.*?)[ \\t]*$`, 'im').exec(settingsText(text))?.[1] ?? null;

/** The category a file gives its entries: its own #+CATEGORY: line before one of a setup file; null when neither has one. */
export const fileCategory = (text) => /^[ \t]*#\+CATEGORY:[ \t]*(\S.*?)[ \t]*$/im.exec(text)?.[1] ?? firstSetting(text, 'CATEGORY');

/** #+LINK: lines as entries of org-link-abbrev-alist, the last line first, so the last of a name is the one found. */
export const fileLinks = (text) => [...settingsText(text).matchAll(/^#\+LINK:[ \t]*(\S+)[ \t]+(\S.*?)[ \t]*$/gim)].map((m) => [m[1], m[2].replace(/^"(.*)"$/, '$1')]).reverse();

/** #+CONSTANTS: lines, name to value; the last value of a name counts. */
export const fileConstants = (text) => new Map([...settingsText(text).matchAll(/^#\+CONSTANTS:[ \t]*(.*)$/gim)].flatMap((m) => m[1].trim().split(/\s+/)).map((w) => /^([^=\s]+)=(.*)$/.exec(w)).filter(Boolean).map((m) => [m[1], m[2]]));

/** #+PRIORITIES: highest lowest default, as written; null when the file has none or not all three. */
export function filePriorities(text) {
  const w = firstSetting(text, 'PRIORITIES')?.split(/\s+/);
  return w && w.length >= 3 && w.slice(0, 3).every((x) => /^([A-Z]|\d+)$/.test(x)) ? w.slice(0, 3) : null;
}
