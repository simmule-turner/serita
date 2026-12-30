// Inline images in the Document view, in headless Chrome: files come from the storage that holds the org file (a WebDAV server answered by the test).
import { start, showView } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}images: ${m}`); if (!c) failed++; };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const files = new Map([['pic.png', PNG]]);
const gets = [];
const context = await browser.newContext({ viewport: { width: 393, height: 800 } });
await context.route('https://dav.test/**', async (route) => {
  const req = route.request();
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'etag' };
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  const name = decodeURIComponent(new URL(req.url()).pathname.replace('/dav/', ''));
  if (req.method() === 'PUT') { files.set(name, Buffer.from(req.postData() ?? '')); return route.fulfill({ status: 201, headers: { ...cors, etag: '"e1"' } }); }
  if (req.method() === 'GET') {
    gets.push(name);
    const f = files.get(name);
    if (!f) return route.fulfill({ status: 404, headers: cors });
    return route.fulfill({ status: 200, headers: { ...cors, etag: '"e1"', 'content-type': name.endsWith('.png') ? 'image/png' : 'text/plain' }, body: f });
  }
  return route.fulfill({ status: 404, headers: cors });
});
await context.route('https://pics.test/**', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const b = (name) => sheet.getByRole('button', { name, exact: true });
const said = () => page.locator('#message').innerText();
const settings = async (s) => { await page.evaluate((v) => localStorage.setItem('serita.settings', JSON.stringify({ 'webdav.url': 'https://dav.test/dav/', 'webdav.username': 'me', ...v })), s); await page.reload(); await page.waitForSelector('.tab.current'); if (s['view.mode']) await showView(page, s['view.mode']); };

await page.evaluate(() => localStorage.setItem('serita.secrets', JSON.stringify({ 'webdav.password': 'pw' })));
await settings({});
await page.reload(); await page.waitForSelector('.tab.current');
const TEXT = '* Pics\n[[file:pic.png]]\n[[file:gone.png]]\n#+ATTR_ORG: :width 120\n[[./pic.png]]\n[[https://pics.test/r.png]]\n[[file:pic.png][named]]\n[[https://pics.test/page][file:pic.png]]\n* Head [[file:pic.png]]\n';
await page.fill('#editor', TEXT);
await page.click('#btn-files'); await b('Save as').click();
await sheet.getByRole('button', { name: /Storage/ }).click();
await sheet.getByRole('button', { name: /WebDAV/ }).click();
await sheet.getByLabel('File name').fill('q.org');
await b('Save').click();
await page.waitForFunction(() => document.getElementById('message').textContent.startsWith('Wrote webdav:q.org'));

await settings({ 'view.mode': 'outline' });
ok((await page.locator('#outline img').count()) === 0, 'images are off by default');

await settings({ 'view.mode': 'outline', 'org-startup-with-inline-images': 't' });
await page.waitForSelector('#outline img.ol-image');
ok((await page.locator('#outline img').count()) === 4, 'bracket links to pictures are drawn, in text and in a heading, and so is a link whose description is a picture; not the remote one, a plain-described one or the missing one');
ok(gets.includes('pic.png'), 'the picture came from the same storage as the file');
await page.waitForFunction(() => /Image not found: gone.png/.test(document.getElementById('message').innerText));
ok(await page.locator('.ol-line', { hasText: 'file:gone.png' }).count() === 1, 'a missing file leaves the link as text and the message says so');
const widths = await page.locator('#outline img').evaluateAll((l) => l.map((i) => i.style.width));
ok(widths.every((w) => w === ''), 'by default pictures keep their own width (the style caps them at the screen width)');
await settings({ 'view.mode': 'outline', 'org-startup-with-inline-images': 't', 'org-image-actual-width': 'nil' });
await page.waitForSelector('#outline img.ol-image');
const w1 = await page.locator('#outline img').evaluateAll((l) => l.map((i) => i.style.width));
ok(w1[0] === '' && w1[1] === '120px', 'with nil, #+ATTR_ORG: :width sets the width');

await settings({ 'view.mode': 'outline', 'org-startup-with-inline-images': 't', 'org-image-actual-width': '(80)' });
await page.waitForSelector('#outline img.ol-image');
const w2 = await page.locator('#outline img').evaluateAll((l) => l.map((i) => i.style.width));
ok(w2[0] === '80px' && w2[1] === '120px', 'the width in a list is the default, and the attribute wins');

await settings({ 'view.mode': 'outline', 'org-startup-with-inline-images': 't', 'org-display-remote-inline-images': 'download' });
await page.waitForSelector('#outline img.ol-image');
ok((await page.locator('#outline img').count()) === 5, 'remote images are drawn when that option is on');

await settings({ 'view.mode': 'text', 'org-startup-with-inline-images': 't' });
ok((await page.locator('#outline img:visible').count()) === 0 && (await page.inputValue('#editor')) === TEXT.replace(/\[\[(?:[^\]]*\]\[)?([^\]]*)\]\]/g, '$1'), 'the Emacs view shows the links and no pictures');

// the sheet stops above the message line
await settings({ 'view.mode': 'outline' });
await page.click('#btn-menu');
const gap = await page.evaluate(() => { const s = document.querySelector('#layer .sheet').getBoundingClientRect(); const m = document.getElementById('message').getBoundingClientRect(); return { sheetBottom: s.bottom, messageTop: m.top, messageHeight: m.height }; });
ok(gap.messageHeight > 0 && gap.sheetBottom <= gap.messageTop + 0.5, 'a bottom sheet ends where the message line starts');
await page.keyboard.press('Escape');
ok(errors.length === 0, `no page errors ${errors.join('; ')}`);
await close();
process.exit(failed ? 1 : 0);
