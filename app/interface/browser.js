// Browser implementation of the app interface.
// Storage is routed by provider name to the providers it is given. A provider that is not
// configured reports itself unavailable; nothing stands in for it.
// Everything the browser may or may not have comes in through `env`, so it can be tested.

import { CAPABILITIES, CapabilityUnavailable } from './contract.js';
import { parseName, formatName, PROVIDERS } from '../../core/names.js';
import { isArmored } from '../../core/openpgp.js';

const REASONS = Object.freeze({
  notify: 'the browser cannot deliver reminders while the app is closed; the native apps can',
  files: 'this browser cannot open folders on the device; the Android and iOS apps can',
  script: 'running source blocks arrives in a later release',
});

/**
 * @param {{
 *   providers: Partial<Record<string, import('../storage/local.js').Provider>>,
 *   env?: any,
 *   now?: () => Date,
 * }} opts
 * @returns {import('./contract.js').AppInterface}
 */
export function createBrowserInterface({ providers, env = globalThis, now = () => new Date() }) {
  const watchers = new Map();
  // A watcher hears the writes and removals of this tab, and those of other tabs of the app (its second argument is true for those).
  const emit = (name, external = false) => { for (const cb of watchers.get(name) ?? []) cb(name, external); };
  const channel = typeof env.BroadcastChannel === 'function' ? new env.BroadcastChannel('serita-storage') : null;
  if (channel) channel.onmessage = (e) => { if (typeof e.data?.name === 'string') emit(e.data.name, true); };
  const changed = (name) => { emit(name); channel?.postMessage({ name }); };

  const provider = (p) => {
    const impl = providers[p];
    if (!impl) throw new CapabilityUnavailable('storage', `the ${p} provider is not configured`);
    return impl;
  };
  const resolve = (name) => { const { provider: p, path } = parseName(name); return { p, path, impl: provider(p), full: formatName(p, path) }; };

  const hasClipboard = typeof env.navigator?.clipboard?.writeText === 'function' && typeof env.navigator?.clipboard?.readText === 'function';
  const hasLinks = typeof env.open === 'function';
  const hasFiles = typeof env.showDirectoryPicker === 'function';
  const available = { storage: true, clock: true, notify: false, links: hasLinks, clipboard: hasClipboard, files: hasFiles, script: false };
  const need = (cap) => { if (!available[cap]) throw new CapabilityUnavailable(cap, REASONS[cap]); };

  async function entries(prefix = '', options) {
    const providerOnly = prefix.endsWith(':') && PROVIDERS.includes(prefix.slice(0, -1));
    const targets = prefix === ''
      ? Object.keys(providers).map((p) => ({ p, rest: '' }))
      : providerOnly ? [{ p: prefix.slice(0, -1), rest: '' }]
        : [(({ provider: p, path }) => ({ p, rest: path }))(parseName(prefix))];
    const out = [];
    for (const { p, rest } of targets) {
      for (const e of await provider(p).entries(rest, options)) out.push({ name: formatName(p, e.path), size: e.size, ...(e.folder ? { folder: true } : {}) });
    }
    return out.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  }

  /** Whether files of this name can be renamed: their storage must be able to delete one. */
  const movable = ({ impl, path }) => Boolean(impl.move) && (impl.movable?.(path) ?? true);
  const needMovable = (x) => { if (!movable(x)) throw new CapabilityUnavailable('storage', `${x.path} is a file picked on the device, which cannot be renamed or moved from here`); };
  /** Writes what was read from one file to another: { ok, version }, or { ok: false, reason: 'exists' }. The text and its encoding give the same bytes back. */
  async function place(from, src, to, replace) {
    if (to.p === 'local' && (src.text.includes('\0') || (/\.gpg$/i.test(from.path) && !isArmored(src.text)))) throw new CapabilityUnavailable('storage', `app storage keeps only text files, and ${from.path} is not one`);
    const there = await to.impl.read(to.path);
    if (there && !replace) return { ok: false, reason: 'exists' };
    const r = await to.impl.write(to.path, src.text, { ...(there ? { baseVersion: there.version } : {}), ...(src.coding ? { coding: src.coding } : {}) });
    return r.ok ? r : { ok: false, reason: 'exists' };
  }
  /** Moves a file where no single step does it: the copy is read back before the original is removed, so a failure on the way leaves the original. */
  async function carry(from, to, replace) {
    await from.impl.ready?.(from.path);
    await to.impl.ready?.(to.path);
    const src = await from.impl.read(from.path);
    if (!src) return { ok: false, reason: 'missing' };
    const r = await place(from, src, to, replace);
    if (!r.ok) return r;
    await to.impl.ready?.(to.path); // a write that was only queued is not a copy yet
    if ((await to.impl.read(to.path))?.text !== src.text) throw new Error(`${to.path} was not written whole; ${from.path} is still there`);
    await from.impl.remove(from.path);
    return { ok: true, was: src.version, version: r.version };
  }

  return {
    capabilities: () => Object.fromEntries(CAPABILITIES.map((c) =>
      [c, available[c] ? { available: true } : { available: false, reason: REASONS[c] ?? 'not available in this browser' }])),

    storage: {
      async read(name, opts) { const { path, impl } = resolve(name); return impl.read(path, opts); },
      /** The bytes of a file as a Blob; null when it does not exist or its provider has no byte reads (today GitHub, WebDAV and files on this device). */
      async readBytes(name) { const { path, impl } = resolve(name); return impl.readBytes ? impl.readBytes(path) : null; },
      /** Creates a file from bytes; an existing file is never replaced. Only GitHub and WebDAV keep bytes. */
      async writeBytes(name, blob) {
        const { path, impl, full } = resolve(name);
        if (!impl.writeBytes) throw new CapabilityUnavailable('storage', 'this storage keeps only text files; attachments need GitHub or WebDAV');
        const r = await impl.writeBytes(path, blob);
        if (r.ok) changed(full);
        return r;
      },
      async write(name, text, opts) {
        const { path, impl, full } = resolve(name);
        const r = await impl.write(path, text, opts);
        if (r.ok) changed(full);
        return r;
      },
      entries,
      async list(prefix = '') {
        return (await entries(prefix)).map((e) => e.name);
      },
      async remove(name) {
        const { path, impl, full } = resolve(name);
        await impl.remove(path);
        changed(full);
      },
      /** Whether `move` can take this file away from where it is. */
      canMove: (name) => movable(resolve(name)),
      async move(name, to, { replace = false } = {}) {
        const [a, b] = [resolve(name), resolve(to)];
        needMovable(a); needMovable(b);
        const r = a.p === b.p && (a.impl.renames?.(a.path, b.path) ?? true) ? await a.impl.move(a.path, b.path, { replace }) : await carry(a, b, replace);
        if (r.ok) { changed(a.full); changed(b.full); }
        return r;
      },
      async copy(name, to, { replace = false } = {}) {
        const [a, b] = [resolve(name), resolve(to)];
        const src = await a.impl.read(a.path);
        if (!src) return { ok: false, reason: 'missing' };
        const r = await place(a, src, b, replace);
        if (r.ok) changed(b.full);
        return r;
      },
      watch(name, cb) {
        const { full } = resolve(name);
        if (!watchers.has(full)) watchers.set(full, new Set());
        watchers.get(full).add(cb);
        return () => watchers.get(full).delete(cb);
      },
      providers: () => [...PROVIDERS],
    },

    clock: {
      now,
      timeZone: () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    },

    notify: {
      async schedule() { need('notify'); },
      async cancel() { need('notify'); },
    },

    links: {
      /** Opens a web address in a new page. False when the browser held it back, which it says only when asked for the page itself; the page is then cut off from this one. */
      async open(url) { need('links'); const page = env.open(url, '_blank'); if (page) page.opener = null; return Boolean(page); },
      async openAll(urls) { return Promise.all(urls.map((u) => this.open(u))); },
    },

    clipboard: {
      async read() { need('clipboard'); return env.navigator.clipboard.readText(); },
      async write(text) { need('clipboard'); await env.navigator.clipboard.writeText(text); },
    },

    files: {
      /** Hands the browser a file to download: it goes to the browser's download folder, so there is no way to back out. */
      async save(name, blob) {
        const doc = env.document;
        if (!doc || typeof env.URL?.createObjectURL !== 'function') throw new CapabilityUnavailable('files', REASONS.files);
        const url = env.URL.createObjectURL(blob);
        const a = doc.createElement('a');
        a.href = url; a.download = name;
        doc.body.append(a); a.click(); a.remove();
        env.setTimeout(() => env.URL.revokeObjectURL(url), 10000);
        return true;
      },
      /** Shows a file the browser can show in another window; any other file is saved. */
      async open(name, blob) {
        if (!/^(image|audio|video|text)\//.test(blob.type) && !/pdf/.test(blob.type)) return this.save(name, blob);
        if (typeof env.open !== 'function' || typeof env.URL?.createObjectURL !== 'function') throw new CapabilityUnavailable('files', REASONS.files);
        const url = env.URL.createObjectURL(blob);
        env.open(url, '_blank', 'noopener');
        env.setTimeout(() => env.URL.revokeObjectURL(url), 60000);
        return true;
      },
      /** Asks the browser for a folder; its files then appear as `device:name/path/inside`. Resolves with the folder's name here, or null. */
      async pickFolder() {
        need('files');
        return provider('device').pickFolder();
      },
    },

    script: { async run() { need('script'); } },
  };
}
