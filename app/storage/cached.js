// Offline cache and queued saves around a remote provider (GitHub, WebDAV).
// It has the same read/write/list/remove shape as any provider, plus sync(), pending(),
// resolve() and discard(). Each cache record is:
//   { base: { text, version, coding } | null,   the last copy known to be on the server; coding is null for UTF-8, and missing in a copy kept by a version that did not look at the encoding
//     local?: string, coding?: string, token?: string,   an unsynced local edit and the version token handed out for it
//     deleted?: true,                   a delete waiting to be sent
//     seq: number }
// NetworkUnavailable and a server error (status 500 or more) mean the server cannot be reached for now: writes and deletes are queued.
// Any other error is real and is thrown, never queued.

import { NetworkUnavailable } from '../interface/contract.js';
import { byteLength } from '../../core/bytes.js';
import { unwritable } from '../../core/coding.js';

/**
 * @typedef {{ path: string, base: string | null, mine: string | null, theirs: string | null, theirsVersion: string | null }} SyncConflict
 * @typedef {{ synced: string[], conflicts: SyncConflict[], pending: number, offline: boolean, error?: string }} SyncResult
 */

/** The server cannot take the request now: no network, or it answered with a 5xx status. */
const unreachable = (e) => e instanceof NetworkUnavailable || (typeof e?.status === 'number' && e.status >= 500);

const copy = (text, version, coding) => ({ text, version, ...(coding ? { coding } : {}) });
const kept = (base) => copy(base.text, base.version, base.coding);
const isDirty = (rec) => rec !== undefined && (rec.local !== undefined || rec.deleted === true);

/**
 * @param {{ remote: import('./local.js').Provider, cache: import('./local.js').Kv, isOnline?: () => boolean }} opts
 */
export function createCachedProvider({ remote, cache, isOnline = () => true, log = () => {} }) {
  const attempt = (fn) => {
    if (!isOnline()) throw new NetworkUnavailable();
    return fn();
  };
  const put = (path, value) => cache.update(path, () => ({ write: value, result: undefined }));
  const drop = (path) => cache.update(path, () => ({ remove: true, result: undefined }));

  const provider = {
    /** `cached` answers from the saved copy when there is one, without asking the server (the caller checks later). */
    async read(path, { cached = false } = {}) {
      const rec = await cache.get(path);
      if (rec?.deleted) return null;
      log(`read ${path}: saved copy ${rec ? `${rec.local !== undefined ? 'with unsaved changes' : rec.base ? 'of the server file' : 'without text'}` : 'none'}${cached ? ', answered from it if there is one' : ''}`);
      if (rec?.local !== undefined) return copy(rec.local, rec.token, rec.coding);
      const damaged = rec?.base && rec.base.coding === undefined && /[\ufffd\r]/.test(rec.base.text ?? ''); // kept before encodings were read: it may not be what the server has
      if (cached && rec?.base && !damaged) return kept(rec.base);
      try {
        const known = rec?.base?.coding === undefined ? undefined : rec.base.etag ?? rec.base.version;
        const r = await attempt(() => remote.read(path, known ? { etag: known } : undefined));
        if (r?.notModified) { log(`read ${path}: not modified, saved copy used`); return kept(rec.base); }
        log(`read ${path}: ${r ? `${r.text.length} characters from the server` : 'not on the server'}`);
        if (r) await put(path, { base: { ...r, coding: r.coding ?? null }, seq: rec?.seq ?? 0 });
        else if (rec) await drop(path);
        return r;
      } catch (e) {
        log(`read ${path}: failed, ${e?.name}: ${e?.message}`);
        if (unreachable(e) && rec?.base) return kept(rec.base);
        throw e;
      }
    },

    /** History is read from the remote only; offline is an error. */
    readAt: (path, ref) => attempt(() => remote.readAt(path, ref)),
    commits: (path, opts) => attempt(() => remote.commits(path, opts)),
    changes: (sha, path) => attempt(() => remote.changes(sha, path)),
    commitOf: (ref) => attempt(() => remote.commitOf(ref)),

    /** Bytes are never cached here (the app keeps pictures in its own cache); offline is an error. */
    readBytes: (path) => attempt(() => remote.readBytes(path)),

    /** Bytes go straight to the remote; offline is an error. */
    writeBytes: (path, blob) => attempt(() => remote.writeBytes(path, blob)),

    async write(path, text, { baseVersion, coding } = {}) {
      const rec = await cache.get(path);
      if (rec?.local !== undefined && baseVersion !== rec.token) {
        return { ok: false, conflict: { theirs: rec.local, theirsVersion: rec.token } };
      }
      if (rec?.deleted && baseVersion !== undefined) return { ok: false, conflict: { theirs: null, theirsVersion: null } };
      const pushBase = isDirty(rec) ? rec.base?.version : baseVersion;
      try {
        const r = await attempt(() => remote.write(path, text, { baseVersion: pushBase, ...(coding ? { coding } : {}) }));
        if (r.ok) await put(path, { base: { text, version: r.version, coding: coding ?? null }, seq: rec?.seq ?? 0 });
        return r;
      } catch (e) {
        if (!unreachable(e)) throw e;
        const seq = (rec?.seq ?? 0) + 1;
        const token = `local:${seq}`;
        const base = rec?.base ?? (baseVersion !== undefined ? { text: null, version: baseVersion } : null);
        await put(path, { base, local: text, ...(coding ? { coding } : {}), token, seq });
        return { ok: true, version: token };
      }
    },

    async entries(prefix = '', options) {
      const keys = (await cache.keys()).filter((k) => k.startsWith(prefix));
      const recs = new Map(await Promise.all(keys.map(async (k) => [k, await cache.get(k)])));
      const sizeOf = (r) => { const t = r.local ?? r.base?.text; return typeof t === 'string' ? byteLength(t) : null; };
      const deleted = new Set(keys.filter((k) => recs.get(k).deleted));
      let found;
      try {
        found = await attempt(() => remote.entries(prefix, options));
      } catch (e) {
        if (!unreachable(e)) throw e;
        found = keys.map((path) => ({ path, size: sizeOf(recs.get(path)) }));
      }
      const byPath = new Map(found.map((e) => [e.path, e]));
      for (const [path, r] of recs) {
        const queuedNew = r.base === null && r.local !== undefined;
        if (queuedNew || (r.local !== undefined && byPath.has(path))) byPath.set(path, { path, size: sizeOf(r) });
      }
      return [...byPath.values()].filter((e) => !deleted.has(e.path)).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    },

    async list(prefix = '') {
      return (await provider.entries(prefix)).map((e) => e.path);
    },

    async remove(path) {
      const rec = await cache.get(path);
      try {
        await attempt(() => remote.remove(path));
        await drop(path);
      } catch (e) {
        if (!unreachable(e)) throw e;
        if (rec?.base?.version) await put(path, { base: rec.base, deleted: true, seq: rec.seq ?? 0 });
        else await drop(path);
      }
    },

    /** Throws when the server cannot be asked now, or when changes to one of these files are still waiting to be sent. */
    async ready(...paths) {
      if (!isOnline()) throw new NetworkUnavailable();
      for (const path of paths) if (isDirty(await cache.get(path))) throw new Error(`${path} has changes that are not sent yet`);
    },

    /** Renames on the server, never queued; the saved copy goes along. */
    async move(from, to, opts) {
      await provider.ready(from, to);
      const r = await remote.move(from, to, opts);
      if (!r.ok) return r;
      const rec = await cache.get(from);
      if (rec?.base?.version === r.was) { const { etag, ...base } = rec.base; await put(to, { base: { ...base, version: r.version }, seq: 0 }); } else await drop(to);
      await drop(from);
      return r;
    },

    /** The saved copies: path, size, and whether changes are waiting to be sent. */
    async saved() {
      const out = [];
      for (const path of (await cache.keys()).sort()) {
        const rec = await cache.get(path);
        const t = rec?.local ?? rec?.base?.text;
        out.push({ path, size: typeof t === 'string' ? byteLength(t) : null, unsent: isDirty(rec) });
      }
      return out;
    },

    /** Drops the saved copies of these paths, and with them anything still waiting to be sent for them. The server is not touched. */
    async forget(paths) {
      for (const path of paths) await drop(path);
    },

    /** What is waiting to be sent. */
    async pending() {
      const out = [];
      for (const path of (await cache.keys()).sort()) {
        const rec = await cache.get(path);
        if (isDirty(rec)) out.push({ path, kind: rec.deleted ? 'delete' : 'write' });
      }
      return out;
    },

    /**
     * Send everything waiting. A file the server changed meanwhile comes back as a conflict
     * (with the base, mine and theirs texts) and stays queued until resolved or discarded.
     * @returns {Promise<SyncResult>}
     */
    async sync() {
      /** @type {SyncResult} */
      const out = { synced: [], conflicts: [], pending: 0, offline: false };
      for (const { path } of await provider.pending()) {
        const rec = await cache.get(path);
        try {
          if (rec.deleted) {
            const cur = await attempt(() => remote.read(path));
            if (!cur) { await drop(path); out.synced.push(path); }
            else if (cur.version === rec.base?.version) { await attempt(() => remote.remove(path)); await drop(path); out.synced.push(path); }
            else out.conflicts.push({ path, base: rec.base?.text ?? null, mine: null, theirs: cur.text, theirsVersion: cur.version });
          } else {
            const r = await attempt(() => remote.write(path, rec.local, { baseVersion: rec.base?.version, ...(rec.coding ? { coding: rec.coding } : {}) }));
            if (r.ok) { await put(path, { base: { text: rec.local, version: r.version, coding: rec.coding ?? null }, seq: rec.seq }); out.synced.push(path); }
            else out.conflicts.push({ path, base: rec.base?.text ?? null, mine: rec.local, theirs: r.conflict.theirs, theirsVersion: r.conflict.theirsVersion });
          }
        } catch (e) {
          if (!unreachable(e)) throw e;
          out.offline = true;
          if (!(e instanceof NetworkUnavailable)) out.error = e.message;
          break;
        }
      }
      out.pending = (await provider.pending()).length;
      return out;
    },

    /**
     * Settle a conflict with the text the user chose (mine, or a merge). Sends it against the
     * server version the conflict reported. A further change on the server returns a new conflict.
     */
    async resolve(path, text, theirsVersion) {
      const rec = await cache.get(path);
      const coding = unwritable(text, rec?.coding).length ? undefined : rec?.coding; // a merge can hold letters that the encoding of mine has not
      const r = await attempt(() => remote.write(path, text, { baseVersion: theirsVersion ?? undefined, ...(coding ? { coding } : {}) }));
      if (r.ok) await put(path, { base: { text, version: r.version, coding: coding ?? null }, seq: rec?.seq ?? 0 });
      return r;
    },

    /** Keep theirs: forget the local change or queued delete; the next read takes the server copy. */
    async discard(path) { await drop(path); },
  };
  return provider;
}
