// A CalDAV or CardDAV collection as a place to put objects (RFC 4791 and 6352 over HTTP): list what it holds, put an object, delete one.
// The server must allow cross-origin requests for PUT, DELETE and PROPFIND with the Authorization, Content-Type and Depth headers.

import { NetworkUnavailable } from '../interface/contract.js';
import { parseXml, childrenOf } from './xml.js';
import { fetchWithin } from './timeout.js';
import { requireSecureUrl } from './secure-url.js';

const DAV = 'DAV:';
const BODY = '<?xml version="1.0" encoding="utf-8"?><propfind xmlns="DAV:"><prop><getetag/></prop></propfind>';

export class DavError extends Error {
  /** @param {number} status @param {string} message */
  constructor(status, message) { super(`Server ${status}: ${message}`); this.name = 'DavError'; this.status = status; }
}

const base64 = (s) => {
  const bytes = new TextEncoder().encode(s);
  let out = '';
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
};

/** @param {{ url: string, username: string, password: string, fetch?: typeof fetch, log?: (line: string) => void }} o */
export function createCollection({ url, username, password, fetch = fetchWithin(), log }) {
  const root = url.endsWith('/') ? url : `${url}/`;
  async function call(method, target, { headers = {}, body } = {}) {
    requireSecureUrl(target, 'Address');
    let res;
    try { res = await fetch(target, { method, headers: { Authorization: `Basic ${base64(`${username}:${password}`)}`, ...headers }, body, cache: 'no-store' }); } catch (e) { log?.(`${method} ${target}: no answer (${e?.message ?? e})`); throw new NetworkUnavailable(e); }
    log?.(`${method} ${target}: ${res.status}${body === undefined ? '' : `, sent ${body.length} characters`}`);
    return res;
  }
  const fail = async (res, sent) => {
    const said = (await res.text().catch(() => '')).slice(0, 200);
    if (sent !== undefined) log?.(`refused: ${said || '(no text)'}\nsent: ${sent.slice(0, 600).replace(/\r?\n/g, ' | ')}`);
    return new DavError(res.status, res.status === 401 ? 'the user name or password was refused' : said || 'request failed');
  };
  return {
    /** The names of the resources in the collection. */
    async list() {
      const res = await call('PROPFIND', root, { headers: { Depth: '1', 'Content-Type': 'application/xml; charset=utf-8' }, body: BODY });
      if (res.status === 404) throw new DavError(404, 'there is no calendar or address book at that address');
      if (res.status !== 207) throw await fail(res);
      const ms = parseXml(await res.text());
      const names = [];
      for (const r of childrenOf(ms, DAV, 'response')) {
        const href = childrenOf(r, DAV, 'href')[0]?.text.trim();
        if (!href) continue;
        const path = decodeURIComponent(new URL(href, root).pathname);
        const name = path.slice(path.lastIndexOf('/') + 1);
        if (name) names.push(name);
      }
      return names;
    },
    async put(name, text, type) {
      const res = await call('PUT', root + encodeURIComponent(name), { headers: { 'Content-Type': `${type}; charset=utf-8` }, body: text });
      if (res.status < 200 || res.status >= 300) throw await fail(res, text);
    },
    async remove(name) {
      const res = await call('DELETE', root + encodeURIComponent(name));
      if (res.status !== 404 && (res.status < 200 || res.status >= 300)) throw await fail(res);
    },
  };
}
