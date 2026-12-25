// The files besides its own buffer that a Lisp run can reach: org-map-entries over the agenda files, a list of files, or files with their archives. Lisp cannot wait
// for the storage, so a run that needs a file not read yet stops, everything it did is taken back, the file is read and the run starts again.
// Original code; no Emacs or Org source was read.

import { parseName, formatName } from './names.js';

/** Whether Lisp can go through other files. */
export const mapsEntries = (code) => /\borg-map-entries\b/.test(code);

/** Lisp needs files whose text the caller has not given yet; the caller reads them and runs the Lisp again. */
export class NeedFile extends Error { constructor(...files) { super(`Need ${files.join(', ')}`); [this.file] = files; this.files = files; } }

/** The storage name of a file that Lisp names: as it is with its storage, else from the folder of the file `from`. */
export function lispFileName(name, from = null) {
  const own = name.replace(/^\/(?=[a-z][a-z0-9]*:)/, ''); // (buffer-file-name) gives /github:notes.org
  if (/^[a-z][a-z0-9]*:/.test(own)) { const p = parseName(own); return formatName(p.provider, p.path); }
  const p = parseName(from ?? 'local:untitled');
  const dir = own.startsWith('/') || own.startsWith('~') ? [] : p.path.split('/').slice(0, -1);
  for (const part of own.replace(/^~/, '').split('/')) { if (part === '..') dir.pop(); else if (part !== '' && part !== '.') dir.push(part); }
  return formatName(p.provider, dir.join('/'));
}

/**
 * @param {{ agenda?: string[], texts?: Map<string, string>, read?: (name: string) => Promise<string | null>, archiveOf?: (name: string) => string | null, readOnly?: boolean }} o
 *   `texts` are files that are read already; `read` gives the text of another, or null when it does not exist
 */
export function createLispFiles({ agenda = [], texts = new Map(), read = async () => null, archiveOf = () => null, readOnly = false } = {}) {
  let now = new Map(texts);
  let changed = new Set();
  const before = new Map(texts);
  const absent = new Set();
  const failed = new Map(); // name to the reason it could not be read
  /** Stops the run for those of the names that nothing is known of, all at once. */
  const need = (names) => { const more = [...new Set(names)].filter((n) => !now.has(n) && !absent.has(n) && !failed.has(n)); if (more.length) throw new NeedFile(...more); };
  return {
    agenda,
    need,
    text(name) {
      need([name]);
      if (now.has(name)) return now.get(name);
      throw new Error(`Cannot read ${name} (${failed.get(name) ?? 'not found'})`);
    },
    write(name, text) {
      if (readOnly) throw new Error(`A skip function cannot change ${name}`);
      now.set(name, text); changed.add(name);
    },
    /** The names, each followed by its archive file when there is one. */
    withArchives(names) {
      const pairs = names.map((n) => [n, archiveOf(n)]);
      need(pairs.flatMap(([, a]) => (a ? [a] : [])));
      return [...new Set(pairs.flatMap(([n, a]) => (a && !absent.has(a) ? [n, a] : [n])))];
    },
    /** The files the run changed: { name, before, text }. */
    changes: () => [...changed].filter((n) => now.get(n) !== before.get(n)).map((name) => ({ name, before: before.get(name), text: now.get(name) })),
    async read(names) {
      await Promise.all(names.map(async (name) => {
        try { const t = await read(name); if (t === null) absent.add(name); else { now.set(name, t); before.set(name, t); } } catch (e) { failed.set(name, e.message); }
      }));
    },
    hold() { const kept = [new Map(now), new Set(changed)]; return { keep() {}, discard() { [now, changed] = kept; } }; },
  };
}

let current = null;
/** The files of the run that is going on, or null. */
export const lispFiles = () => current;
/** Runs `f`, which does not wait for anything, with these files. */
export function withLispFiles(files, f) {
  const outer = current;
  current = files;
  try { return f(); } finally { current = outer; }
}

const TRIES = 100;
/**
 * Runs `f` with these files, and again from the start for as long as it needs a file that is not read yet. `holders` are the interpreters it runs in (or what holds
 * them): hold() keeps their state as it is, and back comes keep(), or discard(), which undoes what was done since, messages and sounds included.
 */
export async function tryLisp(files, holders, f) {
  if (!files) return f();
  for (let n = 0; ; n++) {
    const held = [files, ...holders].map((x) => x.hold());
    try {
      const r = withLispFiles(files, f);
      held.forEach((x) => x.keep());
      return r;
    } catch (e) {
      if (!(e instanceof NeedFile)) { held.forEach((x) => x.keep()); throw e; }
      held.forEach((x) => x.discard());
      if (n === TRIES) throw new Error(`The Lisp asked for more files after ${TRIES} times`);
      await files.read(e.files);
    }
  }
}

/** A copy of values that Lisp can change in place: lists, pairs, tables, and the variables of closures. What is shared stays shared; functions of the app stay the same. */
export function copyOf(value) {
  const copies = new Map();
  const todo = [];
  const copy = (x) => {
    if (x === null || typeof x !== 'object' || x instanceof Date || x instanceof RegExp || x instanceof WeakMap) return x;
    if (!copies.has(x)) {
      const c = Array.isArray(x) ? new Array(x.length) : x instanceof Map ? new Map() : x instanceof Set ? new Set() : Object.create(Object.getPrototypeOf(x));
      copies.set(x, c); todo.push([x, c]);
    }
    return copies.get(x);
  };
  const out = copy(value);
  while (todo.length) {
    const [x, c] = todo.pop();
    if (x instanceof Map) for (const [k, v] of x) c.set(copy(k), copy(v));
    else if (x instanceof Set) for (const v of x) c.add(copy(v));
    for (const k of Object.keys(x)) c[k] = copy(x[k]);
    if (Object.isFrozen(x)) Object.freeze(c);
  }
  return out;
}
