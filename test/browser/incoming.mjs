// Inside a native shell: a file another app opens with Serita becomes a tab, text shared to Serita starts a capture with it as %i,
// links go through the shell, and a file picked from the device asks once for a folder to tangle into.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}incoming: ${m}`); if (!c) failed++; };
const errors = [];

const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  localStorage.setItem('serita.settings', JSON.stringify({ 'org-capture-templates': '(setq org-capture-templates \'(("s" "Shared" entry (file "inbox.org") "* %i%?")))' }));
  const caps = { notify: { available: true }, links: { available: true }, clipboard: { available: true }, files: { available: true } };
  const files = new Map([['plan.org', '#+PROPERTY: header-args :tangle yes\n* Plan\n#+begin_src js\nconsole.log(1)\n#+end_src\n']]);
  const folders = new Map();
  const versions = new Map();
  const queue = [{ kind: 'open', path: 'plan.org' }];
  window.__sent = { links: [], writes: [], folderPicks: 0 };
  window.__send = (item) => { queue.push(item); window.__seritaBridge.event('intent'); };
  const methods = {
    'secrets.read': () => ({ text: null, lost: false }),
    hello: () => ({ platform: 'android', version: 'test', capabilities: caps }),
    'intents.take': () => queue.splice(0),
    'links.open': ({ url }) => { window.__sent.links.push(url); return null; },
    'fs.read': ({ path }) => (files.has(path) ? { text: files.get(path), version: versions.get(path) ?? '1:1' } : null),
    'fs.pickFolder': () => { window.__sent.folderPicks++; folders.set('Code', new Map()); return { path: 'Code' }; },
    'fs.write': ({ path, text, baseVersion }) => {
      if (!path.startsWith('Code/')) throw Object.assign(new Error('not granted'), { code: 'unavailable', capability: 'storage' });
      // a file that exists is written only with its current version, as the shell does
      if (files.has(path) && (baseVersion ?? null) !== versions.get(path)) return { ok: false, conflict: { theirs: files.get(path), theirsVersion: versions.get(path) } };
      files.set(path, text); versions.set(path, `v${(window.__sent.writes.length + 2)}`);
      window.__sent.writes.push([path, text]);
      return { ok: true, version: versions.get(path) };
    },
    'fs.entries': () => [],
  };
  window.SeritaAndroid = {
    post(json) {
      const { id, method, args } = JSON.parse(json);
      setTimeout(() => {
        try { window.__seritaBridge.reply(id, true, methods[method](args ?? {})); }
        catch (e) { window.__seritaBridge.reply(id, false, { code: e.code ?? 'error', message: e.message, capability: e.capability }); }
      }, 0);
    },
  };
});
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');

await page.waitForFunction(() => /plan\.org/.test(document.querySelector('.tab.current')?.textContent ?? ''));
ok(true, 'a file opened from another app is the current tab');

await page.evaluate(() => window.__send({ kind: 'share', text: 'buy milk' }));
await page.getByRole('button', { name: /Shared/ }).click();
await page.locator('.sheet textarea').waitFor();
ok((await page.locator('.sheet textarea').inputValue()).startsWith('* buy milk'), 'shared text is %i in the capture');
await page.locator('.sheet').last().locator('button.dismiss').click();

// tangle: the file has no folder beside it, so the shell is asked for one, once
await page.click('#btn-menu');
await page.locator('#layer').getByRole('button', { name: /Commands/ }).click();
await page.keyboard.type('org-babel-tangle');
await page.keyboard.press('Enter');
await page.waitForFunction(() => /^Tangled/.test(document.getElementById('message').textContent));
const sent = await page.evaluate(() => window.__sent);
ok(sent.folderPicks === 1 && sent.writes.length === 1 && sent.writes[0][0] === 'Code/plan.js' && sent.writes[0][1] === 'console.log(1)\n', `tangled into the chosen folder: ${JSON.stringify(sent.writes)}`);
await page.click('#btn-menu');
await page.locator('#layer').getByRole('button', { name: /Commands/ }).click();
await page.keyboard.type('org-babel-tangle');
await page.keyboard.press('Enter');
await page.waitForFunction(() => window.__sent.writes.length === 2);
ok((await page.evaluate(() => window.__sent.folderPicks)) === 1, 'the folder is remembered for that file');

ok(errors.length === 0, `no page errors ${errors.join(' | ')}`);
await close();
process.exit(failed ? 1 : 0);
