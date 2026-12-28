// In-memory key-value store with the same contract as the IndexedDB one (see kv-idb.js).
//
// Contract: get(key) -> value | undefined
//           update(key, fn) -> result, atomic: fn(current) returns { result, write?, remove? }
//           move(from, to, { replace }) -> 'moved' | 'missing' | 'exists', atomic
//           keys() -> string[]

/** @returns {import('./local.js').Kv} */
export function createMemoryKv() {
  const m = new Map();
  return {
    async get(key) { return m.get(key); },
    async update(key, fn) {
      const r = fn(m.get(key));
      if (r.remove) m.delete(key);
      else if ('write' in r) m.set(key, r.write);
      return r.result;
    },
    async move(from, to, { replace = false } = {}) {
      if (!m.has(from)) return 'missing';
      if (m.has(to) && !replace) return 'exists';
      m.set(to, m.get(from)); m.delete(from);
      return 'moved';
    },
    async keys() { return [...m.keys()]; },
  };
}
