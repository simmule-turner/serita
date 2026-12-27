// The app interface inside a native shell. Storage in local app storage, GitHub and WebDAV is the browser's; what the shell adds is real
// files and folders (the device provider), reminders that arrive while the app is closed, link handlers, the clipboard and the file pickers.
// Every call goes through the bridge (app/interface/bridge.js); a capability the shell reports unavailable throws CapabilityUnavailable.

import { createBrowserInterface } from './browser.js';
import { CapabilityUnavailable } from './contract.js';

/** Base64 in and out, in pieces so a large attachment does not overflow the call stack. */
const toBase64 = async (blob) => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromBase64 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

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
    async read(path) { return call('fs.read', { path }); },
    async readBytes(path) {
      const r = await call('fs.readBytes', { path });
      return r ? new Blob([fromBase64(r.base64)]) : null;
    },
    async write(path, text, { baseVersion } = {}) { return call('fs.write', { path, text, ...(baseVersion !== undefined ? { baseVersion } : {}) }); },
    async writeBytes(path, blob) { return call('fs.writeBytes', { path, base64: await toBase64(blob) }); },
    async entries(prefix = '', options = {}) { return call('fs.entries', { prefix, shallow: Boolean(options.shallow) }); },
    async list(prefix = '') { return (await provider.entries(prefix)).map((e) => e.path); },
    async remove(path) { await call('fs.remove', { path }); },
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
      /** Several web pages at once: false for one that was asked for too late, when the browser already covered the app, else null. `how` is for testing. */
      async openAll(urls, how = {}) { need('links'); const r = await call('links.openAll', { urls, ...how }); return urls.map((_, i) => (r.onScreen[i] === false ? false : null)); },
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
