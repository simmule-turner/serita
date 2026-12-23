// The #+ settings of a file and of the #+SETUPFILE: files it names, against Emacs 30.1 / Org 9.7.11 (conformance 0.1.243, fixtures/setupfile-243.json).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyze, startupLog } from '../core/outline.js';
import { parseTagGroups } from '../core/taggroups.js';
import { startupAlign } from '../core/table.js';
import { currentFile, fileCategory, fileConstants, fileLinks, filePriorities, firstSetting, loadSetups, ownText, settingsText, withSetups } from '../core/setupfile.js';
import { createSession } from '../app/ui/session.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/setupfile-243.json', import.meta.url), 'utf8'));
let n = 0;
/** Puts the files in a folder of their own and reads the setup files of one; gives back its text. */
async function put(files, name) {
  const dir = `local:t${n++}/`;
  ownText(dir + name, files[name]);
  const got = await loadSetups(dir + name, files[name], async (f) => files[f.slice(dir.length)] ?? null);
  return { text: files[name], ...got };
}

test('the settings a setup file gives, those of the file itself, and which wins', async () => {
  for (const [name, files, want] of fx.keywords) {
    const { text } = await put(files, 'a.org');
    const { todo, heads } = analyze(text);
    assert.deepEqual(todo.sequences.flatMap((s) => [...s.open, ...s.done]), want.open_done[0], `${name}: keywords`);
    assert.deepEqual(todo.done, want.open_done[1], `${name}: done keywords`);
    assert.deepEqual(heads[0].fileTags ?? [], want.tags, `${name}: file tags`);
    assert.deepEqual(parseTagGroups(text), want.groups, `${name}: tag groups`);
    const p = filePriorities(text)?.map((x) => (/^\d+$/.test(x) ? Number(x) : x.charCodeAt(0))) ?? [65, 67, 66];
    assert.deepEqual(p, want.prio, `${name}: priorities`);
    assert.equal(firstSetting(text, 'ARCHIVE') ?? '%s_archive::', want.archive, `${name}: archive`);
    assert.equal(firstSetting(text, 'COLUMNS') ?? '%25ITEM %TODO %3PRIORITY %TAGS', want.columns, `${name}: columns`);
    assert.deepEqual(fileLinks(text), want.links, `${name}: links`);
    assert.deepEqual(Object.fromEntries(fileConstants(text)), want.constants, `${name}: constants`);
    assert.equal(fileCategory(text), want.category, `${name}: category`);
  }
});

test('how a setup file is named and found, and what is said when it is not', async () => {
  for (const [name, file, text, said, words, tags] of fx.names) {
    const got = await put({ ...fx.files, [file]: text }, file);
    const { todo, heads } = analyze(got.text);
    assert.deepEqual(todo.sequences.flatMap((s) => [...s.open, ...s.done]), words, name);
    assert.deepEqual(heads.find((h) => /one$/.test(h.title)).fileTags ?? [], tags, `${name}: tags`);
    assert.deepEqual([...new Set(got.missing)], said, `${name}: message`);
  }
});

test('the same text means something else once its setup file is read again', async () => {
  const text = '#+SETUPFILE: s.org\n* AA one\n';
  ownText('local:again/a.org', text);
  const read = (words) => loadSetups('local:again/a.org', text, async () => `#+TODO: ${words}\n#+STARTUP: align logdone\n`);
  assert.equal(analyze(text).heads[0].todo, null);
  assert.equal((await read('AA | BB')).changed, true);
  assert.equal(analyze(text).heads[0].todo, 'AA');
  assert.equal(startupAlign(text), true);
  assert.deepEqual(startupLog(text), { 'org-log-done': 'time' });
  assert.equal((await read('AA | BB')).changed, false);
  await read('CC | DD');
  assert.equal(analyze(text).heads[0].todo, null);
  await loadSetups('local:again/a.org', text, async () => { throw new Error('offline'); });
  assert.deepEqual(analyze(text).todo.open, ['CC']); // what was read before stays
});

test('a file opened through the storage has its setup files, also after an edit and in another folder', async () => {
  const files = { 'local:x/a.org': '#+SETUPFILE: s.org\n* AA one\n', 'local:x/s.org': '#+TODO: AA | BB\n#+STARTUP: overview\n', 'local:y/b.org': '#+SETUPFILE: s.org\n* AA one\n', 'local:y/s.org': '#+TODO: ZZ | YY\n' };
  const said = [];
  const storage = withSetups({ read: async (name) => (name in files ? { text: files[name], version: 'v1' } : null) }, { report: (m) => said.push(m) });
  const session = createSession({ app: { storage } });
  const a = (await session.openFile('local:x/a.org')).id;
  const textOf = (id) => session.state().buffers.find((x) => x.id === id).text;
  assert.equal(analyze(textOf(a)).heads[0].todo, 'AA');
  assert.deepEqual(session.state().buffers[0].folds, {});
  session.setText(a, '#+SETUPFILE: s.org\n* AA one more\n');
  assert.equal(analyze(textOf(a)).heads[0].todo, 'AA');
  assert.equal(analyze(`${textOf(a)}text\n`).heads[0].todo, 'AA'); // a step of an edit belongs to the current file
  const b = (await session.openFile('local:y/b.org')).id;
  assert.equal(analyze(textOf(b)).heads[0].todo, null);
  assert.deepEqual(analyze(textOf(b)).todo.open, ['ZZ']);
  assert.equal(analyze(textOf(a)).heads[0].todo, 'AA');
  assert.deepEqual(said, []);
  currentFile(null);
  assert.equal(settingsText('no settings\n'), '');
});
