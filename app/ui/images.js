// The pictures the Document view draws in place of image links: fetched from the storage that holds the org file, kept for offline use in the browser's cache.

const CACHE = 'serita-images';
const keyUrl = (name) => `https://images.serita.invalid/${encodeURIComponent(name)}`;

/**
 * @param {{ readBytes: (name: string) => Promise<Blob | null>, changed: () => void, report: (text: string) => void, store?: CacheStorage }} o
 *   `changed` is called when a picture has arrived or is known to be missing; `report` gets a line for the message area.
 */
export function createImages({ readBytes, changed, report, store = globalThis.caches }) {
  /** name -> { state: 'loading' | 'ready' | 'missing' | 'failed', url?: string } */
  const states = new Map();

  async function load(name) {
    const cache = store ? await store.open(CACHE) : null;
    let blob = null;
    try {
      blob = await readBytes(name);
    } catch {
      const hit = await cache?.match(keyUrl(name));
      if (hit) return { state: 'ready', url: URL.createObjectURL(await hit.blob()) };
      return { state: 'failed' };
    }
    if (!blob) { await cache?.delete(keyUrl(name)); return { state: 'missing' }; }
    await cache?.put(keyUrl(name), new Response(blob, { headers: { 'Content-Type': blob.type || 'application/octet-stream' } }));
    return { state: 'ready', url: URL.createObjectURL(blob) };
  }

  return {
    /** The state of the picture in file `name`; the first call starts the fetch. */
    get(name) {
      let s = states.get(name);
      if (s) return s;
      s = { state: 'loading' };
      states.set(name, s);
      load(name).then((r) => {
        Object.assign(s, r);
        if (r.state === 'missing') report(`Image not found: ${name.replace(/^[a-z]+:/, '')}`);
        else if (r.state === 'failed') report(`Cannot load image: ${name.replace(/^[a-z]+:/, '')}`);
        changed();
      });
      return s;
    },
    /** Forget what is known, so pictures that were missing are fetched again. */
    refresh() {
      for (const s of states.values()) if (s.url) URL.revokeObjectURL(s.url);
      states.clear();
    },
  };
}
