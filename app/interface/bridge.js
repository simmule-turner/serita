// The bridge to a native shell. The shell takes a request as a line of JSON: on Android through the object it puts on the page, SeritaAndroid.post(json),
// on iOS through the message handler WebKit makes for it, webkit.messageHandlers.serita.postMessage(json);
// each request is { id, method, args } and is answered by calling __seritaBridge.reply(id, ok, payload). Events the shell starts
// come through __seritaBridge.event(name, payload). The methods are listed in shells/BRIDGE.md.
// The shell hands every frame of the page the same SeritaAndroid object, including a sandboxed preview frame that runs the script of an
// exported slide show. So `hello` is the one request that needs no key, its answer goes to the page's top frame only, and carries a key
// that every later request must repeat; a preview frame can post a request but never learns the key.

import { CapabilityUnavailable } from './contract.js';

/**
 * @param {any} [env]
 * @returns {Promise<{ call: (method: string, args?: object) => Promise<any>, on: (name: string, cb: (payload: any) => void) => () => void, info: any } | null>}
 *   null when the page is not inside a native shell
 */
export async function connectBridge(env = globalThis) {
  const android = env.SeritaAndroid;
  const ios = env.webkit?.messageHandlers?.serita;
  const post = typeof android?.post === 'function' ? (json) => android.post(json) : ios ? (json) => ios.postMessage(json) : null;
  if (!post) return null;
  const bridge = makeBridge(post);
  env.__seritaBridge = bridge.shell;
  return { call: bridge.call, on: bridge.on, info: await bridge.call('hello') };
}

/** The client side of the bridge, for any way of posting a request: `shell` is what the host calls back. Also what the tests connect to a mock host. */
export function makeBridge(post) {
  let next = 1;
  const waiting = new Map();
  let key;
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
    waiting.set(id, { resolve: method === 'hello' ? (answer) => { key = answer?.key; if (answer) delete answer.key; resolve(answer); } : resolve, reject });
    try { post(JSON.stringify({ id, method, args, ...(key !== undefined && method !== 'hello' ? { key } : {}) })); } catch (e) { waiting.delete(id); reject(e); }
  });
  const on = (name, cb) => {
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name).add(cb);
    return () => listeners.get(name).delete(cb);
  };
  return { call, on, shell };
}
