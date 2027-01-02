// The app interface inside a native shell. Storage in local app storage, GitHub and WebDAV is the browser's; what the shell adds is real
// files and folders (the device provider), reminders that arrive while the app is closed, link handlers, the clipboard and the file pickers.
// Every call goes through the bridge (app/interface/bridge.js); a capability the shell reports unavailable throws CapabilityUnavailable.

import { decodeBytes, decodeText, encodeText } from '../../core/coding.js';
import { createBrowserInterface } from './browser.js';
import { CapabilityUnavailable } from './contract.js';

/** Base64 in and out, in pieces so a large attachment does not overflow the call stack. */
const toBase64 = async (blob) => bytesToBase64(new Uint8Array(await blob.arrayBuffer()));
const bytesToBase64 = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromBase64 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const folderOf = (path) => path.slice(0, path.lastIndexOf('/') + 1);
/** The text of a file as the shell sends it: as text when it is plain UTF-8, else its bytes. */
const said = (text, base64) => (typeof base64 === 'string' ? decodeBytes(fromBase64(base64)) : decodeText(text));

/**
 * The device provider of a shell: files the user picked and folders the user granted, named `label/path/inside`.
 * @param {(method: string, args?: object) => Promise<any>} call
 */
export function createNativeDeviceProvider(call) {
  const provider = {
    /** Asks the shell to let the user choose a file to open; resolves with its name here, or null. */
    async pickOpen() { return (await call('fs.pickFile', { mode: 'open' }))?.path ?? null; },
    async pickSave(suggestedName) { return (await call('fs.pickFile', { mode: 'save', suggestedName }))?.path ?? null; },
    /** Asks for a folder; its files appear under the folder's name. */
    async pickFolder() { return (await call('fs.pickFolder'))?.path ?? null; },
    async read(path) { const r = await call('fs.read', { path }); return r && { ...said(r.text, r.base64), version: r.version }; },
    async readBytes(path) {
      const r = await call('fs.readBytes', { path });
      return r ? new Blob([fromBase64(r.base64)]) : null;
    },
    async write(path, text, { baseVersion, coding } = {}) {
      const r = await call('fs.write', { path, ...(coding ? { base64: bytesToBase64(encodeText(text, coding)) } : { text }), ...(baseVersion !== undefined ? { baseVersion } : {}) });
      return r.ok ? r : { ok: false, conflict: { theirs: r.conflict.theirsVersion === null ? null : said(r.conflict.theirs, r.conflict.theirsBase64).text, theirsVersion: r.conflict.theirsVersion } };
    },
    async writeBytes(path, blob) { return call('fs.writeBytes', { path, base64: await toBase64(blob) }); },
    async entries(prefix = '', options = {}) { return call('fs.entries', { prefix, shallow: Boolean(options.shallow) }); },
    async list(prefix = '') { return (await provider.entries(prefix)).map((e) => e.path); },
    async remove(path) { await call('fs.remove', { path }); },
    /** Only files inside a folder that was granted: a file picked by itself has no place beside it that the app may use. */
    movable: (path) => /^[^/]+\/.*[^/]$/.test(path),
    /** The shell renames a file where it is; into another folder the interface copies it, checks the copy and removes the original. */
    renames: (from, to) => folderOf(from) === folderOf(to),
    async move(from, to, { replace = false } = {}) { return call('fs.rename', { path: from, name: to.slice(folderOf(to).length), replace }); },
  };
  return provider;
}

/**
 * @param {{ providers: Record<string, any>, bridge: { call: Function, on: Function, info: any }, env?: any, now?: () => Date }} opts
 *   `providers` is the browser's set; its device provider is replaced by the shell's.
 * @returns {import('./contract.js').AppInterface}
 */
export function createNativeInterface({ providers, bridge, env = globalThis, now }) {
  const { call, info } = bridge;
  const device = createNativeDeviceProvider(call);
  providers.device = device;
  const base = createBrowserInterface({ providers, env, now });
  const caps = info.capabilities ?? {};
  const has = (c) => caps[c]?.available === true;
  const need = (c) => { if (!has(c)) throw new CapabilityUnavailable(c, caps[c]?.reason ?? 'the app on this device does not provide it'); };
  return {
    ...base,
    capabilities: () => ({
      ...base.capabilities(),
      ...Object.fromEntries(['notify', 'links', 'clipboard', 'files'].map((c) => [c, has(c) ? { available: true } : { available: false, reason: caps[c]?.reason ?? 'the app on this device does not provide it' }])),
    }),
    notify: {
      async schedule({ id, at, title, body, alarm }) { need('notify'); await call('notify.schedule', { id, at: at.getTime(), title, ...(body !== undefined ? { body } : {}), ...(alarm ? { alarm: true } : {}) }); },
      async cancel(id) { need('notify'); await call('notify.cancel', { id }); },
    },
    /** What other apps hand to the shell since the last take: [{kind: 'open', path}, {kind: 'share', text}]; onArrive runs when something new comes. */
    incoming: { take: () => call('intents.take'), onArrive: (cb) => bridge.on('intent', cb) },
    /** Null: the shell handed the address on, and what the browser did with it is not known. */
    links: {
      async open(url) { need('links'); await call('links.open', { url }); return null; },
      /**
       * Several web pages at once. True: the default browser took them; null when there is none and Android asked, so what became of them is not known.
       * iOS says for each page whether it was opened.
       */
      async openAll(urls) { need('links'); const { browser, opened } = await call('links.openAll', { urls }); return opened ?? urls.map(() => (browser === null ? null : true)); },
    },
    clipboard: {
      async read() { need('clipboard'); return (await call('clipboard.read')).text; },
      async write(text) { need('clipboard'); await call('clipboard.write', { text }); },
    },
    files: {
      async open(name, blob) { need('files'); await call('files.openBytes', { name, base64: await toBase64(blob) }); return true; },
      async save(name, blob) { need('files'); return (await call('files.saveBytes', { name, base64: await toBase64(blob) })).saved; },
      async pickFolder() { need('files'); return device.pickFolder(); },
    },
    platform: info.platform,
  };
}
