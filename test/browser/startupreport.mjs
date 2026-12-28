// Menu, Debug, Immediate, Startup: plain text about this start, with recording off, and never a token or password in it.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}startupreport: ${m}`); if (!c) failed++; };
const errors = [];
const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'] });
const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.message));
await page.route('https://dav.test/**', (r) => r.abort());
await page.addInitScript(() => { localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'webdav.url': 'https://dav.test/n/', 'webdav.username': 'me', 'serita-init-file': 'local:init.el' })); localStorage.setItem('serita.secrets', '{"webdav.password":"hunter2"}'); });
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
// an init file, read as the app reads it
await page.evaluate(() => new Promise((ok) => { const q = indexedDB.open('serita-local', 1); q.onsuccess = () => { const t = q.result.transaction('files', 'readwrite'); t.objectStore('files').put({ text: '(setq fill-column 61)\n', version: 'v1' }, 'init.el'); t.oncomplete = () => { q.result.close(); ok(); }; }; }));
await page.reload(); await page.waitForSelector('.tab.current');
await page.locator('.sheet').last().getByRole('button', { name: /^(Run|Yes|Trust|Allow)/ }).first().click({ timeout: 8000 });
await page.waitForFunction(() => !document.querySelector('.sheet') && localStorage.getItem('serita.init'));
const sheet = page.locator('.sheet').last();
await page.click('#btn-menu'); await sheet.getByRole('button', { name: 'Debug', exact: true }).click();
ok(!/kept in:/.test(await page.locator('.debuglogtext').textContent()), 'Logging holds only what was recorded');
await sheet.getByRole('tab', { name: 'Immediate' }).click(); await sheet.getByRole('button', { name: 'Startup', exact: true }).click();
await page.waitForFunction(() => /kept in:/.test(document.querySelector('.debuglogtext')?.textContent ?? ''));
const text = await page.locator('.debuglogtext').textContent();
ok(/^App\n {2}version: \d/.test(text) && /WebDAV: https:\/\/dav\.test\/n\//.test(text) && /kept in: browser storage/.test(text) && /WebDAV password: saved/.test(text) && /GitHub token: none/.test(text) && /ready after: [\d.]+ s/.test(text), 'the text says how the app started');
ok(/init file: local:init\.el: 1 setting, read \d{4}-\d\d-\d\d \d\d:\d\d:\d\d\n/.test(text) && !/object Object|undefined|null|NaN/.test(text), `the init file by name, with the time it was read (${/init file.*/.exec(text)?.[0]})`);
ok(!text.includes('hunter2'), 'the password is not in it');
ok(await sheet.getByRole('button', { name: 'Clear', exact: true }).count() === 0, 'there is nothing to clear');
ok((await page.locator('.debuglogtext').evaluate((e) => e.scrollTop)) === 0, 'it opens at its top');
await sheet.getByRole('button', { name: 'Copy', exact: true }).click(); await page.waitForTimeout(200);
ok((await page.evaluate(() => navigator.clipboard.readText())) === text, 'Copy copies it, without the breaks of Wrap lines');
ok((await page.evaluate(() => localStorage.getItem('serita.debugLog'))) === null, 'nothing was recorded');
// no frame without a sheet while going from one to the other: that is a flash
await page.evaluate(() => { window.bare = 0; const look = () => { if (!document.querySelector('.sheet')) window.bare++; requestAnimationFrame(look); }; look(); });
for (const [role, name] of [['button', 'Layers'], ['button', 'Startup'], ['tab', 'Logging'], ['tab', 'Immediate']]) { await sheet.getByRole(role, { name, exact: true }).click(); await page.waitForTimeout(200); }
ok(await page.evaluate(() => window.bare) === 0, `the sheet never leaves the screen (${await page.evaluate(() => window.bare)} frames)`);
// a log that was on before the boxes: all four are ticked
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('serita.settings')); s['view.debugLog'] = 'true'; localStorage.setItem('was', JSON.stringify(s)); });
await page.addInitScript(() => { if (localStorage.getItem('was')) localStorage.setItem('serita.settings', localStorage.getItem('was')); });
await page.reload(); await page.waitForSelector('.tab.current'); await page.click('#btn-menu'); await sheet.getByRole('button', { name: 'Debug', exact: true }).click();
ok(await sheet.locator('.tick input:checked').count() === 4, 'a debug log that was on has every box ticked');
await sheet.getByLabel('Sync').uncheck(); ok(await sheet.locator('.tick input:checked').count() === 3, 'and one can be taken away');
ok(errors.length === 0, `no page errors ${errors.join(' | ')}`);
await close();
process.exit(failed ? 1 : 0);
