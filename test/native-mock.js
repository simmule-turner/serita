// A stand-in for the Android shell: the same bridge methods (shells/BRIDGE.md) answered from memory.
// Tests queue what the user "picks" with mock.willPickFolder and mock.willPickFile, then call the interface as the app does.

import { makeBridge } from '../app/interface/bridge.js';

const enc = new TextEncoder();
const dec = new TextDecoder();
const strict = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const b64 = (bytes) => Buffer.from(bytes).toString('base64');
const MAX_READ = 16 * 1024 * 1024; // the most bytes of one file the shell reads
const fromB64 = (s) => new Uint8Array(Buffer.from(s, 'base64'));

/**
 * @param {{ capabilities?: Record<string, { available: boolean, reason?: string }> }} [opts]
 */
export function createMockShell(opts = {}) {
  let clock = 1000;
  const tick = () => ++clock;
  const files = new Map(); // a picked file: key -> { bytes, mtime }
  const folders = new Map(); // a granted folder: label -> Map(relative path -> { bytes, mtime })
  const picks = { folders: [], files: [], save: [] };
  const incoming = [];
  const vault = { text: null, lost: false, fails: false };
  const log = { notifications: new Map(), links: [], clip: '', saved: [], opened: [] };
  const caps = {
    notify: { available: true }, links: { available: true }, clipboard: { available: true }, files: { available: true },
    ...opts.capabilities,
  };
  const version = (f) => `${f.mtime}:${f.bytes.length}`;
  const fail = (code, message, capability) => { throw Object.assign(new Error(message), { code, capability }); };
  const where = (path) => {
    if (files.has(path)) return { kind: 'file', key: path, map: files, name: path };
    const slash = path.indexOf('/');
    if (slash > 0 && folders.has(path.slice(0, slash))) return { kind: 'folder', map: folders.get(path.slice(0, slash)), name: path.slice(slash + 1), key: path.slice(slash + 1), label: path.slice(0, slash) };
    return null;
  };
  /** A file as the shell sends it: text when it is plain UTF-8, else its bytes. */
  const content = (f, asText, asBytes) => { let t = null; try { t = strict.decode(f.bytes); } catch { /* not UTF-8 */ } return t !== null && !t.startsWith('\ufeff') ? { [asText]: t } : { [asBytes]: b64(f.bytes) }; };
  const conflict = (f) => ({ ok: false, conflict: { ...(f ? content(f, 'theirs', 'theirsBase64') : { theirs: null }), theirsVersion: f ? version(f) : null } });

  const KEY = 'mock-key-0001';
  const methods = {
    hello: () => ({ platform: 'android', version: 'mock', key: KEY, capabilities: caps }),
    'fs.pickFile': ({ mode, suggestedName }) => {
      const next = picks.files.shift();
      if (next === undefined || next === null) return null;
      let key = next.name ?? suggestedName ?? 'file.org';
      const base = key;
      for (let n = 2; files.has(key); n++) key = `${base}<${n}>`;
      files.set(key, { bytes: enc.encode(next.text ?? ''), mtime: tick() });
      return { path: key };
    },
    'fs.pickFolder': () => {
      const next = picks.folders.shift();
      if (!next) return null;
      let label = next.label;
      for (let n = 2; folders.has(label); n++) label = `${next.label}<${n}>`;
      folders.set(label, new Map(Object.entries(next.files ?? {}).map(([p, t]) => [p, { bytes: enc.encode(t), mtime: tick() }])));
      return { path: label };
    },
    'fs.read': ({ path }) => {
      const w = where(path);
      const f = w?.map.get(w.key);
      if (f && f.bytes.length > MAX_READ) fail('error', 'the file is larger than 16 MB, which is more than this app opens');
      return f ? { ...content(f, 'text', 'base64'), version: version(f) } : null;
    },
    'fs.readBytes': ({ path }) => {
      const w = where(path);
      const f = w?.map.get(w.key);
      if (f && f.bytes.length > MAX_READ) fail('error', 'the file is larger than 16 MB, which is more than this app opens');
      return f ? { base64: b64(f.bytes) } : null;
    },
    'fs.write': ({ path, text, base64, baseVersion }) => {
      const w = where(path);
      if (!w) fail('unavailable', `${path} is not in a folder or file the user granted`, 'storage');
      const f = w.map.get(w.key);
      if (w.kind === 'file' && !f) fail('missing', 'the file is gone');
      if ((f ? version(f) : undefined) !== baseVersion) return conflict(f);
      const next = { bytes: base64 === undefined ? enc.encode(text) : fromB64(base64), mtime: tick() };
      w.map.set(w.key, next);
      return { ok: true, version: version(next) };
    },
    'fs.writeBytes': ({ path, base64 }) => {
      const w = where(path);
      if (!w || w.kind !== 'folder') fail('unavailable', 'attachments are written into a granted folder', 'storage');
      if (w.map.has(w.key)) return { ok: false, exists: true };
      w.map.set(w.key, { bytes: fromB64(base64), mtime: tick() });
      return { ok: true };
    },
    'fs.entries': ({ prefix, shallow }) => {
      const all = [];
      for (const [k, f] of files) all.push({ path: k, size: f.bytes.length });
      for (const [label, m] of folders) for (const [p, f] of m) all.push({ path: `${label}/${p}`, size: f.bytes.length });
      const under = all.filter((e) => e.path.startsWith(prefix));
      if (!shallow) return under.sort((a, b) => (a.path < b.path ? -1 : 1));
      const dir = prefix.includes('/') ? prefix.slice(0, prefix.lastIndexOf('/') + 1) : '';
      const seen = new Map();
      for (const e of under) {
        const rest = e.path.slice(dir.length);
        const slash = rest.indexOf('/');
        if (slash < 0) seen.set(e.path, e);
        else seen.set(`${dir}${rest.slice(0, slash)}/`, { path: `${dir}${rest.slice(0, slash)}/`, size: null, folder: true });
      }
      return [...seen.values()].sort((a, b) => (a.path < b.path ? -1 : 1));
    },
    'fs.rename': ({ path, name, replace }) => {
      const w = where(path);
      if (!w || w.kind === 'file') fail('unavailable', 'a file you opened by itself is not renamed from here', 'storage');
      const f = w.map.get(w.key);
      if (!f) return { ok: false, reason: 'missing' };
      const to = w.key.replace(/[^/]*$/, name);
      if (w.map.has(to) && !replace) return { ok: false, reason: 'exists' };
      w.map.delete(w.key);
      w.map.set(to, f);
      return { ok: true, was: version(f), version: version(f) };
    },
    'fs.remove': ({ path }) => {
      const w = where(path);
      if (!w) return null;
      if (w.kind === 'file') fail('unavailable', 'a file picked with Open is not deleted from here', 'storage');
      w.map.delete(w.key);
      return null;
    },
    'notify.schedule': ({ id, at, title, body, alarm }) => { log.notifications.set(id, { at, title, body, ...(alarm ? { alarm } : {}) }); return null; },
    'notify.cancel': ({ id }) => { log.notifications.delete(id); return null; },
    'secrets.read': () => ({ text: vault.lost ? null : vault.text, lost: vault.lost }),
    'secrets.info': () => ({ key: vault.text === null ? null : 'secure hardware' }),
    'secrets.write': ({ text }) => { if (vault.fails) fail('error', 'no room'); vault.text = text; vault.lost = false; return null; },
    'intents.take': () => incoming.splice(0),
    'links.openAll': ({ urls }) => { log.links.push(...urls); return { browser: 'org.test.browser' }; },
    'links.open': ({ url }) => { log.links.push(url); return null; },
    'clipboard.read': () => ({ text: log.clip }),
    'clipboard.write': ({ text }) => { log.clip = text; return null; },
    'files.openBytes': ({ name, base64 }) => { log.opened.push({ name, text: Buffer.from(base64, 'base64').toString('utf8') }); return null; },
    'files.saveBytes': ({ name, base64 }) => {
      const ok = picks.save.shift();
      if (ok) log.saved.push({ name, text: Buffer.from(base64, 'base64').toString('utf8') });
      return { saved: Boolean(ok) };
    },
    'files.pickFolder': () => methods['fs.pickFolder'](),
  };

  let bridge;
  const post = (json) => {
    const { id, method, args, key } = JSON.parse(json);
    queueMicrotask(() => {
      try {
        if (method !== 'hello' && key !== KEY) fail('denied', 'the request does not carry the key from hello');
        const fn = methods[method];
        if (!fn) fail('unknown', `unknown method ${method}`);
        bridge.shell.reply(id, true, fn(args ?? {}));
      } catch (e) {
        bridge.shell.reply(id, false, { code: e.code ?? 'error', message: e.message, ...(e.capability ? { capability: e.capability } : {}) });
      }
    });
  };
  bridge = makeBridge(post);
  return {
    bridge,
    /** A request as a frame that never saw the key would post it. */
    postWithoutKey: (method, args = {}) => new Promise((resolve) => { const id = 9000 + Math.floor(Math.random() * 999); const wait = bridge.shell.reply; bridge.shell.reply = (rid, ok, payload) => { if (rid !== id) return wait(rid, ok, payload); bridge.shell.reply = wait; resolve({ ok, payload }); }; post(JSON.stringify({ id, method, args })); }),
    log,
    state: { files, folders, vault },
    willPickFolder: (label, filesIn = {}) => picks.folders.push({ label, files: filesIn }),
    willPickFile: (name, text = '') => picks.files.push({ name, text }),
    willPickSave: (ok = true) => picks.save.push(ok),
    /** What the interface needs: the bridge with the shell's hello answer. */
    async connect() { return { call: bridge.call, on: bridge.on, info: await bridge.call('hello') }; },
    /** Another app opens a file with the app ("Open with"): the shell grants it as a picked file and queues it. */
    sendOpen(name, text) {
      let key = name;
      for (let n = 2; files.has(key); n++) key = `${name}<${n}>`;
      files.set(key, { bytes: enc.encode(text), mtime: tick() });
      incoming.push({ kind: 'open', path: key });
      bridge.shell.event('intent');
      return key;
    },
    /** Another app shares text to the app. */
    sendShare(text) { incoming.push({ kind: 'share', text }); bridge.shell.event('intent'); },
    /** A change made outside the app, such as another app editing a granted file. */
    touch(path, text) { const w = where(path); w.map.set(w.key, { bytes: enc.encode(text), mtime: tick() }); },
  };
}
