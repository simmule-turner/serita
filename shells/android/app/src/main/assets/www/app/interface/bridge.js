// The bridge to a native shell. The shell (Kotlin on Android) puts one object on the page, SeritaAndroid, with a post(json) method;
// each request is { id, method, args } and is answered by calling __seritaBridge.reply(id, ok, payload). Events the shell starts
// come through __seritaBridge.event(name, payload). The methods are listed in shells/BRIDGE.md.

import { CapabilityUnavailable } from './contract.js';

/**
 * @param {any} [env]
 * @returns {Promise<{ call: (method: string, args?: object) => Promise<any>, on: (name: string, cb: (payload: any) => void) => () => void, info: any } | null>}
 *   null when the page is not inside a native shell
 */
export async function connectBridge(env = globalThis) {
  const host = env.SeritaAndroid;
  if (!host || typeof host.post !== 'function') return null;
  const bridge = makeBridge((json) => host.post(json));
  env.__seritaBridge = bridge.shell;
  return { call: bridge.call, on: bridge.on, info: await bridge.call('hello') };
}

/** The client side of the bridge, for any way of posting a request: `shell` is what the host calls back. Also what the tests connect to a mock host. */
export function makeBridge(post) {
  let next = 1;
  const waiting = new Map();
  const listeners = new Map();
  const shell = {
    reply(id, ok, payload) {
      const w = waiting.get(id);
      if (!w) return;
      waiting.delete(id);
      if (ok) w.resolve(payload);
      else w.reject(payload?.code === 'unavailable' ? new CapabilityUnavailable(payload.capability ?? 'native', payload.message) : Object.assign(new Error(payload?.message ?? 'native error'), { code: payload?.code }));
    },
    event(name, payload) { for (const cb of listeners.get(name) ?? []) cb(payload); },
  };
  const call = (method, args = {}) => new Promise((resolve, reject) => {
    const id = next++;
    waiting.set(id, { resolve, reject });
    try { post(JSON.stringify({ id, method, args })); } catch (e) { waiting.delete(id); reject(e); }
  });
  const on = (name, cb) => {
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name).add(cb);
    return () => listeners.get(name).delete(cb);
  };
  return { call, on, shell };
}
