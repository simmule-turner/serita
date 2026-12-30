// The manuals a person adds to the Info reader: the text of the files, kept in this browser, and made into nodes when the reader starts.
import { parseManual, ManualError } from '../../core/info.js';
import { isInfoText, parseInfoFile, partsOfInfo } from '../../core/info-file.js';
import { decodeBytes } from '../../core/coding.js';

/** The text of a file, unpacked when its name ends in .gz. */
export async function textOf(name, blob) {
  let bytes = new Uint8Array(await blob.arrayBuffer());
  if (/\.gz$/i.test(name)) bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return decodeBytes(bytes).text;
}

/** One manual from its files ([name, text] pairs): an Info file, alone or in parts, or an Org file. */
export function manualFrom(files) {
  const main = files.find(([, t]) => partsOfInfo(t).length) ?? files.find(([, t]) => isInfoText(t)) ?? files[0];
  const [name, text] = main;
  if (/\.org(\.gz)?$/i.test(name)) return parseManual(text, name.replace(/^.*\//, '').replace(/\.org(\.gz)?$/i, '').toLowerCase(), { repeats: true });
  if (!/\.info(-\d+)?(\.gz)?$/i.test(name) && !isInfoText(text)) throw new ManualError(`${name} is not an Info or Org file`);
  return parseInfoFile(new Map(files), name);
}

/** @param {() => Promise<import('../storage/local.js').Kv>} open  the store, opened when it is first used */
export function createManualStore(open) {
  let kv = null;
  const store = () => (kv ??= open());
  return {
    /** Every manual kept here, by title; one that can no longer be read is left out and named in `failed`. */
    async load() {
      const s = await store();
      const manuals = []; const failed = [];
      for (const key of await s.keys()) { try { manuals.push({ ...manualFrom(await s.get(key)), file: key, added: true }); } catch { failed.push(key); } }
      return { manuals: manuals.sort((a, b) => a.title.localeCompare(b.title)), failed };
    },
    keep: async (file, files) => (await store()).update(file, () => ({ write: files, result: true })),
    remove: async (file) => (await store()).update(file, () => ({ remove: true, result: true })),
  };
}
