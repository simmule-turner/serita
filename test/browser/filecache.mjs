// Files sheet: Recents and Cache sit in one row with Cancel. Recents picks names to take off the list and returns to File; Cache without a server says so.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}filecache: ${m}`); if (!c) failed++; };
const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
await page.evaluate(() => localStorage.setItem('serita.recent', JSON.stringify(['local:a.org', 'local:b.org', 'local:c.org'])));
const sheet = page.locator('.sheet');
const btn = (n) => sheet.last().getByRole('button', { name: n, exact: true });
const row = (t) => sheet.last().locator('.item', { hasText: t });

await page.click('#btn-files');
const r = await btn('Recents').boundingBox(); const c = await btn('Cache').boundingBox();
ok(Math.abs(r.y - c.y) < 2 && Math.abs(r.width - c.width) < 2 && await btn('Cancel').count() === 0, 'Recents and Cache are one row of equal buttons, with no Cancel beside the x');
ok(await btn('Clear recents').count() === 0, 'the old Clear recents button is gone');

await btn('Recents').click();
ok(await sheet.last().locator('h2', { hasText: 'Recents' }).count() === 1, 'Recents opens');
ok(await sheet.last().locator('.item', { has: page.locator('.cb:not(.on)') }).count() === 3, 'three names, none selected');
await row('a.org').click(); await row('c.org').click();
ok(await sheet.last().locator('.item', { has: page.locator('.cb.on') }).count() === 2, 'two selected');
await btn('Select all').click();
ok(await sheet.last().locator('.item', { has: page.locator('.cb.on') }).count() === 3, 'Select all selects every name');
await btn('Select all').click();
ok(await sheet.last().locator('.item', { has: page.locator('.cb.on') }).count() === 0, 'Select all again clears the selection');
await row('a.org').click(); await row('c.org').click();
await btn('Remove').click();
ok(await sheet.last().locator('h2', { hasText: 'Files' }).count() === 1, 'Remove returns to the Files sheet');
ok((await page.evaluate(() => localStorage.getItem('serita.recent'))) === JSON.stringify(['local:b.org']), 'only the picked names left the list');

await btn('Recents').click(); await btn('‹ Files').click();
ok(await sheet.last().locator('h2', { hasText: 'Files' }).count() === 1, '‹ Files goes back without changing anything');
ok(await btn('Cache').isDisabled(), 'Cache is dimmed when no copies are saved');
await sheet.last().locator('.dismiss').click();
ok(await sheet.count() === 0, 'the x closes the whole chain');

// Saved copies: a fake WebDAV server answers for dav.test.
const { createFakeWebdav } = await import('../fake-webdav.js');
const dav = createFakeWebdav();
let slow = 0; // ms each answer waits
const ctx2 = await browser.newContext({ viewport: { width: 390, height: 800 } });
await ctx2.route('https://dav.test/**', async (route) => {
  const req = route.request();
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'etag' };
  if (req.method() === 'OPTIONS') { await route.fulfill({ status: 204, headers: cors }); return; }
  if (slow) await new Promise((r) => setTimeout(r, slow));
  const r = await dav.fetch(req.url(), { method: req.method(), headers: await req.allHeaders(), body: req.postData() ?? undefined });
  const etag = r.headers.get('etag');
  await route.fulfill({ status: r.status, headers: { ...cors, ...(etag ? { etag } : {}), 'content-type': 'application/xml' }, body: await r.text() });
});
const p2 = await ctx2.newPage();
p2.on('pageerror', (e) => errors.push(e.message));
await p2.goto(`${base}/`);
await p2.waitForSelector('.tab.current');
const s2 = p2.locator('.sheet');
const b2 = (name) => s2.last().getByRole('button', { name, exact: true });
await p2.click('#btn-menu'); await b2('Settings').click(); await s2.last().getByRole('button', { name: 'WebDAV' }).click();
await s2.last().getByLabel('Server address').fill('https://dav.test/dav/'); await s2.last().getByLabel('User name').fill('me'); await s2.last().getByLabel('Password').fill('pw');
await b2('Save').click(); await b2('Dismiss').click();
for (const [name, text] of [['q.org', 'base\n'], ['r.org', 'second\n']]) {
  await p2.fill('#editor', text);
  await p2.click('#btn-files'); await b2('Save as').click();
  await s2.last().getByRole('button', { name: /Storage/ }).click(); slow = 700; await s2.last().getByRole('button', { name: /WebDAV/ }).click();
  // the name is typed while the listing is still on its way: the field keeps the keyboard and the text when it arrives
  await s2.last().getByLabel('File name').fill(''); await s2.last().getByLabel('File name').focus(); await p2.keyboard.type(name.slice(0, 2));
  const early = await s2.last().locator('.path', { hasText: 'webdav:' }).count() === 0;
  await s2.last().locator('.path', { hasText: 'webdav:' }).waitFor(); await p2.keyboard.type(name.slice(2)); slow = 0;
  if (name === 'q.org') ok(early && await s2.last().getByLabel('File name').inputValue() === name && await s2.last().getByLabel('File name').evaluate((e) => e === document.activeElement), `a listing that arrives while the name is typed leaves the field alone`);
  await b2('Save').click();
  await p2.waitForFunction((n) => document.getElementById('message').textContent.startsWith(`Wrote webdav:${n}`), name);
}
await p2.click('#btn-files'); await b2('Cache').click();
await s2.last().locator('h2', { hasText: 'Cache' }).waitFor();
ok(await s2.last().locator('.item', { hasText: 'q.org' }).count() === 1 && await s2.last().locator('.item', { hasText: 'r.org' }).count() === 1, 'Cache lists the saved copies');
ok(/WebDAV, \d+ B/.test(await s2.last().locator('.item', { hasText: 'q.org' }).textContent()), 'a row says where the copy is from and its size');
await s2.last().locator('.item', { hasText: 'q.org' }).click();
await b2('Clear').click();
ok(await s2.last().locator('h2', { hasText: 'Clear saved copies' }).count() === 1 && /Remove 1 saved copy/.test(await s2.last().textContent()), 'Clear asks for confirmation');
await b2('‹ Cache').click();
await s2.last().locator('h2', { hasText: 'Cache' }).waitFor();
ok(await s2.last().locator('h2', { hasText: 'Cache' }).count() === 1, '‹ Cache goes back to the list');
await s2.last().locator('.item', { hasText: 'q.org' }).click();
await b2('Clear').click(); await b2('Clear').click();
await s2.last().locator('h2', { hasText: 'Files' }).waitFor();
ok((await p2.locator('#message').textContent()).startsWith('Cleared 1 saved copy'), 'confirming clears it');
ok(await s2.last().locator('h2', { hasText: 'Files' }).count() === 1, 'and returns to the Files sheet');
ok(dav.files.get('q.org')?.text === 'base\n', 'the server file is untouched');
await b2('Cache').click();
await s2.last().locator('h2', { hasText: 'Cache' }).waitFor();
ok(await s2.last().locator('.item', { hasText: 'q.org' }).count() === 0 && await s2.last().locator('.item', { hasText: 'r.org' }).count() === 1, 'only the other copy is left');
await b2('Select all').click();
ok(await s2.last().locator('.item', { has: p2.locator('.cb.on') }).count() === 1, 'Select all picks the copies without unsent changes');
await b2('Select all').click();
await b2('‹ Files').click(); await s2.last().locator('button.dismiss').click();
await ctx2.setOffline(true);
await p2.fill('#editor', 'changed offline\n');
await p2.click('#btn-save');
await p2.waitForFunction(() => document.getElementById('message').textContent.includes('offline'));
await p2.click('#btn-files'); await b2('Cache').click();
await s2.last().locator('h2', { hasText: 'Cache' }).waitFor();
ok(/unsent changes/.test(await s2.last().textContent()), 'a copy with changes waiting to be sent says so');
ok(await b2('Select all').isDisabled(), 'Select all is dimmed when every copy has unsent changes');
await s2.last().locator('.item', { hasText: 'unsent changes' }).click();
await b2('Clear').click();
ok(/not sent to the server; they are lost/.test(await s2.last().textContent()), 'the confirmation names the unsent changes');
ok(errors.length === 0, `no page errors ${errors.join('; ')}`);
await close();
process.exit(failed ? 1 : 0);
