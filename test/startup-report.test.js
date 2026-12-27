// The text of Settings, Debug, Show Startup.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startupReport } from '../app/ui/startup-report.js';
import { shellSecrets } from '../app/ui/secret-store.js';
import { createMockShell } from './native-mock.js';

const base = {
  version: '1.2.3', shell: '1.2.3+shell.0.3.1', agent: 'UA', worker: null, started: new Date(2026, 11, 27, 1, 36, 2), readyMs: 812, theme: 'system', dark: true, view: 'outline', emacsKeys: false,
  capabilities: { notify: { available: false, reason: 'alarms are off' }, links: { available: true } }, changed: ['view.mode', 'fill-column'], init: { files: [{ name: 'local:init.el', hash: 'h1' }, { name: 'local:more.el', hash: 'h2' }], settings: 9, at: new Date(2026, 11, 26, 23, 5, 9).getTime() },
  storage: { files: 12, github: 'me/notes, main', webdav: null, unsent: 0, online: true }, tabs: { kept: 3, opened: 2, skipped: ['github:gone.org'] },
  secrets: { where: 'keystore', read: 'yes', moved: false, key: 'secure hardware', problem: null, saved: { 'GitHub token': true, 'WebDAV password': false } },
};

test('startup report: every part, in order', () => {
  assert.equal(startupReport(base).join('\n'), `App
  version: 1.2.3+shell.0.3.1
  runs in: the Android app
  browser: UA
  started: 2026-12-27 01:36:02
  ready after: 0.8 s
  theme: system (dark)

Available
  links: yes
  notify: no: alarms are off

Settings
  changed: 2 (fill-column, view.mode)
  Emacs keys: off
  files open in: outline
  init file: local:init.el, local:more.el: 9 settings, read 2026-12-26 23:05:09

Storage
  app storage: 12 files
  GitHub: me/notes, main
  WebDAV: not set up
  changes not sent: 0
  online: yes

Tabs
  reopened: 2 of 3
  not reopened: github:gone.org

Tokens and passwords
  kept in: keystore
  key held in: secure hardware
  read at startup: yes
  GitHub token: saved
  WebDAV password: none`);
});

test('startup report: what the shell store says of itself', async () => {
  const item = (v) => { let t = v; return { getItem: () => t, removeItem: () => { t = null; } }; };
  const shell = createMockShell(); await shell.connect();
  const first = await shellSecrets({ call: shell.bridge.call, store: item('{"github.token":"t"}') });
  assert.deepEqual([first.read, first.moved, first.where(), await first.key()], ['nothing was kept', true, 'keystore', 'secure hardware']);
  const next = await shellSecrets({ call: shell.bridge.call, store: item(null) });
  assert.deepEqual([next.read, next.moved], ['yes', false]);
  shell.state.vault.lost = true;
  assert.match((await shellSecrets({ call: shell.bridge.call, store: item(null) })).read, /^no: the key/);
});
