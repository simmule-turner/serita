// The open buffers and what happens when they are opened, edited and saved.
// No DOM here: the view reads state() and calls these functions.
// A buffer is { id, name, text, saved, version, folds }:
//   name     storage name ("github:home.org"), or null for a *scratch* buffer
//   saved    the text last known to be in storage (the base of a three-way merge)
//   version  the version token of that text, or null while the file has not been saved yet
//   folds    what is folded (see core/outline.js); every view reads it, none keeps its own
//   undo, redo  earlier and later texts; what is typed in one go joins one step, other edits are steps of their own

import { canonicalName } from '../../core/names.js';
import { chooseMode } from '../../core/modes.js';
import { analyze, diff, remapFolds, startupFolds, validFolds } from '../../core/outline.js';
import { alignAll, startupAlign } from '../../core/table.js';
import { fileReadOnly } from '../../core/filevars.js';
import { currentFile, ownText } from '../../core/setupfile.js';

export const SCRATCH = '*scratch*';
/** A buffer with nothing in it yet opens in the Emacs view, where it can be typed; any other opens in the view chosen last. */
const firstView = (text) => (text === '' ? 'text' : undefined);

/** What a change to a read-only buffer raises; the app shows its message, as Emacs's echo area does. */
export class ReadOnlyError extends Error {}

/**
 * @typedef {{ id: number, name: string|null, text: string, saved: string, version: string|null }} Buffer
 * @typedef {{ id: number, name: string, mine: string, base: string, theirs: string|null, theirsVersion: string|null }} Conflict
 * @typedef {{ status: 'saved' } | { status: 'needs-name' } | { status: 'exists', size: number|null, theirsVersion: string }
 *   | { status: 'conflict', conflict: Conflict }} SaveResult
 */

/** @param {{ app: import('../interface/contract.js').AppInterface }} opts */
/** How recently a device file must have been created to count as the one the save dialog just made. */
const NEW_FILE_MS = 10000;

export function createSession({ app, openArchived = () => false, alignTables = () => false, onEdit = () => {} }) {
  /** @type {Buffer[]} */
  let buffers = [];
  let current = null;
  let nextId = 1;
  const listeners = new Set();
  /** The buffers in the order they were last current, newest first (Emacs's buffer list). */
  let recent = [];
  const changed = () => {
    if (current !== null) recent = [current, ...recent.filter((x) => x !== current)];
    for (const b of buffers) ownText(b.name, b.text);
    currentFile(buffers.find((b) => b.id === current)?.name ?? null);
    for (const cb of listeners) cb();
  };
  const find = (id) => {
    const b = buffers.find((x) => x.id === id);
    if (!b) throw new Error(`no buffer ${id}`);
    return b;
  };
  /** The buffer to change: it must not be read-only. */
  const writable = (id) => {
    const b = find(id);
    if (b.readOnly) throw new ReadOnlyError(`Buffer is read-only: #<buffer ${b.name === null ? b.title : baseName(b.name)}>`);
    return b;
  };
  const replace = (id, patch) => { buffers = buffers.map((b) => (b.id === id ? { ...b, ...patch } : b)); };

  /** The text an Org buffer starts with: its tables aligned when #+STARTUP: align or org-startup-align-all-tables asks for it, as Emacs does on opening, on reverting and on M-x org-mode. */
  const startText = (text, mode) => (mode === 'org' && (startupAlign(text) ?? alignTables()) ? alignAll(text) : text);

  const scratchTitle = (id) => {
    const n = buffers.filter((b) => b.name === null).length;
    return n === 0 ? SCRATCH : `${SCRATCH}<${n + 1}>`;
  };
  const baseName = (name) => name.slice(name.lastIndexOf('/') + 1).replace(/^[a-z]+:/, '');

  /** The new text of a buffer with its folds moved along. `remap` is given by structure edits; other changes are found by comparing the texts. */
  const retext = (b, text, remap) => {
    if (text === b.text) return { text };
    let folds;
    if (remap) folds = Object.fromEntries(Object.entries(b.folds).map(([k, v]) => [remap(Number(k)), v]).filter(([k]) => k !== null));
    else { const d = diff(b.text, text); folds = remapFolds(b.folds, b.text, d.from, d.to, d.insert); }
    return { text, folds: b.mode === 'org' ? validFolds(analyze(text).foldables, folds) : {} };
  };

  const HISTORY = 200;
  // The undo and redo lists across a restart: each step is stored as the change from the text next to it, and only while the text is the one it was saved for.
  const KEPT_STEPS = 100;
  const KEPT_BYTES = 200000;
  const hashOf = (t) => { let x = 5381; for (let i = 0; i < t.length; i++) x = ((x << 5) + x + t.charCodeAt(i)) | 0; return `${t.length}:${x}`; };
  const packList = (text, list) => {
    const out = [];
    let cur = text;
    let bytes = 0;
    for (let i = list.length - 1; i >= 0 && out.length < KEPT_STEPS; i--) {
      const d = diff(cur, list[i]);
      bytes += d.insert.length + 24;
      if (bytes > KEPT_BYTES) break;
      out.push([d.from, d.to, d.insert]);
      cur = list[i];
    }
    return out;
  };
  const unpackHistory = (e, text) => (e.history && e.history.of === hashOf(text)
    ? { undo: unpackList(text, e.history.undo ?? []), redo: unpackList(text, e.history.redo ?? []) } : { undo: [], redo: [] });
  const unpackList = (text, steps) => {
    const list = [];
    let cur = text;
    for (const [from, to, insert] of steps) { cur = cur.slice(0, from) + insert + cur.slice(to); list.unshift(cur); }
    return list;
  };
  /** The patch with the undo history updated: the text before the edit is kept, and redo is dropped, or kept as undo steps after an undo by key. `group` joins edits made within a second into one step, and 'join' puts this one in the step before it. */
  const record = (b, patch, group) => {
    if (patch.text === b.text) return patch;
    const now = Date.now();
    const join = b.undo.length > 0 && (group === 'join' || (group === true && b.group === true && now - b.at < 1000));
    if (!join) onEdit(b, patch.text);
    return { ...patch, undo: join ? b.undo : [...(b.keep ? walked(b) : b.undo), b.text].slice(-HISTORY), redo: [], group, at: now, keep: false };
  };
  /** The undo list with the steps that were undone, there and back, at its end: undoing goes through them again, as in Emacs. */
  const walked = (b) => { const r = [...b.redo].reverse(); return r.length ? [...b.undo, b.text, ...r, ...r.slice(0, -1).reverse()] : b.undo; };
  /** Moves one step along `from` (undo or redo); the other list gets the text we leave. Returns where the cursor goes, or null when there is no step. */
  const step = (id, from, to) => {
    const b = writable(id);
    if (b[from].length === 0) return null;
    const text = b[from][b[from].length - 1];
    const d = diff(b.text, text);
    replace(id, { ...retext(b, text), [from]: b[from].slice(0, -1), [to]: [...b[to], b.text], group: false });
    changed();
    return d.from + d.insert.length;
  };

  const session = {
    subscribe(cb) { listeners.add(cb); return () => listeners.delete(cb); },

    /** Tabs, in the order they were opened. The title of a scratch buffer is fixed when it is created. */
    state() {
      return {
        current,
        buffers: buffers.map((b) => ({
          id: b.id, name: b.name, text: b.text, saved: b.saved, version: b.version, folds: b.folds, mode: b.mode, wrap: b.wrap, words: b.words, view: b.view,
          title: b.name === null ? b.title : baseName(b.name),
          kind: b.kind ?? null, readOnly: Boolean(b.readOnly), dirty: b.name === null ? b.text !== b.saved : b.text !== b.saved || b.version === null,
        })),
      };
    },

    /** A buffer with no file. Text given here (a sample) counts as unchanged until it is edited. */
    newScratch(name = null, text = '') {
      const id = nextId++;
      const title = name ?? scratchTitle(id);
      buffers = [...buffers, { id, name: null, title, text, saved: text, version: null, view: firstView(text), folds: text ? startupFolds(text, { openArchived: openArchived() }) : {}, mode: chooseMode(null, text), undo: [], redo: [], group: false, at: 0, readOnly: fileReadOnly(text) }];
      current = id;
      changed();
      return id;
    },

    /** @returns {Promise<{ ok: true, id: number } | { ok: false, reason: 'missing' }>} */
    async openFile(name) {
      name = canonicalName(name);
      const open = buffers.find((b) => b.name === name);
      if (open) { current = open.id; changed(); return { ok: true, id: open.id }; }
      const r = await app.storage.read(name, { cached: true });
      if (!r) return { ok: false, reason: 'missing' };
      const id = nextId++;
      buffers = [...buffers, { id, name, text: r.text, saved: r.text, version: r.version, folds: chooseMode(name, r.text) === 'org' ? startupFolds(r.text, { openArchived: openArchived() }) : {}, mode: chooseMode(name, r.text), undo: [], redo: [], group: false, at: 0, readOnly: fileReadOnly(r.text) }];
      const text = startText(r.text, find(id).mode); // aligning is an edit like any other: Undo takes it back and the tab shows a change to save
      if (text !== r.text) replace(id, { text, undo: [r.text] });
      current = id;
      changed();
      return { ok: true, id, opened: true };
    },

    /** Opens a file that does not exist yet as an unsaved buffer. */
    createFile(name, text) {
      const id = nextId++;
      buffers = [...buffers, { id, name, text, saved: '', version: null, view: firstView(text), folds: chooseMode(name, text) === 'org' ? startupFolds(text, { openArchived: openArchived() }) : {}, mode: chooseMode(name, text), undo: [], redo: [], group: false, at: 0, readOnly: fileReadOnly(text) }];
      changed();
      return id;
    },

    /** The *Info* and *Help* tabs: read-only buffers the app draws itself, with no file and nothing to save. Opens the one that exists, or makes it. */
    /** A read-only buffer titled `title` holding `text`, reused when it is already open; it becomes the current buffer. A `passing` one, such as a list of the tabs, is not kept across a reload. */
    openReadOnly(title, text, { passing = false } = {}) {
      const open = buffers.find((b) => b.name === null && b.title === title);
      if (open) { replace(open.id, { text, saved: text, mode: 'fundamental', readOnly: true, undo: [], redo: [] }); current = open.id; changed(); return open.id; }
      const id = nextId++;
      buffers = [...buffers, { id, name: null, title, text, saved: text, version: null, folds: {}, mode: 'fundamental', undo: [], redo: [], group: false, at: 0, readOnly: true, passing }];
      current = id;
      changed();
      return id;
    },
    /** The reused *Edit Macro* buffer holding `text`, writable and in its own mode; it becomes the current buffer. It is not kept across a reload, since what it finishes is gone then. */
    openEdmacro(text) {
      const open = buffers.find((b) => b.name === null && b.mode === 'edmacro');
      if (open) { replace(open.id, { text, saved: text, undo: [], redo: [] }); current = open.id; changed(); return open.id; }
      const id = nextId++;
      buffers = [...buffers, { id, name: null, title: '*Edit Macro*', text, saved: text, version: null, folds: {}, mode: 'edmacro', undo: [], redo: [], group: false, at: 0, readOnly: false }];
      current = id;
      changed();
      return id;
    },
    /** The reused *Diff* buffer, read-only, holding `text`; it becomes the current buffer. */
    openDiff(text, title = '*Diff*') {
      const open = buffers.find((b) => b.name === null && b.title === title);
      if (open) { replace(open.id, { text, saved: text, mode: 'diff', readOnly: true, undo: [], redo: [] }); current = open.id; changed(); return open.id; }
      const id = nextId++;
      buffers = [...buffers, { id, name: null, title, text, saved: text, version: null, folds: {}, mode: 'diff', undo: [], redo: [], group: false, at: 0, readOnly: true }];
      current = id;
      changed();
      return id;
    },

    openSpecial(kind, title) {
      const open = buffers.find((b) => b.kind === kind);
      if (open) { current = open.id; changed(); return open.id; }
      const id = nextId++;
      buffers = [...buffers, { id, name: null, kind, title, text: '', saved: '', version: null, folds: {}, undo: [], redo: [], group: false, at: 0, readOnly: true }];
      current = id;
      changed();
      return id;
    },

    select(id) { find(id); current = id; changed(); },

    /** What to keep across a reload: the buffers in order, the current one, and the text of buffers that are scratch or unsaved. */
    snapshot() {
      const kept = buffers.filter((b) => !b.kind && !b.passing && b.mode !== 'edmacro');
      const at = kept.findIndex((b) => b.id === current);
      return {
        current: at < 0 ? 0 : at,
        buffers: kept.map((b) => ({
          name: b.name, title: b.name === null ? b.title : undefined, folds: b.folds, mode: b.mode, wrap: b.wrap, words: b.words, view: b.view,
          ...(b.name === null || b.text !== b.saved ? { draft: b.text } : {}),
          ...(b.undo.length || b.redo.length ? { history: { of: hashOf(b.text), undo: packList(b.text, b.undo), redo: packList(b.text, b.redo) } } : {}),
        })),
      };
    },

    /**
     * Opens the buffers of a snapshot. A file that cannot be read is skipped and named in `skipped`; a draft is the buffer's text,
     * with the file as it is now as the last saved copy.
     * @returns {Promise<{ opened: number, skipped: string[] }>}
     */
    async restore(snap) {
      const skipped = [];
      const ids = [];
      // Files come from the saved copy at once (checkChanged looks at storage afterward), and are asked for together.
      const reads = snap.buffers.map((e) => (e.name === null ? null : app.storage.read(e.name, { cached: true }).catch(() => null)));
      for (const [i, e] of snap.buffers.entries()) {
        const id = nextId++;
        if (e.name === null) {
          buffers = [...buffers, { id, name: null, title: e.title ?? scratchTitle(id), text: e.draft ?? '', saved: '', version: null, folds: validFolds(analyze(e.draft ?? '').foldables, e.folds ?? {}), mode: e.mode ?? 'org', wrap: e.wrap, words: e.words, view: e.view, ...unpackHistory(e, e.draft ?? ''), group: false, at: 0, readOnly: fileReadOnly(e.draft ?? '') }];
          ids.push(id);
          continue;
        }
        const r = await reads[i];
        if (!r) { skipped.push(e.name); continue; }
        const text = e.draft ?? r.text;
        buffers = [...buffers, { id, name: e.name, text, saved: r.text, version: r.version, mode: e.mode ?? chooseMode(e.name, r.text), wrap: e.wrap, words: e.words, view: e.view, folds: (e.mode ?? chooseMode(e.name, r.text)) === 'org' ? validFolds(analyze(text).foldables, e.folds ?? startupFolds(r.text, { openArchived: openArchived() })) : {}, ...unpackHistory(e, text), group: false, at: 0, readOnly: fileReadOnly(r.text) }];
        ids.push(id);
      }
      current = ids[Math.min(snap.current, ids.length - 1)] ?? null;
      changed();
      return { opened: ids.length, skipped };
    },

    /** Typing. `join` says whether it belongs to the undo step before it; without it, changes within a second do. */
    setText(id, text, join = null) { const b = writable(id); replace(id, record(b, retext(b, text), join === null ? true : join ? 'join' : false)); changed(); },

    /** @returns {number|null} where the cursor goes (an offset in the text), or null when there is nothing to undo */
    /** `keep`: what is undone stays in the history when an edit follows. */
    undo(id, { keep = false } = {}) { const p = step(id, 'undo', 'redo'); replace(id, { keep }); return p; },
    /** Turns what was undone into undo steps, so that undo does it again. Returns how many steps that is. */
    turnBack(id) { const b = writable(id); const n = b.redo.length; if (n) replace(id, { undo: walked(b).slice(-HISTORY), redo: [], group: false }); return n; },
    redo(id) { return step(id, 'redo', 'undo'); },

    /** The text before each undo step, the oldest first, and the text now. */
    texts(id) { const b = find(id); return [...b.undo, b.text]; },
    /** Drops the undone steps. */
    forgetRedo(id) { replace(id, { redo: [] }); },
    /** How many undo steps there are, for joinFrom. */
    depth(id) { return find(id).undo.length; },
    /** Makes the edits since there were `depth` steps, when the text was `text`, one undo step. */
    joinFrom(id, depth, text) { const b = find(id); const i = b.undo.indexOf(text, b.undo.length < HISTORY ? depth : 0); if (i >= 0) replace(id, { undo: b.undo.slice(0, i + 1) }); },
    /** Makes the last edit one undo step with the one before it. */
    joinLast(id) { const b = find(id); if (b.undo.length > 1) replace(id, { ...b, undo: b.undo.slice(0, -1) }); },
    /** Takes the result of a structure edit (core/outline-edit.js); folds move with the lines. */
    apply(id, result) { const b = writable(id); replace(id, record(b, retext(b, result.text, result.remap), false)); changed(); },

    /** C-x C-q: read-only or not; returns the new state. */
    setReadOnly(id, value) { find(id); replace(id, { readOnly: value }); changed(); return value; },

    /** M-x org-mode, text-mode and the like: the text and the undo history stay; folds only make sense in Org. */
    setMode(id, mode) {
      const b = find(id);
      const text = startText(b.text, mode);
      if (text !== b.text) replace(id, record(b, retext(b, text), false));
      replace(id, { mode, wrap: undefined, folds: mode === 'org' ? startupFolds(text, { openArchived: openArchived() }) : {} });
      changed();
    },

    /** Aligns the tables again when the settings of the file ask for it (C-c C-c on a #+ line). */
    realign(id) { const b = find(id); const text = startText(b.text, b.mode); if (text !== b.text) { replace(id, record(b, retext(b, text), false)); changed(); } },

    /** Whether long lines wrap in this buffer: the person's choice, kept while the tab is open. */
    setWrap(id, value) { find(id); replace(id, { wrap: value, words: false }); changed(); },

    /** visual-line-mode in this buffer: long lines wrap at words. Without it the buffer wraps as it did before. */
    setWords(id, value) { find(id); replace(id, { words: value }); changed(); },

    /** The view (text or outline) of one buffer. A buffer that never had a view of its own keeps the one it is in, `others`. */
    setView(id, view, others) { find(id); buffers = buffers.map((b) => ({ ...b, view: b.id === id ? view : b.view ?? others })); changed(); },

    setFolds(id, folds) { find(id); replace(id, { folds }); changed(); },

    /** Closes a buffer. Returns false, leaving it open, when it has unsaved changes and force is not set. */
    close(id, { force = false } = {}) {
      const b = find(id);
      const dirty = b.text !== b.saved || b.version === null;
      if (dirty && b.name !== null && !force) return false;
      if (b.name === null && b.text !== b.saved && !force) return false;
      const i = buffers.findIndex((x) => x.id === id);
      buffers = buffers.filter((x) => x.id !== id);
      if (current === id) current = buffers[Math.min(i, buffers.length - 1)]?.id ?? null;
      changed();
      return true;
    },

    /** The text of every buffer but the current one, the one visited last first: where M-/ looks after the current buffer. */
    otherTexts() {
      const rank = (b) => { const i = recent.indexOf(b.id); return i < 0 ? recent.length : i; };
      return buffers.filter((b) => b.id !== current && b.text !== '').sort((a, b) => rank(a) - rank(b)).map((b) => b.text);
    },

    /** Buffers that Save some buffers asks about: file buffers with unsaved changes, and scratch buffers with text. */
    unsavedIds() {
      return buffers.filter((b) => (b.name === null ? b.text !== b.saved : b.text !== b.saved || b.version === null)).map((b) => b.id);
    },

    /** @returns {Promise<SaveResult>} */
    async save(id) {
      const b = find(id);
      if (b.name === null) return { status: 'needs-name' };
      return write(b, b.name, b.version ?? undefined);
    },

    /**
     * Saves under another name. Without overwrite, an existing file is reported, not replaced.
     * @returns {Promise<SaveResult>}
     */
    async saveAs(id, name, { overwrite = false } = {}) {
      name = canonicalName(name);
      const b = find(id);
      if (!overwrite && name !== b.name) {
        const there = await app.storage.read(name);
        const fresh = justMade(name, there);
        if (there && !fresh) return { status: 'exists', size: new TextEncoder().encode(there.text).length, theirsVersion: there.version };
        return write(b, name, fresh ? there.version : undefined);
      }
      const there = name === b.name ? null : await app.storage.read(name);
      return write(b, name, name === b.name ? b.version ?? undefined : there?.version);
    },

    /**
     * The file of a buffer has a new name. The text, its undo history and what is not saved stay; the mode follows the name when the new one asks for another.
     * `moved` is what the storage said ({ was, version }), or null when there is no file yet (or no longer): the buffer then has still to be saved.
     */
    rename(id, name, moved = null) {
      name = canonicalName(name);
      const b = find(id);
      const mode = chooseMode(name, b.text);
      replace(id, {
        name, seen: undefined, version: moved === null ? null : moved.was === b.version ? moved.version : b.version, // changed there since it was read: the next save finds that out
        ...(mode === chooseMode(b.name, b.text) ? {} : { mode, wrap: undefined, folds: mode === 'org' ? startupFolds(b.text, { openArchived: openArchived() }) : {} }),
      });
      changed();
    },

    /** Writes a text that has no buffer to a file. Without overwrite, an existing file is reported, not replaced. An open, unchanged copy of the file is read again. */
    async put(name, text, { overwrite = false } = {}) {
      name = canonicalName(name);
      const there = await app.storage.read(name);
      if (there && !overwrite && !justMade(name, there)) return { status: 'exists' };
      const r = await app.storage.write(name, text, there ? { baseVersion: there.version } : undefined);
      if (!r.ok) return { status: 'conflict' };
      await session.refresh(name);
      return { status: 'saved' };
    },

    /**
     * After a conflict: take `text` as the buffer, with `theirs` as the new last-known server copy.
     * The buffer stays unsaved unless the text equals theirs. Save it afterward to send it.
     */
    settle(conflict, text) {
      find(conflict.id);
      replace(conflict.id, { ...retext(find(conflict.id), text), saved: conflict.theirs ?? '', version: conflict.theirsVersion });
      changed();
    },

    /** Re-reads an open file whose copy in storage changed, unless the buffer has unsaved edits. */
    async refresh(name) {
      const b = buffers.find((x) => x.name === name);
      if (!b || b.text !== b.saved) return;
      const r = await app.storage.read(name);
      if (!r) return;
      replace(b.id, { ...retext(b, startText(r.text, b.mode)), saved: r.text, version: r.version });
      changed();
    },

    /**
     * Compares an open file with storage. Nothing is loaded: a changed file is reported and the person decides (`update`).
     * Returns 'same', 'changed', 'gone' (it is no longer in storage) or 'new' (not saved yet).
     */
    async check(id) {
      const b = find(id);
      if (b.name === null || b.version === null) return 'new';
      const r = await app.storage.read(b.name);
      if (!r) return 'gone';
      if (r.version === b.version) return 'same';
      replace(id, { seen: r.version });
      return 'changed';
    },

    /** The version of storage that `check` last reported as different, so a copy the person chose to keep is not reported again. */
    seen(id) { return find(id).seen ?? null; },

    /** The stored copy of a file: { text, version }, or null when it is gone. */
    async theirs(id) {
      const b = find(id);
      const r = await app.storage.read(b.name);
      return r ? { text: r.text, version: r.version } : null;
    },

    /** Takes the stored copy (or `text`, a merge made from it) as the buffer. One undo step; the unsaved edits are in it. Returns false when the file is gone. */
    async update(id, text) {
      const b = writable(id);
      const r = await app.storage.read(b.name);
      if (!r) return false;
      replace(id, { ...record(b, retext(b, text ?? startText(r.text, b.mode)), false), saved: r.text, version: r.version, seen: undefined });
      changed();
      return true;
    },
  };

  /** The device's save dialog creates the file it returns: an empty one made in the last few seconds is that new file. */
  const justMade = (name, there) => !!there && there.text === '' && name.startsWith('device:') && Date.now() - Number(String(there.version).split(':')[0]) < NEW_FILE_MS;

  async function write(b, name, baseVersion) {
    const r = await app.storage.write(name, b.text, { ...(b.name !== null ? { from: b.name } : {}), ...(baseVersion === undefined ? {} : { baseVersion }) });
    if (r.ok) {
      replace(b.id, { name, saved: b.text, version: r.version });
      changed();
      return { status: 'saved' };
    }
    return {
      status: 'conflict',
      conflict: { id: b.id, name, mine: b.text, base: b.saved, theirs: r.conflict.theirs, theirsVersion: r.conflict.theirsVersion },
    };
  }

  return session;
}
