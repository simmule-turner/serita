// Settings export and import as an Org file. Secrets may be encrypted with a passphrase: the Secrets heading is tagged
// :crypt: and holds one armored OpenPGP message, the way org-crypt keeps an entry, so Emacs (org-decrypt-entry) and gpg open it.
// A file written by 0.17.40 or earlier holds the secrets in its own Web Crypto block (PBKDF2 with SHA-256, then AES-GCM); it still imports.

import { decryptToText, encryptSymmetric, isArmored } from './openpgp.js';

const KEY = /^[A-Za-z0-9_.-]+$/;

export class SettingsFileError extends Error {
  /** @param {'not-settings'|'needs-passphrase'|'bad-passphrase'|'bad-key'} code */
  constructor(code, message) {
    super(message);
    this.name = 'SettingsFileError';
    this.code = code;
  }
}

/** @param {string} date YYYY-MM-DD */
export function settingsFileName(date) {
  return `serita-settings-${date}.org`;
}

function drawer(map) {
  const lines = [':PROPERTIES:'];
  for (const k of Object.keys(map).sort()) {
    if (!KEY.test(k)) throw new SettingsFileError('bad-key', `Setting name not allowed: ${k}`);
    lines.push(`:${k}: ${JSON.stringify(map[k])}`);
  }
  lines.push(':END:');
  return lines.join('\n');
}

function readDrawer(lines) {
  const out = {};
  for (const l of lines) {
    const m = /^:([A-Za-z0-9_.-]+): (.*)$/.exec(l);
    if (!m) continue;
    try {
      const v = JSON.parse(m[2]);
      if (typeof v === 'string') out[m[1]] = v;
    } catch { /* a line that is not a value is skipped */ }
  }
  return out;
}

const unb64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));

async function deriveKey(passphrase, salt, iterations) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/**
 * @param {{settings: Record<string,string>, secrets: Record<string,string>, passphrase?: string, date: string}} o
 * @returns {Promise<string>}
 */
export async function exportSettings({ settings, secrets, passphrase, date }) {
  const head = `#+TITLE: Serita settings\n#+EXPORTED: ${date}\n\n* Settings\n${drawer(settings)}\n\n* Secrets\n`;
  if (!passphrase) return head + drawer(secrets) + '\n';
  return `${head.replace(/\* Secrets\n$/, '* Secrets :crypt:\n')}${await encryptSymmetric(drawer(secrets), passphrase)}`;
}

/**
 * Reads a settings file without needing the passphrase, to tell the dialog what to ask for.
 * @param {string} text
 * @returns {{settings: Record<string,string>, encrypted: boolean, secretCount: number|null}}
 */
export function inspectSettingsFile(text) {
  const parsed = split(text);
  return { settings: parsed.settings, encrypted: parsed.sealed !== null, secretCount: parsed.sealed ? null : Object.keys(parsed.secrets).length };
}

function split(text) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  if (!/^#\+TITLE: Serita settings\s*$/.test(lines[0] ?? '')) {
    throw new SettingsFileError('not-settings', 'This is not a Serita settings file.');
  }
  const si = lines.findIndex((l) => l === '* Settings');
  const ci = lines.findIndex((l) => /^\* Secrets( +:crypt:)?\s*$/.test(l));
  if (si < 0 || ci < 0 || ci < si) throw new SettingsFileError('not-settings', 'This is not a Serita settings file.');
  const settings = readDrawer(lines.slice(si + 1, ci));
  const rest = lines.slice(ci + 1);
  if (isArmored(rest.join('\n'))) return { settings, secrets: null, sealed: { armored: rest.join('\n') } };
  const b = rest.findIndex((l) => l.startsWith('#+begin_encrypted '));
  if (b < 0) return { settings, secrets: readDrawer(rest), sealed: null };
  const e = rest.findIndex((l, i) => i > b && l === '#+end_encrypted');
  const hdr = rest[b].split(' ');
  const iterations = Number(hdr[2]);
  if (e < 0 || hdr[1] !== 'PBKDF2-SHA256' || hdr[3] !== 'AES-GCM' || !Number.isInteger(iterations) || iterations < 1 || iterations > 10_000_000) {
    throw new SettingsFileError('not-settings', 'The encrypted section of this file is damaged.');
  }
  const inner = rest.slice(b + 1, e);
  const meta = readRaw(inner);
  if (!meta.salt || !meta.iv) throw new SettingsFileError('not-settings', 'The encrypted section of this file is damaged.');
  const data = inner.filter((l) => !l.startsWith(':')).join('');
  return { settings, secrets: null, sealed: { iterations, salt: meta.salt, iv: meta.iv, data } };
}

function readRaw(lines) {
  const out = {};
  for (const l of lines) {
    const m = /^:(salt|iv): (\S+)$/.exec(l);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

/**
 * @param {string} text
 * @param {{passphrase?: string}} [options]
 * @returns {Promise<{settings: Record<string,string>, secrets: Record<string,string>}>}
 */
export async function importSettings(text, { passphrase } = {}) {
  const p = split(text);
  if (!p.sealed) return { settings: p.settings, secrets: p.secrets };
  if (!passphrase) throw new SettingsFileError('needs-passphrase', 'This file needs its passphrase.');
  try {
    if (p.sealed.armored) return { settings: p.settings, secrets: readDrawer((await decryptToText(p.sealed.armored, passphrase)).split('\n')) };
    const key = await deriveKey(passphrase, unb64(p.sealed.salt), p.sealed.iterations);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(p.sealed.iv) }, key, unb64(p.sealed.data));
    return { settings: p.settings, secrets: readDrawer(new TextDecoder().decode(plain).split('\n')) };
  } catch {
    throw new SettingsFileError('bad-passphrase', 'That passphrase does not open this file.');
  }
}
