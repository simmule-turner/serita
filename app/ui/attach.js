// Attachments (C-c C-a): the dispatcher, the Folder view, Set and Unset DIR, and following attachment: links.
// The text and name rules are in core/attach.js; this file asks the questions and does the storage work.
// `ctx` is what main.js lends: the buffer, prompts, storage, and a way to open a file as a buffer.

import { attachConfig, attachProps, prepare, idFolders, folderName, insideName, dirProblem, safeFileName, baseName, attachmentLink, linkName, appendToBody } from '../../core/attach.js';
import { parseName } from '../../core/names.js';
import { analyze } from '../../core/outline.js';
import { setProperty, deleteProperty } from '../../core/properties.js';
import { setTags } from '../../core/outline-edit.js';

const TEXT = /\.(?:org|txt|md|el|json|csv|tsv|html?|css|js|mjs|py|sh|ics|vcf|xml|yaml|yml|tex|bib|log|ini|conf)$/i;
const mb = (n) => `${Math.round(n / 104857.6) / 10} MB`;
const size = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 102.4) / 10} KB` : mb(n));
const stamp = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}${String(d.getSeconds()).padStart(2, '0')}`;

export function createAttach(ctx) {
  const { h } = ctx;
  const cfg = () => attachConfig(ctx.setting);
  const store = () => ctx.storage;
  /** Folders already looked up, by the key of the heading's ID or DIR: the storage name, for the sync lookups of the Outline view. */
  const known = new Map();
  const counts = new Map();

  const fail = (m) => { throw new Error(m); };
  const providerOk = () => {
    const p = parseName(ctx.bufferName()).provider;
    if (p !== 'github' && p !== 'webdav') fail('Attachments need a file on GitHub or WebDAV');
  };

  /** Lists a folder: [{ name, full, size }] with names relative to the folder. */
  async function listFolder(folder) {
    const prefix = `${folder}/`;
    return (await store().entries(prefix)).filter((e) => !e.folder && e.name.startsWith(prefix))
      .map((e) => ({ name: e.name.slice(prefix.length), full: e.name, size: e.size }));
  }

  /** The heading's folder: DIR, else the first ID layout that has files, else the first layout. null when it has neither DIR nor ID. */
  async function folderOf(line) {
    providerOk();
    const c = cfg();
    const b = ctx.bufferName();
    const p = attachProps(ctx.text(), line, { inherit: c.inherit });
    if (p.dir) {
      const bad = dirProblem(p.dir.value);
      if (bad) fail(bad);
      return folderName(p.dir.value, b);
    }
    if (!p.id) return null;
    const options = idFolders(p.id.value, c.idDir, c.layouts);
    if (!options.length) fail('No attachment folder layout fits this ID');
    for (const o of options) {
      const name = folderName(o, b);
      if ((await listFolder(name)).length) { known.set(p.id.value, name); return name; }
    }
    const name = folderName(options[0], b);
    known.set(p.id.value, name);
    return name;
  }

  /** The folder, made ready for a new file: the heading gets an ID (or DIR) and the tag first, as org-attach-dir-get-create does. */
  async function folderForNew(line) {
    providerOk();
    const c = cfg();
    let p = attachProps(ctx.text(), line, { inherit: c.inherit });
    if (!p.dir && !p.id) {
      let how = c.newMethod;
      if (how === 'ask') how = await ctx.choose('New attachment folder', [{ label: 'By ID', meta: 'a folder named from the ID', value: 'id' }, { label: 'By DIR', meta: 'a folder you name', value: 'dir' }]);
      if (how === undefined) return undefined;
      if (how === 'nil') fail('This heading has no attachment folder; set DIR or an ID');
      if (how === 'dir') { if (!(await setDir(line))) return undefined; } else commitPrepare(line, true);
    } else commitPrepare(line, !p.dir && !p.id);
    return folderOf(line);
  }

  const commitPrepare = (line, needId) => {
    const c = cfg();
    const r = prepare(ctx.text(), line, { newId: () => crypto.randomUUID(), tag: c.autoTag, needId });
    if (r.text !== ctx.text()) ctx.apply(r.text);
  };

  const headingTitle = (line) => analyze(ctx.text()).heads.find((x) => x.line === line)?.title ?? '';

  async function files(line) {
    const folder = await folderOf(line);
    const out = folder ? await listFolder(folder) : [];
    counts.set(line, out.length);
    return { folder, files: out };
  }

  // ---- Putting files in ------------------------------------------------------------------------------

  /** Writes one file into the folder, with the size checks and the refusal to replace. Returns the name used, or null. */
  async function putFile(folder, name, blob) {
    const c = cfg();
    const safe = name.includes('/') && insideName(name) ? name : safeFileName(name);
    if (blob.size > c.maxBytes) { ctx.message(`${safe} is larger than ${mb(c.maxBytes)}`, true); return null; }
    if (blob.size > c.warnBytes && !(await ctx.confirm(`${safe} is ${mb(blob.size)}. Attach it anyway?`))) return null;
    const r = await store().writeBytes(`${folder}/${safe}`, blob);
    if (!r.ok) { ctx.message(`File already exists: ${safe}`, true); return null; }
    return safe;
  }

  const storeLinkFor = (name, line) => {
    const how = cfg().storeLink;
    if (how === 'nil') return;
    ctx.keepLink(attachmentLink(name), name);
  };

  /** The files the person picks. `capture` asks for the camera. */
  function pickFiles({ multiple = true, accept = '', capture = null } = {}) {
    return new Promise((resolve) => {
      const input = h('input', { type: 'file', ...(multiple ? { multiple: 'multiple' } : {}), ...(accept ? { accept } : {}), ...(capture ? { capture } : {}) });
      input.addEventListener('change', () => resolve([...input.files]));
      input.addEventListener('cancel', () => resolve([]));
      input.click();
    });
  }

  async function attachPicked(line, picked, { move = false } = {}) {
    if (!picked.length) return;
    const folder = await folderForNew(line);
    if (!folder) return;
    const done = [];
    for (const f of picked) {
      const n = await putFile(folder, f.name, f);
      if (n) { done.push(n); storeLinkFor(n, line); }
    }
    counts.delete(line);
    if (done.length) ctx.message(`Attached ${done.length === 1 ? done[0] : `${done.length} files`}`);
    if (move && done.length) ctx.message(`Attached ${done.length === 1 ? done[0] : `${done.length} files`}. The original stays on your device; delete it there.`);
  }

  async function fromUrl(line) {
    const url = await ctx.ask({ prompt: 'URL to attach:', title: 'Attach from a URL', help: 'The address of the file. The site must allow it to be fetched from a web page.', require: true });
    if (!url) return;
    const folder = await folderForNew(line);
    if (!folder) return;
    let blob;
    try {
      const res = await fetch(url.trim());
      if (!res.ok) fail(`The server answered ${res.status}`);
      blob = await res.blob();
    } catch (e) { ctx.message(`Cannot fetch ${url.trim()}: ${e.message}. The site may not allow it.`, true); return; }
    const name = baseName(url.trim()) || `download-${stamp(new Date())}`;
    const n = await putFile(folder, name, blob);
    if (n) { storeLinkFor(n, line); counts.delete(line); ctx.message(`Attached ${n}`); }
  }

  async function record(line) {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') fail('This browser cannot record audio');
    let media;
    try { media = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { fail('The microphone is not available'); }
    const chunks = [];
    const rec = new MediaRecorder(media);
    rec.addEventListener('dataavailable', (e) => { if (e.data.size) chunks.push(e.data); });
    const stopped = new Promise((r) => rec.addEventListener('stop', r));
    rec.start();
    const save = await ctx.panel((sheet, close) => {
      const t0 = Date.now();
      const clock = h('p', {}, '0:00');
      const timer = setInterval(() => { if (!sheet.isConnected) { clearInterval(timer); return; } const s = Math.floor((Date.now() - t0) / 1000); clock.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, 500);
      ctx.put(sheet, h('h2', {}, 'Recording'), clock,
        h('div', { class: 'row' }, h('button', { onclick: () => { clearInterval(timer); close(false); } }, 'Discard'), h('button', { class: 'primary', onclick: () => { clearInterval(timer); close(true); } }, 'Stop and attach')));
    });
    rec.stop(); media.getTracks().forEach((t) => t.stop());
    await stopped;
    if (save !== true || !chunks.length) return;
    const type = rec.mimeType || 'audio/webm';
    const blob = new Blob(chunks, { type });
    await attachPicked(line, [new File([blob], `recording-${stamp(new Date())}.${/mp4|aac/.test(type) ? 'm4a' : /ogg/.test(type) ? 'ogg' : 'webm'}`, { type })]);
  }

  async function newTextFile(line) {
    const name = await ctx.ask({ prompt: 'New file name:', title: 'New text file', help: 'For example notes.org.', require: true });
    if (!name) return;
    const inside = insideName(name.trim());
    if (!inside) { ctx.message('That name cannot be used inside the folder', true); return; }
    const folder = await folderForNew(line);
    if (!folder) return;
    const n = await putFile(folder, inside, new Blob([''], { type: 'text/plain' }));
    if (!n) return;
    counts.delete(line);
    ctx.message(`Created ${n}`);
    if (TEXT.test(n)) await ctx.visit(`${folder}/${n}`);
  }

  async function linkFile(line) {
    const name = await ctx.ask({ prompt: 'Link to file:', title: 'Link a file', help: 'A file in your storage, such as github:docs/plan.pdf. A link to it is stored in the entry; the file is not copied.', require: true });
    if (!name) return;
    ctx.apply(appendToBody(ctx.text(), line, `[[file:${name.trim()}]]`));
    ctx.message(`Linked ${name.trim()}`);
  }

  // ---- Using what is there ----------------------------------------------------------------------------

  async function pickOne(line, title) {
    const { folder, files: list } = await files(line);
    if (!list.length) { ctx.message('No attachments'); return null; }
    const name = await ctx.choose(title, list.map((f) => ({ label: f.name, meta: f.size === null ? '' : size(f.size), value: f.name })));
    return name === undefined ? null : { folder, name, full: `${folder}/${name}` };
  }

  async function view(full, name) {
    const blob = await store().readBytes(full);
    if (!blob) { ctx.message(`Cannot read ${name}`, true); return; }
    const url = URL.createObjectURL(blob);
    const shows = /^(image|audio|video|text)\//.test(blob.type) || /pdf/.test(blob.type) || /\.(?:png|jpe?g|gif|webp|svg|pdf|mp3|m4a|wav|ogg|mp4|webm|txt)$/i.test(name);
    if (shows) { window.open(url, '_blank', 'noopener'); setTimeout(() => URL.revokeObjectURL(url), 60000); return; }
    save(url, name);
  }
  const save = (url, name) => {
    const a = h('a', { href: url, download: name.split('/').pop() });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  async function download(full, name) {
    const blob = await store().readBytes(full);
    if (!blob) { ctx.message(`Cannot read ${name}`, true); return; }
    save(URL.createObjectURL(blob), name);
  }
  async function inApp(full, name) {
    if (!TEXT.test(name)) { ctx.message(`${name} is not a text file; use Open to view it`, true); return; }
    await ctx.visit(full);
  }

  async function remove(line, one) {
    if (one) {
      const f = await pickOne(line, 'Delete which attachment?');
      if (!f) return;
      if (!(await ctx.confirm(`Delete ${f.name}?`))) return;
      await store().remove(f.full);
      counts.delete(line);
      ctx.message(`Deleted ${f.name}`);
      return;
    }
    const { files: list } = await files(line);
    if (!list.length) { ctx.message('No attachments'); return; }
    if (!(await ctx.confirm(`Delete all ${list.length} attachments of this heading?`))) return;
    for (const f of list) await store().remove(f.full);
    counts.delete(line);
    setTagOff(line);
    ctx.message(`Deleted ${list.length} ${list.length === 1 ? 'attachment' : 'attachments'}`);
  }

  const setTagOff = (line) => {
    const tag = cfg().autoTag;
    const hd = analyze(ctx.text()).heads.find((x) => x.line === line);
    if (tag && hd?.tags.includes(tag)) ctx.apply(setTags(ctx.text(), line, hd.tags.filter((t) => t !== tag), ctx.tagsColumn()).text);
  };

  /** C-c C-a z: the tag follows the files. */
  async function sync(line) {
    const { files: list } = await files(line);
    const tag = cfg().autoTag;
    if (!tag) { ctx.message('org-attach-auto-tag is nil, so there is no tag to keep'); return; }
    const hd = analyze(ctx.text()).heads.find((x) => x.line === line);
    if (list.length && !hd.tags.includes(tag)) { ctx.apply(setTags(ctx.text(), line, [...hd.tags, tag], ctx.tagsColumn()).text); ctx.message(`Added the ${tag} tag`); }
    else if (!list.length && hd.tags.includes(tag)) { setTagOff(line); ctx.message(`No attachments; removed the ${tag} tag`); }
    else ctx.message(list.length ? 'In sync' : 'No attachments');
  }

  // ---- DIR ---------------------------------------------------------------------------------------------

  /** C-c C-a s: asks for the folder and sets DIR. Returns whether it was set. */
  async function setDir(line) {
    providerOk();
    const c = cfg();
    const now = attachProps(ctx.text(), line).dir?.value ?? '';
    const answer = await ctx.ask({ prompt: 'Attachment folder:', title: 'Set DIR', help: 'A folder name, relative to this file, or starting with / from the top of the storage. It is created when the first file arrives.', value: now, require: true });
    if (answer === undefined || answer.trim() === '') return false;
    let dir = answer.trim().replace(/\/+$/, '') || answer.trim();
    const bad = dirProblem(dir);
    if (bad) { ctx.message(bad, true); return false; }
    if (!c.relative && !dir.startsWith('/')) dir = `/${folderName(dir, ctx.bufferName()).replace(/^[a-z]+:/, '')}`;
    ctx.apply(setProperty(ctx.text(), line, 'DIR', dir).text);
    commitPrepare(line, false);
    ctx.message(`DIR set to ${dir}`);
    return true;
  }

  /** C-c C-a S: removes DIR; files in it are moved to the ID folder, deleted, or left. */
  async function unsetDir(line) {
    const p = attachProps(ctx.text(), line);
    if (!p.dir || p.dir.line !== line) { ctx.message('This heading has no DIR property of its own', true); return; }
    const old = await folderOf(line).catch(() => null);
    const list = old ? await listFolder(old) : [];
    let what = 'leave';
    if (list.length) {
      what = await ctx.choose(`Unset DIR (${list.length} ${list.length === 1 ? 'file' : 'files'} in it)`, [
        { label: 'Move to the ID folder', meta: 'the files follow the heading', value: 'move' },
        { label: 'Delete the files', value: 'delete' },
        { label: 'Leave the files', meta: 'only the property goes', value: 'leave' }]);
      if (what === undefined) return;
    }
    let text = deleteProperty(ctx.text(), line, 'DIR').text;
    if (what === 'move') {
      if (!attachProps(text, line).id) text = prepare(text, line, { newId: () => crypto.randomUUID(), tag: cfg().autoTag }).text;
      ctx.apply(text);
      const dest = await folderOf(line);
      for (const f of list) {
        const blob = await store().readBytes(f.full);
        if (!blob) continue;
        if (await putFile(dest, f.name, blob)) await store().remove(f.full);
      }
      ctx.message(`DIR removed; ${list.length} moved`);
      return;
    }
    if (what === 'delete') for (const f of list) await store().remove(f.full);
    ctx.apply(text);
    ctx.message(what === 'delete' ? `DIR removed; ${list.length} deleted` : 'DIR removed');
  }

  // ---- The Folder view -----------------------------------------------------------------------------------

  async function folderView(line) {
    for (;;) {
      const { folder, files: list } = await files(line);
      const act = await ctx.panel((sheet, close) => {
        const boxes = list.map((f) => h('input', { type: 'checkbox', 'aria-label': f.name }));
        const picked = () => list.filter((_, i) => boxes[i].checked);
        const go = (what) => () => { const s = picked(); if (!s.length) { ctx.message('Select a file first', true); return; } close({ what, files: s }); };
        ctx.put(sheet, h('h2', {}, `Attachments · ${headingTitle(line) || '(empty heading)'}`),
          h('p', { class: 'note' }, folder ? `${list.length} ${list.length === 1 ? 'file' : 'files'} in ${folder.replace(/^[a-z]+:/, '')}` : 'No folder yet'),
          h('div', { class: 'list' }, list.length ? list.map((f, i) => h('label', { class: 'item' }, boxes[i], h('span', {}, f.name), f.size === null ? null : h('span', { class: 'meta' }, size(f.size)))) : h('p', { class: 'note' }, 'No attachments')),
          h('div', { class: 'row' }, h('button', { onclick: go('open') }, 'Open'), h('button', { onclick: go('save') }, 'Save'), h('button', { onclick: go('delete') }, 'Delete')),
          h('div', { class: 'row' }, h('button', { onclick: go('copy') }, 'Copy to heading…'), h('button', { onclick: go('move') }, 'Move to heading…'), h('button', { onclick: () => close({ what: 'add' }) }, 'Attach…')));
      });
      if (!act) return;
      try {
        if (act.what === 'add') { await dispatch(line); return; }
        if (act.what === 'open') { for (const f of act.files) await view(f.full, f.name); return; }
        if (act.what === 'save') { for (const f of act.files) await download(f.full, f.name); return; }
        if (act.what === 'delete') {
          if (!(await ctx.confirm(`Delete ${act.files.length === 1 ? act.files[0].name : `${act.files.length} files`}?`))) continue;
          for (const f of act.files) await store().remove(f.full);
          counts.delete(line);
          ctx.message(`Deleted ${act.files.length === 1 ? act.files[0].name : `${act.files.length} files`}`);
          continue;
        }
        const target = await ctx.pickHeading();
        if (target === undefined || target === line) continue;
        const dest = await folderForNew(target);
        if (!dest) continue;
        let n = 0;
        for (const f of act.files) {
          const blob = await store().readBytes(f.full);
          if (!blob) continue;
          if (await putFile(dest, f.name, blob)) { n++; if (act.what === 'move') await store().remove(f.full); }
        }
        counts.delete(line); counts.delete(target);
        ctx.message(`${act.what === 'move' ? 'Moved' : 'Copied'} ${n} ${n === 1 ? 'file' : 'files'}`);
      } catch (e) { ctx.message(e.message, true); return; }
    }
  }

  // ---- The dispatcher ------------------------------------------------------------------------------------

  const KEYS = [
    ['a', 'Attach a file', 'attach'], ['c', 'Copy a file in', 'copy'], ['m', 'Move a file in', 'move'], ['l', 'Link to a file', 'link'],
    ['p', 'Photo or video', 'photo'], ['r', 'Record audio', 'record'], ['u', 'From a URL', 'url'], ['n', 'New text file', 'new'],
    ['b', 'Open as buffer', 'buffer'], ['o', 'Open', 'open'], ['O', 'Open in the app', 'app'], ['f', 'Folder', 'folder'],
    ['d', 'Delete one', 'delete'], ['D', 'Delete all', 'delete-all'], ['s', 'Set DIR', 'set-dir'], ['S', 'Unset DIR', 'unset-dir'], ['z', 'Sync', 'sync'],
  ];

  async function run(what, line) {
    switch (what) {
      case 'attach': return attachPicked(line, await pickFiles(), { move: cfg().method === 'mv' });
      case 'copy': return attachPicked(line, await pickFiles());
      case 'move': return attachPicked(line, await pickFiles({ multiple: false }), { move: true });
      case 'photo': return attachPicked(line, await pickFiles({ multiple: false, accept: 'image/*,video/*', capture: 'environment' }));
      case 'link': return linkFile(line);
      case 'record': return record(line);
      case 'url': return fromUrl(line);
      case 'new': return newTextFile(line);
      case 'buffer': case 'app': { const f = await pickOne(line, 'Open which attachment?'); return f && inApp(f.full, f.name); }
      case 'open': { const f = await pickOne(line, 'Open which attachment?'); return f && view(f.full, f.name); }
      case 'folder': return folderView(line);
      case 'delete': return remove(line, true);
      case 'delete-all': return remove(line, false);
      case 'set-dir': return setDir(line);
      case 'unset-dir': return unsetDir(line);
      case 'sync': return sync(line);
      default: return undefined;
    }
  }

  /** org-attach-expert: no menu, only a prompt that takes the key. */
  function expert() {
    return ctx.panel((sheet, close) => {
      const input = h('input', { autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Attach command', maxlength: '1' });
      const take = () => { const k = KEYS.find((x) => x[0] === input.value); input.value = ''; if (k) close(k[2]); };
      input.addEventListener('input', take);
      ctx.put(sheet, h('h2', {}, 'Attach command'), h('p', { class: 'note' }, KEYS.map((k) => k[0]).join(' ')), input, h('div', { class: 'row' }, h('button', { onclick: () => close(undefined) }, 'Cancel')));
      input.focus();
    });
  }

  /** C-c C-a: the dispatcher. A key picks a command, as in Emacs. */
  async function dispatch(line) {
    const what = cfg().expert ? await expert() : await ctx.panel((sheet, close) => {
      const off = () => document.removeEventListener('keydown', typed, true);
      const typed = (e) => {
        if (!sheet.isConnected) { off(); return; }
        if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
        const k = KEYS.find((x) => x[0] === e.key);
        if (k) { e.preventDefault(); e.stopPropagation(); off(); close(k[2]); }
      };
      document.addEventListener('keydown', typed, true);
      const half = Math.ceil(KEYS.length / 2);
      const col = (rows) => h('div', { class: 'col' }, ...rows.map(([key, label, value]) => h('button', { class: 'item', onclick: () => { off(); close(value); } }, h('span', {}, label), h('span', { class: 'meta' }, key))));
      ctx.put(sheet, h('h2', {}, 'Attachments'), h('div', { class: 'cols2' }, col(KEYS.slice(0, half)), col(KEYS.slice(half))));
    });
    if (what === undefined) return;
    try { await run(what, line); } catch (e) { ctx.message(e.message, true); }
  }

  // ---- Links --------------------------------------------------------------------------------------------------

  /** [[attachment:NAME]] in the entry at `line`. */
  async function followLink(line, path) {
    const { name, search } = linkName(path);
    const inside = insideName(name);
    if (!inside) { ctx.message(`Cannot use ${name} as an attachment name`, true); return; }
    const hd = analyze(ctx.text()).heads.filter((x) => x.line <= line).pop();
    if (!hd) { ctx.message('No entry holds this link', true); return; }
    const folder = await folderOf(hd.line);
    if (!folder) { ctx.message('This entry has no attachment folder', true); return; }
    const full = `${folder}/${inside}`;
    if (!(await listFolder(folder)).some((f) => f.name === inside)) { ctx.message(`No such attachment: ${inside}`, true); return; }
    if (TEXT.test(inside)) { await ctx.visit(full, search); return; }
    await view(full, inside);
  }

  /** The storage name of an attachment for the Outline view's pictures, from what is known; null while the folder is being looked up. */
  function nameFor(line, name) {
    const inside = insideName(linkName(name).name);
    if (!inside) return null;
    const hd = analyze(ctx.text()).heads.filter((x) => x.line <= line).pop();
    if (!hd) return null;
    let p;
    try { p = attachProps(ctx.text(), hd.line, { inherit: cfg().inherit }); } catch { return null; }
    if (p.dir) return dirProblem(p.dir.value) ? null : `${folderName(p.dir.value, ctx.bufferName())}/${inside}`;
    if (!p.id) return null;
    const f = known.get(p.id.value);
    if (f) return `${f}/${inside}`;
    folderOf(hd.line).then(() => ctx.changed()).catch(() => {});
    return null;
  }

  /** org-attach-archive-delete: before a heading is archived, its attachments go (always, or after asking). */
  async function beforeArchive(line) {
    const how = cfg().archiveDelete;
    if (how === 'nil') return;
    let list;
    try { list = (await files(line)).files; } catch { return; }
    if (!list.length) return;
    if (how === 'query' && !(await ctx.confirm(`Delete the ${list.length} ${list.length === 1 ? 'attachment' : 'attachments'} of this entry too?`))) return;
    for (const f of list) await store().remove(f.full);
    counts.delete(line);
    setTagOff(line);
  }

  const countOf = (line) => counts.get(line);
  return { beforeArchive, dispatch, folderView, setDir, unsetDir, run, followLink, nameFor, countOf, files, KEYS };
}
