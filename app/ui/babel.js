// Babel in the app: C-c C-c on a block, #+CALL line or inline block, the confirmation sheet, executing a buffer or subtree, tangling, the
// C-c ' edit buffer and the export preparation. The work itself is core/babel.js; this wires it to the buffer, the sheets and storage.
import { pythonIndent } from '../../core/pyindent.js';
import * as babel from '../../core/babel.js';
import { makeLisp } from '../../core/elisp.js';
import { mapsEntries } from '../../core/lisp-files.js';
import { indentOf } from '../../core/lisp-indent.js';

const PREVIEW_LINES = 6;

/**
 * @param {object} d the app: h, panel, put, message, failure, session, currentBuffer, setting, cursorOffset, placeOffset,
 *   targetName(buffer, file) -> (a promise of) the storage name beside the buffer's file, write(name, text), baseName(buffer)
 */
export function createBabel(d) {
  const { h, panel, put, message, failure, session, currentBuffer, setting } = d;
  const lisp = makeLisp([], { onMessage: (m) => message(m) });
  const edits = new Map(); // id of an edit buffer -> { from: id of the buffer the block is in, begin: line of its #+begin_src }

  const where = (text) => { const at = d.cursorOffset(); const before = text.slice(0, at); const line = before.split('\n').length - 1; return { line, col: at - (before.lastIndexOf('\n') + 1) }; };

  /** The question sheet before a block runs: Emacs's own prompt, and the start of the code so the person can see what is about to run. */
  const ask = (prompt, info) => panel((sheet, close) => {
    const lines = (info.code ?? '').replace(/\n$/, '').split('\n');
    const shown = lines.slice(0, PREVIEW_LINES).join('\n') + (lines.length > PREVIEW_LINES ? '\n…' : '');
    put(sheet, h('h2', {}, 'Run this block?'), h('p', {}, prompt.trim()), shown ? h('pre', { class: 'babel-code' }, shown) : null,
      h('div', { class: 'row' }, h('button', { onclick: () => close(false) }, 'No'), h('button', { class: 'primary', onclick: () => close(true) }, 'Yes')));
  }).then((v) => v === true);

  const ctx = () => { const b = currentBuffer(); return { lisp, files: reach, ask, confirm: setting('org-confirm-babel-evaluate') !== 'nil', buffer: { name: b.title ?? null, file: b.name ?? null, modified: Boolean(b.dirty), readOnly: Boolean(b.readOnly) } }; };
  const apply = (b, r) => { if (r.message) message(r.message); if (r.text !== undefined && r.text !== b.text) session.apply(b.id, { text: r.text }); };
  let reach = null; // the files Lisp can go through, while a command runs
  let maps = false; // whether a block has called org-map-entries: a function defined then can be called by any later one
  const guard = async (b, f) => { try { maps ||= mapsEntries(b.text); apply(b, await d.runLisp(maps ? `org-map-entries\n${b.text}` : '', async (files) => { reach = files; try { lisp.setBuffer(b.text, d.cursorOffset() + 1, ctx().buffer); return await f(); } finally { reach = null; } })); return true; } catch (e) { failure(e); return true; } };

  /** C-c C-c: runs what is at the cursor. Resolves to false when there is nothing to run there (the key then does what it did before). */
  function ctrlCC() {
    const b = currentBuffer();
    if (!b || b.kind || b.readOnly) return false;
    const { line, col } = where(b.text);
    const lines = b.text.split('\n');
    if (babel.blockAt(b.text, line)) { guard(b, () => babel.executeBlock(b.text, line, ctx())); return true; }
    if (babel.callAt(b.text, line)) { guard(b, () => babel.executeCall(b.text, line, ctx())); return true; }
    if (babel.inlineAt(b.text, line, col)) { guard(b, () => babel.executeInline(b.text, line, col, ctx())); return true; }
    if (/^[ \t]*#\+results(?:\[[0-9a-f]+\])?:/i.test(lines[line] ?? '')) { message('‘C-c C-c’ can do nothing useful here'); return true; }
    return false;
  }

  /** org-babel-execute-src-block: the block at the cursor, whatever the cursor does on its lines. */
  function executeBlock() {
    const b = currentBuffer();
    const { line } = where(b.text);
    if (!babel.blockAt(b.text, line)) { message('No source block at point', true); return; }
    guard(b, () => babel.executeBlock(b.text, line, ctx()));
  }

  const runRange = (from, to) => { const b = currentBuffer(); return guard(b, async () => { const r = await babel.executeRange(b.text, from(b.text), to(b.text), ctx()); return { text: r.text, message: r.messages.at(-1) }; }); };
  const executeBuffer = () => runRange(() => 0, () => Infinity);
  function executeSubtree() {
    const b = currentBuffer();
    const lines = b.text.split('\n');
    const { line } = where(b.text);
    let start = line;
    while (start >= 0 && !/^\*+[ \t]/.test(lines[start])) start--;
    if (start < 0) { executeBuffer(); return; }
    const level = /^\*+/.exec(lines[start])[0].length;
    let end = lines.length;
    for (let i = start + 1; i < lines.length; i++) { const m = /^(\*+)[ \t]/.exec(lines[i]); if (m && m[1].length <= level) { end = i; break; } }
    runRange(() => start, () => end);
  }

  /** C-c C-v k; with a prefix argument the results of every block in the buffer go. */
  function removeResult(all = false) {
    const b = currentBuffer();
    const { line } = where(b.text);
    const t = all ? babel.removeAllResults(b.text) : babel.removeResult(b.text, line);
    if (t === b.text) { message('No result to remove'); return; }
    session.apply(b.id, { text: t });
  }

  /** C-c C-v v: shows the code the block at the cursor would run, in a buffer of its own. */
  async function expand() {
    const b = currentBuffer();
    const { line } = where(b.text);
    if (!babel.blockAt(b.text, line)) { message('No source block at point', true); return; }
    try {
      const r = await babel.expandBlock(b.text, line, ctx());
      session.select(session.newScratch(`*Org-Babel Preview ${d.baseName(b)}[ ${r.lang} ]*`, r.code));
    } catch (e) { failure(e); }
  }

  /** C-c C-v d: a new block at the cursor or around the selected lines, or the block at the cursor split in two. */
  async function demarcate() {
    const b = currentBuffer();
    const at = d.cursorOffset();
    const region = d.region();
    const { line } = where(b.text);
    const inside = babel.blockAt(b.text, line);
    let lang = '';
    if (region || !inside || line === inside.begin || line === inside.end) {
      lang = await d.askText({ prompt: 'Lang: ', title: 'Language', complete: (v) => ['calc', 'emacs-lisp'].filter((x) => x.startsWith(v)).map((x) => ({ label: x, value: x, hint: x })) });
      if (lang === null || lang === undefined) return;
    }
    const r = babel.demarcate(b.text, at, { lang, region });
    session.apply(b.id, { text: r.text });
    d.placeOffset(r.point);
    if (r.message) message(r.message);
  }

  const here = () => { const b = currentBuffer(); const { line } = where(b.text); if (!babel.blockAt(b.text, line)) throw new Error('No source block at point'); return { b, line }; };
  const guarded = (f) => async () => { try { await f(); } catch (e) { failure(e); } };
  const pickName = (title, prompt, names) => d.askText({ prompt, title, ok: 'Go', complete: (v) => names.filter((n) => n.startsWith(v)).map((x) => ({ label: x, value: x, hint: x })) });

  /** C-c C-v g and C-c C-v r: the cursor goes to the block, or the result, of a name. */
  const gotoBlock = guarded(async () => {
    const all = babel.blocks(currentBuffer().text).filter((b) => b.name);
    const name = await pickName('Go to a source block', 'Source block name:', all.map((b) => b.name));
    if (!name) return;
    const to = all.find((b) => b.name === name);
    if (!to) throw new Error(`Source block ‘${name}’ not found in this buffer`);
    d.placeLine(to.begin);
  });
  const gotoResult = guarded(async () => {
    const all = babel.namedResults(currentBuffer().text);
    const name = await pickName('Go to a result', 'Source block name:', all.map(([n]) => n));
    if (!name) return;
    const to = all.find(([n]) => n === name);
    if (!to) throw new Error(`Result ‘${name}’ not found in this buffer`);
    d.placeLine(to[1]);
  });
  /** C-c C-v c: whether a header argument looks misspelled. */
  const checkBlock = guarded(() => {
    const { b, line } = here();
    const odd = babel.suspectArgs(b.text, line);
    if (odd.length) throw new Error(odd.map(([k, x]) => `Supplied header "${k}" is suspiciously close to "${x}"`).join('; '));
    message('No suspicious header arguments found.');
  });
  /** C-c C-v o: the result of the block in a buffer of its own; a block without one runs first. */
  const openResult = guarded(async () => {
    const { b, line } = here();
    if (babel.resultOf(b.text, line) === null) await guard(b, () => babel.executeBlock(b.text, line, ctx()));
    const got = babel.resultOf(currentBuffer().text, line);
    if (got === null) throw new Error('The block has no result');
    session.select(session.newScratch('*Org Babel Results*', `${got.join('\n')}\n`));
  });
  /** C-c C-v I: the language, name and header arguments the block runs with. */
  const viewInfo = guarded(async () => {
    const { b, line } = here();
    const block = babel.blockAt(b.text, line);
    const args = [...babel.headerArgs(b.text, block)].filter(([, v]) => v !== undefined && v !== null && v !== '').sort(([x], [y]) => (x < y ? -1 : 1));
    await d.showText('Source block', `Lang: ${block.lang}\n${block.name ? `Name: ${block.name}\n` : ''}Header arguments:\n${args.map(([k, v]) => `  ${k.padEnd(12)}${v instanceof Map ? [...v.values()].join(' ') : v}`).join('\n')}`);
  });
  /** C-c C-v a: the hash :cache would write. */
  const showHash = guarded(async () => { const { b, line } = here(); message(await babel.blockHash(b.text, line, ctx())); });
  /** C-c C-v j: asks for a header argument and its value, and adds them to the block's first line. */
  const insertHeaderArg = guarded(async () => {
    const { b, line } = here();
    const typed = await pickName('Header argument', 'Header argument:', babel.HEADER_ARGS);
    if (!typed) return;
    const arg = typed.startsWith(':') ? typed : `:${typed}`;
    const value = await d.askText({ prompt: `Value of ${arg}:`, title: 'Header argument', ok: 'Insert' });
    if (value === undefined || value === null) return;
    session.apply(b.id, { text: babel.withHeaderArg(b.text, line, arg, value.trim()) });
  });

  /** C-c C-v t: writes the :tangle files beside this one. */
  async function tangle(b = currentBuffer()) {
    try {
      const files = await babel.tangle(b.text, d.baseName(b), ctx());
      if (!files.length) { message('No code blocks to tangle'); return; }
      const outs = [];
      for (const [file, text] of files) outs.push({ file, name: await d.targetName(b, file), text });
      if (!(await d.writeTangled(outs))) { message('Canceled'); return; }
      message(files.length === 1 ? `Tangled 1 file: ${files[0][0]}` : `Tangled ${files.length} files`);
    } catch (e) { failure(e); }
  }

  /** C-c C-v f: tangles a file by name, without opening it. */
  const tangleFile = guarded(async () => {
    const from = currentBuffer();
    const typed = await d.askText({ prompt: 'File to tangle:', title: 'Tangle a file', ok: 'Tangle', value: from?.name ?? '' });
    if (!typed) return;
    const name = d.fullName(typed);
    const open = session.state().buffers.find((x) => x.name === name);
    const text = open ? open.text : (await d.read(name))?.text;
    if (text === undefined || text === null) throw new Error(`${typed} does not exist`);
    await tangle({ name, title: typed, text });
  });

  /** org-babel-detangle: the code in the link comments of this (tangled) buffer goes back into the source file's blocks. */
  async function detangle() {
    const b = currentBuffer();
    try {
      if (!b?.name) throw new Error('Save the buffer to a file before detangling');
      const names = new Map();
      const nameOf = async (file) => { if (!names.has(file)) names.set(file, await d.targetName(b, file)); return names.get(file); };
      const read = async (file) => {
        const name = await nameOf(file);
        const open = session.state().buffers.find((x) => x.name === name);
        return open ? open.text : (await d.read(name))?.text ?? null;
      };
      const r = await babel.detangle(b.text, b.name, read);
      for (const f of r.files) {
        const name = await nameOf(f.file);
        const open = session.state().buffers.find((x) => x.name === name);
        if (open) session.apply(open.id, { text: f.text });
        else if ((await d.write(name, f.text))?.ok === false) throw new Error(`Could not write ${f.file}`);
      }
      message(`Detangled ${r.count} code blocks`);
    } catch (e) { failure(e); }
  }

  // ---- C-c ' ----------------------------------------------------------------------------------------------------------------------------
  /** Opens the block at the cursor in an edit buffer; false when the cursor is not in a source block. */
  function editSpecial() {
    const b = currentBuffer();
    if (!b || b.kind) return false;
    const { line } = where(b.text);
    if (!babel.blockAt(b.text, line)) return false;
    const info = babel.editInfo(b.text, line, sourceIndent().preserve);
    const at = d.cursorOffset();
    const id = session.newScratch(`*Org Src ${d.baseName(b)}[ ${info.lang} ]*`, info.code);
    edits.set(id, { from: b.id, begin: info.begin, lang: info.lang });
    session.select(id);
    // the cursor stays at its place in the code: on the first line of the block it is at the start, on the last one at the end
    const rows = b.text.split('\n'); const code = info.code.split('\n');
    const col = at - rows.slice(0, line).reduce((n, l) => n + l.length + 1, 0);
    const k = line - info.begin - 1;
    const offset = (n, c) => code.slice(0, n).reduce((x, l) => x + l.length + 1, 0) + c;
    d.placeOffset(line <= info.begin ? 0 : line >= info.end ? info.code.replace(/\n$/, '').length : offset(k, Math.max(0, Math.min(code[k].length, col - (rows[line].length - code[k].length)))));
    return true;
  }
  const inEdit = (id) => edits.has(id);

  /** TAB where the language has indentation rules (Emacs Lisp): in a block's body, or in its C-c ' buffer. False when TAB should do what it does elsewhere. */
  const sourceIndent = () => ({ preserve: setting('org-src-preserve-indentation') === 't', extra: setting('org-edit-src-content-indentation') ? Number(setting('org-edit-src-content-indentation')) : 2 });
  let lastTab = null; // the text and place the last TAB left: TAB there again goes one level out in Python
  function tab() {
    const b = currentBuffer();
    if (!b || b.kind || b.readOnly || setting('org-src-tab-acts-natively') === 'nil') return false;
    const at = d.cursorOffset();
    const { line } = where(b.text);
    const adapt = String(setting('org-adapt-indentation') ?? '').replace(/^'/, ''); const emulate = String(setting('org-cycle-emulate-tab') ?? '').replace(/^'/, '');
    if (!edits.has(b.id)) {
      const k = babel.blockAt(b.text, line);
      if (k && line > k.begin && line < k.end && adapt === 'headline-data') return true; // with that setting Emacs leaves a source block's lines alone on TAB
      if (emulate === 'nil' || emulate === 'white') return false; // TAB in text cycles the heading then
    }
    const again = lastTab !== null && lastTab.text === b.text && lastTab.at === at;
    let r;
    const e = edits.get(b.id);
    if (e) {
      const python = /^python/i.test(e.lang);
      if (!python && babel.languageOf(e.lang) !== 'emacs-lisp') return false;
      const want = python ? pythonIndent(b.text, line, again) : indentOf(b.text, line);
      const lines = b.text.split('\n');
      const old = /^[ \t]*/.exec(lines[line])[0].length;
      if (want === null) return true;
      lines[line] = ' '.repeat(want) + lines[line].slice(old);
      r = { text: lines.join('\n'), old, indent: want };
    } else r = babel.tabLine(b.text, line, { again: Boolean(again), ...sourceIndent() });
    if (!r) return false;
    if (r.text !== b.text) session.apply(b.id, { text: r.text });
    const lengths = (t) => t.split('\n').slice(0, line).reduce((a, l) => a + l.length + 1, 0);
    const start = lengths(b.text);
    // the lines above may have moved too (writing a block back re-indents all of it), so the caret follows the line's new start
    const col = at - start;
    d.placeOffset(lengths(r.text) + (col <= r.old ? r.indent : col + (r.indent - r.old)));
    lastTab = { text: r.text, at: d.cursorOffset() };
    return true;
  }

  /** C-c ' in an edit buffer: the code goes back into the block, indented two spaces, and the edit buffer closes. */
  function finishEdit() {
    const e = currentBuffer();
    const at = edits.get(e.id);
    const src = session.state().buffers.find((x) => x.id === at.from);
    const p = d.cursorOffset(); const row = e.text.slice(0, p).split('\n').length - 1; const col = p - (e.text.lastIndexOf('\n', p - 1) + 1);
    if (!src) { message('The source buffer is gone', true); return; }
    try {
      session.apply(src.id, { text: babel.writeBack(src.text, at.begin, e.text, sourceIndent().extra, sourceIndent().preserve) });
    } catch (err) { failure(err); return; }
    edits.delete(e.id);
    session.close(e.id, { force: true });
    session.select(src.id);
    const rows = session.state().buffers.find((x) => x.id === src.id).text.split('\n'); const own = rows[at.begin + 1 + row] ?? '';
    const code = e.text.split('\n')[row] ?? '';
    d.placeOffset(rows.slice(0, at.begin + 1 + row).reduce((n, l) => n + l.length + 1, 0) + (own.trim() ? own.length - code.length + col : 0));
  }
  function abandonEdit() {
    const e = currentBuffer();
    const at = edits.get(e.id);
    edits.delete(e.id);
    session.close(e.id, { force: true });
    if (session.state().buffers.some((x) => x.id === at.from)) session.select(at.from);
  }
  const forget = (id) => edits.delete(id);
  const editIds = () => [...edits.keys()];

  // ---- export ---------------------------------------------------------------------------------------------------------------------------
  /** The lines under a heading tagged :noexport:, which the export leaves out and Babel must not run. */
  function noexport(text) {
    const lines = text.split('\n');
    const out = new Set();
    for (let i = 0; i < lines.length; i++) {
      const m = /^(\*+)[ \t].*[ \t]:(?:[^\s:]+:)*noexport:(?:[^\s:]+:)*[ \t]*$/.exec(lines[i]);
      if (!m) continue;
      let k = i;
      do { out.add(k); k++; } while (k < lines.length && !(/^(\*+)[ \t]/.exec(lines[k])?.[1].length <= m[1].length));
    }
    return out;
  }
  /** The text an export reads: blocks marked :exports both or results are run (after the question) and their results written in. */
  async function prepareExport(text, origin = [], files = null) {
    if (!/#\+(?:begin_src|call:)|src_|call_/i.test(text)) { origin.length = 0; text.split('\n').forEach((_, i) => origin.push(i)); return text; }
    let memo = { text: null, set: null };
    const skip = (t, i) => { if (memo.text !== t) memo = { text: t, set: noexport(t) }; return memo.set.has(i); };
    return babel.prepareExport(text, { ...ctx(), files }, skip, origin);
  }

  return { mapsEntries: () => maps, gotoBlock, gotoResult, checkBlock, openResult, viewInfo, showHash, insertHeaderArg, tangleFile, ctrlCC, executeBlock, executeBuffer, executeSubtree, removeResult, expand, demarcate, tab, tangle, detangle, editSpecial, inEdit, finishEdit, abandonEdit, forget, edits: editIds, prepareExport };
}
