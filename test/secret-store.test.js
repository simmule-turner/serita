// Tokens and passwords inside a native shell: kept by the shell, moved there once from the page's storage, and never lost or half replaced.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createConfig } from '../app/ui/config.js';
import { shellSecrets } from '../app/ui/secret-store.js';
import { createMockShell } from './native-mock.js';

const store = (init = {}) => { const m = new Map(Object.entries(init)); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
async function open(shell, st) { await shell.connect(); const vault = await shellSecrets({ call: shell.bridge.call, store: st }); return { vault, config: createConfig(st, vault) }; }

test('secrets: what is typed goes to the shell, not to the page storage, and is there after a restart', async () => {
  const shell = createMockShell(); const st = store();
  const { config } = await open(shell, st);
  config.update({ settings: { 'github.owner': 'me', 'github.repo': 'r' }, secrets: { 'github.token': 't' } });
  await config.stored();
  assert.equal(config.githubReady(), true);
  assert.equal(st.m.has('serita.secrets'), false);
  assert.ok(![...st.m.values()].some((v) => v.includes('github.token')));
  const again = await open(shell, st);
  assert.deepEqual(again.config.secrets(), { 'github.token': 't' });
  again.config.update({ secrets: { 'github.token': '' } });
  await again.config.stored();
  assert.equal(shell.state.vault.text, '{}');
});

test('secrets: an earlier version\'s copy moves once and is then removed', async () => {
  const shell = createMockShell(); const st = store({ 'serita.secrets': '{"github.token":"t","sync.password":"p"}' });
  const { vault, config } = await open(shell, st);
  assert.equal(vault.problem, null);
  assert.equal(vault.where(), 'keystore');
  assert.deepEqual(config.secrets(), { 'github.token': 't', 'sync.password': 'p' });
  assert.equal(st.m.has('serita.secrets'), false);
});

test('secrets: when the move fails the old copy stays, still works, and the next start moves it', async () => {
  const shell = createMockShell(); const st = store({ 'serita.secrets': '{"github.token":"t"}' });
  shell.state.vault.fails = true;
  const { vault, config } = await open(shell, st);
  assert.match(vault.problem, /could not be moved/);
  assert.equal(config.secrets()['github.token'], 't');
  assert.ok(st.m.has('serita.secrets'));
  assert.equal(vault.where(), 'private storage');
  shell.state.vault.fails = false;
  assert.equal((await open(shell, st)).vault.problem, null);
  assert.equal(st.m.has('serita.secrets'), false);
});

test('secrets: a key the phone lost is reported, and entering them again works', async () => {
  const shell = createMockShell(); const st = store(); shell.state.vault.lost = true;
  const { vault, config } = await open(shell, st);
  assert.match(vault.problem, /Enter them again/);
  config.update({ secrets: { 'github.token': 'new' } });
  await config.stored();
  assert.equal((await open(shell, st)).config.secrets()['github.token'], 'new');
});

test('secrets: a failed save is reported; storage that cannot be read is never written over', async () => {
  const shell = createMockShell(); const st = store();
  const { config } = await open(shell, st);
  shell.state.vault.fails = true;
  config.update({ secrets: { 'github.token': 't' } });
  await assert.rejects(config.stored(), /Not saved in the phone's secure storage: no room/);
  const calls = [];
  const vault = await shellSecrets({ store: store({ 'serita.secrets': '{"github.token":"old"}' }), call: async (m) => { calls.push(m); throw new Error('busy'); } });
  assert.match(vault.problem, /could not be read: busy/);
  vault.set({ 'github.token': 't' });
  await assert.rejects(vault.stored(), /could not be read/);
  assert.deepEqual(calls, ['secrets.read']);
});

test('secrets: a frame without the key cannot read them', async () => {
  const shell = createMockShell(); await shell.connect(); shell.state.vault.text = '{"github.token":"t"}';
  const r = await shell.postWithoutKey('secrets.read');
  assert.equal(r.ok, false); assert.equal(r.payload.code, 'denied');
});
