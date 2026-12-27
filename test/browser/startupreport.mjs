// Menu, Debug, Show Startup: plain text about this start, with recording off, and never a token or password in it.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}startupreport: ${m}`); if (!c) failed++; };
const errors = [];
const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'] });
const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.message));
await page.route('https://dav.test/**', (r) => r.abort());
await page.addInitScript(() => { localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'webdav.url': 'https://dav.test/n/', 'webdav.username': 'me' })); localStorage.setItem('serita.secrets', '{"webdav.password":"hunter2"}'); });
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet').last();
await page.click('#btn-menu'); await sheet.getByRole('button', { name: 'Debug', exact: true }).click();
ok(!/kept in:/.test(await page.locator('.debuglogtext').textContent()), 'All holds only what was recorded');
await sheet.getByLabel('Show').selectOption('startup');
await page.waitForFunction(() => /kept in:/.test(document.querySelector('.debuglogtext')?.textContent ?? ''));
const text = await page.locator('.debuglogtext').textContent();
ok(/^App\n {2}version: \d/.test(text) && /WebDAV: https:\/\/dav\.test\/n\//.test(text) && /kept in: browser storage/.test(text) && /WebDAV password: saved/.test(text) && /GitHub token: none/.test(text) && /ready after: [\d.]+ s/.test(text), 'the text says how the app started');
ok(!text.includes('hunter2'), 'the password is not in it');
ok(await sheet.getByRole('button', { name: 'Clear', exact: true }).isDisabled(), 'there is nothing to clear');
ok((await page.locator('.debuglogtext').evaluate((e) => e.scrollTop)) === 0, 'it opens at its top');
await sheet.getByRole('button', { name: 'Copy', exact: true }).click(); await page.waitForTimeout(200);
ok((await page.evaluate(() => navigator.clipboard.readText())) === text, 'Copy copies it');
ok((await page.evaluate(() => localStorage.getItem('serita.debugLog'))) === null, 'nothing was recorded');
ok(errors.length === 0, `no page errors ${errors.join(' | ')}`);
await close();
process.exit(failed ? 1 : 0);
