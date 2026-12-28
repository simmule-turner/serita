// Files on the device itself, reached through the browser's file picker (File System Access API).
// The browser only reaches files the user picks, so a picked file's handle is kept (in the key-value
// store, by name) and the file is read and written through it. A file's version is its last-modified
// time, so a save is refused when the file changed on disk since it was read.
// Names are the file's own name; a second, different file with the same name gets "<2>", "<3>", ...
// A folder the user picked is kept the same way, under its own name; the files in it are `name/path/inside`, as in the native apps.

import { decodeBytes, encodeText } from '../../core/coding.js';
import { CapabilityUnavailable } from '../interface/contract.js';

/**
 * @param {{ kv: import('./local.js').Kv, env?: any }} opts
 * @returns {import('./local.js').Provider & { pickOpen(): Promise<string|null>, pickSave(suggestedName: string): Promise<string|null>, pickFolder(): Promise<string|null> }}
 */
export function createDeviceProvider({ kv, env = globalThis }) {
  const need = () => {
    if (typeof env.showOpenFilePicker !== 'function' || typeof env.showSaveFilePicker !== 'function') {
      throw new CapabilityUnavailable('storage', 'this browser cannot open and save files on the device');
    }
  };
  const needFolders = () => {
    if (typeof env.showDirectoryPicker !== 'function') throw new CapabilityUnavailable('files', 'this browser cannot open folders on the device; the Android and iOS apps can');
  };
  const cancelled = (e) => e?.name === 'AbortError';
  const version = (file) => String(file.lastModified);

  async function grant(handle, mode) {
    if ((await handle.queryPermission({ mode })) === 'granted') return;
    if ((await handle.requestPermission({ mode })) !== 'granted') {
      throw new CapabilityUnavailable('storage', 'permission to use this file was not given');
    }
  }

  async function register(handle, folder = false) {
    for (const key of await kv.keys()) {
      const rec = await kv.get(key);
      if (rec && await rec.handle.isSameEntry(handle)) return key;
    }
    let key = handle.name;
    for (let n = 2; await kv.get(key); n++) key = `${handle.name}<${n}>`;
    await kv.update(key, () => ({ write: folder ? { handle, folder: true } : { handle }, result: undefined }));
    return key;
  }

  async function picked(pick) {
    need();
    try {
      const r = await pick();
      return await register(Array.isArray(r) ? r[0] : r);
    } catch (e) { if (cancelled(e)) return null; throw e; }
  }

  /** The handle of the file `path` names, and the folder record it lies in (null for a file picked on its own); a path that leads nowhere gives handle null. */
  async function locate(path, { create = false, mode = 'read' } = {}) {
    const parts = path.split('/');
    const rec = await kv.get(parts[0]);
    if (!rec) return { rec: null, handle: null };
    await grant(rec.handle, mode);
    if (!rec.folder) return parts.length === 1 ? { rec, handle: rec.handle } : { rec, handle: null };
    if (parts.length === 1) return { rec, handle: null };
    let dir = rec.handle;
    try {
      for (const d of parts.slice(1, -1)) dir = await dir.getDirectoryHandle(d, { create });
      return { rec, handle: await dir.getFileHandle(parts.at(-1), { create }) };
    } catch (e) { if (e?.name === 'NotFoundError' || e?.name === 'TypeMismatchError') return { rec, handle: null }; throw e; }
  }

  /** Every file below a folder handle, as [path, size], in name order. */
  async function walk(dir, base, out) {
    const kids = [];
    for await (const [name, handle] of dir.entries()) kids.push([name, handle]);
    for (const [name, handle] of kids.sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
      if (handle.kind === 'directory') await walk(handle, `${base}${name}/`, out);
      else out.push([`${base}${name}`, (await handle.getFile()).size]);
    }
  }

  const textOf = async (file) => decodeBytes(new Uint8Array(await file.arrayBuffer()));
  const provider = {
    async pickFolder() {
      needFolders();
      try {
        const handle = await env.showDirectoryPicker({ mode: 'readwrite' });
        return await register(handle, true);
      } catch (e) { if (cancelled(e)) return null; throw e; }
    },
    pickOpen: () => picked(() => env.showOpenFilePicker({ multiple: false })),
    pickSave: (suggestedName) => picked(() => env.showSaveFilePicker({ suggestedName })),

    async read(path) {
      const { handle } = await locate(path);
      if (!handle) return null;
      try {
        const file = await handle.getFile();
        return { ...(await textOf(file)), version: version(file) };
      } catch (e) { if (e?.name === 'NotFoundError') return null; throw e; }
    },

    async readBytes(path) {
      const { handle } = await locate(path);
      if (!handle) return null;
      try { return await handle.getFile(); } catch (e) { if (e?.name === 'NotFoundError') return null; throw e; }
    },

    async write(path, text, { baseVersion, coding } = {}) {
      const bytes = encodeText(text, coding);
      const found = await locate(path, { mode: 'readwrite' });
      if (!found.rec) throw new Error(`${path} was not picked on this device; use Open or Save as to choose it`);
      let handle = found.handle;
      if (!handle) {
        if (!found.rec.folder) throw new Error(`${path} was not picked on this device; use Open or Save as to choose it`);
        handle = (await locate(path, { create: true, mode: 'readwrite' })).handle;
        if (!handle) throw new Error(`${path} cannot be written`);
      } else {
        const cur = await handle.getFile();
        if (version(cur) !== baseVersion) return { ok: false, conflict: { theirs: (await textOf(cur)).text, theirsVersion: version(cur) } };
      }
      const w = await handle.createWritable();
      await w.write(bytes);
      await w.close();
      return { ok: true, version: version(await handle.getFile()) };
    },

    async entries(prefix = '', options = {}) {
      const all = [];
      for (const key of await kv.keys()) {
        const rec = await kv.get(key);
        if (!rec?.folder) { all.push([key, null]); continue; }
        if (!`${key}/`.startsWith(prefix) && !prefix.startsWith(`${key}/`)) continue;
        await grant(rec.handle, 'read');
        await walk(rec.handle, `${key}/`, all);
      }
      const under = all.filter(([p]) => p.startsWith(prefix)).sort((a, b) => (a[0] < b[0] ? -1 : 1));
      if (!options.shallow) return under.map(([path, size]) => ({ path, size }));
      const dir = prefix.includes('/') ? prefix.slice(0, prefix.lastIndexOf('/') + 1) : '';
      const seen = new Map();
      for (const [path, size] of under) {
        const slash = path.slice(dir.length).indexOf('/');
        if (slash < 0) seen.set(path, { path, size });
        else { const d = `${dir}${path.slice(dir.length, dir.length + slash)}/`; seen.set(d, { path: d, size: null, folder: true }); }
      }
      return [...seen.values()];
    },
    async list(prefix = '') { return (await provider.entries(prefix)).map((e) => e.path); },

    async remove() {
      throw new CapabilityUnavailable('storage', 'files on the device are not deleted from here');
    },
  };
  return provider;
}
