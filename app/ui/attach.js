// Attachments (C-c C-a): the dispatcher, the Folder view, Set and Unset DIR, and following attachment: links.
// The text and name rules are in core/attach.js; this file asks the questions and does the storage work.
// `ctx` is what main.js lends: the buffer, prompts, storage, and a way to open a file as a buffer.

import { attachConfig, attachProps, prepare, idFolders, fileProps, folderName, insideName, dirProblem, safeFileName, baseName, attachmentLink, linkName, appendToBody, relName } from '../../core/attach.js';
import { parseName } from '../../core/names.js';
import { analyze } from '../../core/outline.js';
import { scanLine } from '../../core/links.js';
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
  /** Folders already looked up, by the key of the heading's ID or DIR: the storage name, for the sync lookups of the Document view. */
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
      if (how === 'ask') how = await ctx.choose('Create new ID [1] property or DIR [2] property for attachments?', [{ label: 'ID', meta: 'a folder named from a new ID', value: 'id', key: '1' }, { label: 'DIR', meta: 'a folder you name', value: 'dir', key: '2' }]);
      if (how === undefined) return undefined;
      if (how === 'nil') fail('No existing directory.  DIR or ID property has to be explicitly created');
      if (how === 'dir') { if (!(await setDir(line))) return undefined; commitPrepare(line, false); } else commitPrepare(line, true);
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
    if (how === 'nil' || how === 't') return; // t would link the original file, which a browser does not know the path of
    ctx.keepLink(how === 'file' ? `file:${folderNameFor(line)}/${name}` : attachmentLink(name), name);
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
    if (done.length) ctx.message(done.length === 1 ? `File "${done[0]}" is now an attachment` : `${done.length} files are now attachments`);
    if (move && done.length) ctx.message('The original stays on your device; delete it there.');
  }

  async function fromUrl(line) {
    const url = await ctx.ask({ prompt: 'URL of the file to attach:', title: 'Attach from a URL', help: 'The address of the file. The site must allow it to be fetched from a web page.', require: true });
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
    const name = await ctx.ask({ prompt: 'Create attachment named: ', title: 'New attachment', help: 'For example notes.org. The file is made when you save it.', require: true });
    if (!name) return;
    const inside = insideName(name.trim());
    if (!inside) { ctx.message('That name cannot be used inside the folder', true); return; }
    const folder = await folderForNew(line);
    if (!folder) return;
    ctx.message(`New attachment ${inside}`);
    await ctx.visit(`${folder}/${inside}`);
  }

  /** C-c C-a b: the contents of an open buffer become an attachment, named after the buffer; an existing name is an error. */
  async function attachBuffer(line) {
    const open = ctx.buffers();
    const here = open.find((x) => x.id === ctx.currentId?.()) ?? open[0];
    const pick = await ctx.choose(`Buffer whose contents should be attached (default ${here?.name ?? here?.title ?? ''}): `, open.map((x) => ({ label: x.name ?? x.title, value: x.id })));
    if (pick === undefined) return;
    const buf = open.find((x) => x.id === pick);
    const folder = await folderForNew(line);
    if (!folder) return;
    const name = (buf.name ?? buf.title).replace(/^[a-z]+:/, '').split('/').pop();
    const safe = safeFileName(name);
    const r = await store().writeBytes(`${folder}/${safe}`, new Blob([buf.text], { type: 'text/plain' }));
    if (!r.ok) fail('File exists');
    counts.delete(line);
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
    if (!folder) fail('No attachment directory exist');
    if (!list.length) { ctx.message('No attachments'); return null; }
    const name = await ctx.choose(title, list.map((f) => ({ label: f.name, meta: f.size === null ? '' : size(f.size), value: f.name })));
    return name === undefined ? null : { folder, name, full: `${folder}/${name}` };
  }

  /** The type a browser needs to show a file; a stored blob may come back with none, and then it would be saved instead of shown. */
  const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', pdf: 'application/pdf', mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg', mp4: 'video/mp4', webm: 'video/webm', txt: 'text/plain', html: 'text/html', htm: 'text/html', xhtml: 'application/xhtml+xml' };
  const mimeOf = (name, given) => MIME[name.split('.').pop().toLowerCase()] ?? (given && given !== 'application/octet-stream' ? given : '');

  /** Shows a file outside the app: the browser opens what it can, with its own type, and anything else is saved for the device to open. */
  async function view(full, name) {
    const blob = await store().readBytes(full);
    if (!blob) { ctx.message(`Cannot read ${name}`, true); return; }
    const type = mimeOf(name, blob.type);
    try { await ctx.openFile(name.split('/').pop(), type ? new Blob([blob], { type }) : blob); } catch (e) { ctx.message(e.message, true); }
  }
  const save = async (blob, name) => {
    try { if (await ctx.saveFile(name.split('/').pop(), blob)) ctx.message(`Saved ${name.split('/').pop()}`); } catch (e) { ctx.message(e.message, true); }
  };
  async function download(full, name) {
    const blob = await store().readBytes(full);
    if (!blob) { ctx.message(`Cannot read ${name}`, true); return; }
    await save(blob, name);
  }
  async function inApp(full, name) {
    if (!TEXT.test(name)) { ctx.message(`${name} is not a text file; use Open to view it`, true); return; }
    await ctx.visit(full);
  }
  /** o: as org-file-apps does, a file Emacs edits opens in the app, in the Emacs view; an HTML page, a picture, a PDF and the rest go to the device. */
  const open = (full, name) => (TEXT.test(name) && !/\.html?$/i.test(name) ? inApp(full, name) : view(full, name));

  async function remove(line, one) {
    if (one) {
      const f = await pickOne(line, 'Delete attachment: ');
      if (!f) return;
      await store().remove(f.full);
      counts.delete(line);
      ctx.message(`Deleted ${f.name}`);
      return;
    }
    const { folder, files: list } = await files(line);
    if (!list.length) return; // no folder: nothing happens, as in Emacs
    if (folder === ownFolder()) fail('Refusing to delete the folder that holds this file');
    if (!(await ctx.confirm('Really remove all attachments of this entry? '))) return;
    if (!(await ctx.confirm('Recursive? '))) fail('Directory not empty');
    for (const f of list) await store().remove(f.full);
    counts.delete(line);
    setTagOff(line);
    ctx.message('Attachment directory removed');
  }

  /** The storage name of the folder the buffer's file is in. */
  const ownFolder = () => folderName('', ctx.bufferName());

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

  /** C-c C-a s: asks for the folder and sets DIR as typed (an empty answer too). Offers to copy over what the old folder holds, then to delete it. */
  async function setDir(line) {
    providerOk();
    const c = cfg();
    const now = attachProps(ctx.text(), line).dir?.value ?? '';
    const answer = await ctx.ask({ prompt: 'Attachment directory: ', title: 'Attachment directory: ', help: 'A folder name, relative to this file, or starting with / from the top of the storage. It is created when the first file arrives. Empty means the folder of this file.', value: now, require: false });
    if (answer === undefined) return false;
    const dir = answer;
    const bad = dirProblem(dir.trim());
    if (bad) { ctx.message(bad, true); return false; }
    const before = await folderOf(line).catch(() => null);
    const old = before ? await listFolder(before) : [];
    const stored = !c.relative && dir.trim() !== '' && !dir.startsWith('/') ? `/${folderName(dir, ctx.bufferName()).replace(/^[a-z]+:/, '')}` : dir;
    ctx.apply(setProperty(ctx.text(), line, 'DIR', stored).text);
    const after = await folderOf(line).catch(() => null);
    if (before && after && before !== after && old.length) {
      const shown = attachProps(ctx.text(), line).id && !now ? before.replace(/^[a-z]+:/, '') : now;
      if (await ctx.confirm('Copy over attachments from old directory? ')) {
        for (const f of old) { const blob = await store().readBytes(f.full); if (blob) await putFile(after, f.name, blob); }
      }
      if (await ctx.confirm(`Delete ${shown}`)) for (const f of old) await store().remove(f.full);
      counts.delete(line);
    }
    ctx.message(`DIR set to ${stored}`);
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
          h('div', { class: 'row' }, h('button', { onclick: go('open') }, 'Open'), h('button', { onclick: go('save') }, 'Download'), h('button', { onclick: go('delete') }, 'Delete')),
          h('div', { class: 'row' }, h('button', { onclick: go('copy') }, 'Copy to heading…'), h('button', { onclick: go('move') }, 'Move to heading…'), h('button', { onclick: () => close({ what: 'add' }) }, 'Attach…')));
      });
      if (!act) return;
      try {
        if (act.what === 'add') { await dispatch(line); return; }
        if (act.what === 'open') { for (const f of act.files) await open(f.full, f.name); return; }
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
    ['b', 'Attach a buffer', 'buffer'], ['o', 'Open', 'open'], ['O', 'Open in the app', 'app'], ['x', 'Download…', 'download'], ['f', 'Folder', 'folder'],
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
      case 'buffer': return attachBuffer(line);
      case 'app': { const f = await pickOne(line, 'Open which attachment?'); return f && inApp(f.full, f.name); }
      case 'open': { const f = await pickOne(line, 'Open which attachment?'); return f && open(f.full, f.name); }
      case 'download': { const f = await pickOne(line, 'Download which attachment?'); return f && download(f.full, f.name); }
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
      ctx.put(sheet, h('h2', {}, 'Select command'), h('p', { class: 'note' }, `[${KEYS.map((k) => k[0]).join('')}q]`), input, h('div', { class: 'row' }, h('button', { onclick: () => close(undefined) }, 'Cancel')));
      input.focus();
    });
  }

  /** C-c C-a: the dispatcher. A key picks a command, as in Emacs. */
  /** The header Emacs shows above the menu: where the folder is, and whether it exists yet. */
  async function folderHeader(line) {
    try {
      const p = attachProps(ctx.text(), line, { inherit: cfg().inherit });
      const folder = await folderOf(line);
      if (!folder) return "Can't find an existing attachment-folder\n(Not yet created)";
      const shown = p.dir ? p.dir.value : folder.replace(/^[a-z]+:/, '');
      return `Attachment folder:\n${shown}${(await listFolder(folder)).length ? '' : '\n(Not yet created)'}`;
    } catch { return ''; }
  }

  async function dispatch(line) {
    const header = cfg().expert ? '' : await folderHeader(line);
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
      ctx.put(sheet, h('h2', {}, 'Attachments'), header ? h('p', { class: 'note', style: 'white-space:pre-line' }, header) : null, h('div', { class: 'cols2' }, col(KEYS.slice(0, half)), col(KEYS.slice(half))));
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
    const there = (await listFolder(folder)).some((f) => f.name === inside);
    if (TEXT.test(inside) || !there && /\.[^./]+$/.test(inside) === false) { await ctx.visit(full, search); return; }
    if (!there) { ctx.message(`No such attachment: ${inside}`, true); return; }
    await view(full, inside);
  }

  /** The storage name of an attachment for the Document view's pictures, from what is known; null while the folder is being looked up. */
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
    if (how === 'query' && !(await ctx.confirm('Really remove all attachments of this entry? ') && await ctx.confirm('Recursive? '))) return;
    for (const f of list) await store().remove(f.full);
    counts.delete(line); // the archived copy keeps its ID and the tag, as in Emacs
  }

  const folderNameFor = (line) => {
    const p = attachProps(ctx.text(), line, { inherit: cfg().inherit });
    return p.dir ? folderName(p.dir.value, ctx.bufferName()) : (known.get(p.id?.value) ?? '');
  };

  /**
   * The folder an export looks in for the attachments of the entry at `line` (null: the text before the first heading): its DIR, or a folder of
   * its ID that has files; null when it has neither, and undefined when the storage cannot list folders and only an ID names one.
   */
  async function folderFor(text, line) {
    const c = cfg();
    const b = ctx.bufferName();
    const p = line === null ? { id: null, dir: null } : attachProps(text, line, { inherit: c.inherit });
    const top = fileProps(text, line === null ? null : c.inherit);
    const dir = p.dir?.value ?? (p.id ? undefined : top('DIR'));
    if (dir !== undefined) return dirProblem(dir) ? undefined : folderName(dir, b);
    const id = p.id?.value ?? top('ID');
    if (id === undefined) return null;
    if (!['github', 'webdav'].includes(parseName(b).provider)) return undefined;
    for (const o of idFolders(id, c.idDir, c.layouts)) { const name = folderName(o, b); if ((await listFolder(name)).length) return name; }
    return null;
  }

  /** The text with each [[attachment:NAME]] written as a [[file:…]] link to the file, relative to the buffer, for export. */
  async function expandLinks(text) {
    if (!text.includes('attachment:')) return text;
    const lines = text.split('\n');
    const heads = analyze(text).heads;
    const folders = new Map();
    let block = null;
    for (let i = 0; i < lines.length; i++) {
      const b = /^[ \t]*#\+(begin|end)_(\S+)/i.exec(lines[i]);
      if (b) { if (block === null && /^begin$/i.test(b[1]) && /^(?:src|example|export|comment)$/i.test(b[2])) block = b[2].toLowerCase(); else if (/^end$/i.test(b[1]) && b[2].toLowerCase() === block) block = null; continue; }
      if (block !== null || !lines[i].includes('attachment:')) continue;
      const line = heads.filter((x) => x.line <= i).pop()?.line ?? null;
      if (!folders.has(line)) folders.set(line, await folderFor(text, line));
      if (folders.get(line) === undefined) continue;
      const folder = folders.get(line);
      const objs = scanLine(lines[i]).filter((o) => o.type === 'attachment' && o.kind === 'bracket').reverse();
      for (const o of objs) {
        const { name, search } = linkName(o.path);
        if (!name || /[\u0000-\u001f\\]/.test(name) || /^[/~]/.test(name)) continue;
        const target = folder === null ? folderName(name, ctx.bufferName()) : folderName(`/${parseName(folder).path}/${name}`, folder); // without a folder the file is beside the document, as in Emacs
        const link = `[[file:${relName(target, ctx.bufferName())}${search ? `::${search}` : ''}]${o.desc === undefined ? '' : `[${o.desc}]`}]`;
        lines[i] = lines[i].slice(0, o.start) + link + lines[i].slice(o.end);
      }
    }
    return lines.join('\n');
  }

  const countOf = (line) => counts.get(line);
  return { expandLinks, beforeArchive, dispatch, folderView, setDir, unsetDir, run, followLink, nameFor, countOf, files, KEYS };
}
