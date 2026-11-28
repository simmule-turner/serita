// Export dispatcher (C-c C-e): the sheet, the options, the preview, Download and Copy, and saving beside the file on WebDAV.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}export: ${m}`); if (!c) failed++; };
const files = new Map();
const context = await browser.newContext({ viewport: { width: 393, height: 800 }, acceptDownloads: true });
await context.grantPermissions(['clipboard-read', 'clipboard-write']);
await context.route('https://dav.test/**', async (route) => {
  const req = route.request();
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'etag' };
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  const name = decodeURIComponent(new URL(req.url()).pathname.replace('/dav/', ''));
  if (req.method() === 'PUT') { files.set(name, req.postData() ?? ''); return route.fulfill({ status: 201, headers: { ...cors, etag: '"e1"' } }); }
  if (req.method() === 'GET') { const f = files.get(name); return f === undefined ? route.fulfill({ status: 404, headers: cors }) : route.fulfill({ status: 200, headers: { ...cors, etag: '"e1"' }, body: f }); }
  return route.fulfill({ status: 404, headers: cors });
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const b = (name) => sheet.getByRole('button', { name, exact: true });
await page.evaluate(() => { localStorage.setItem('serita.settings', JSON.stringify({ 'webdav.url': 'https://dav.test/dav/', 'webdav.username': 'me' })); localStorage.setItem('serita.secrets', JSON.stringify({ 'webdav.password': 'pw' })); });
await page.reload(); await page.waitForSelector('.tab.current');

const openExport = async () => { await page.click('#btn-menu'); await b('Commands').click(); await page.keyboard.type('org-export-dispatch'); await page.keyboard.press('Enter'); await sheet.locator('h2', { hasText: 'Export' }).waitFor(); };
await page.fill('#editor', '#+TITLE: Notes\n* One\ntext one\n* Two\ntext two\n');
await openExport();
ok(await sheet.locator('h2').innerText() === 'Export', 'the Commands palette opens the dispatcher');
await page.keyboard.press('Escape');
await page.click('#btn-menu');
ok((await sheet.locator('.item').allInnerTexts()).join('|') === 'Commands|Export|Settings|Info', 'the menu lists Commands, Export, Settings and Info in that order');
await b('Export').click();
await sheet.locator('h2', { hasText: 'Export' }).waitFor();
ok(true, 'Menu, Export opens the dispatcher');
await page.keyboard.press('Escape');
await openExport();
ok(await b('Whole buffer').count() === 0 && await sheet.getByText('Whole buffer').count() === 1, 'it shows the scope');
ok(await sheet.getByText('Save beside the file').count() === 0, 'a scratch buffer has no save-beside row');
await sheet.getByRole('button', { name: /Body only/ }).click();
ok(await sheet.getByRole('button', { name: /Body only/ }).innerText().then((t) => /On/.test(t)), 'Body only turns on and the sheet stays open');
await b('Export').click();
const frame = page.locator('iframe.export-preview');
await frame.waitFor();
const srcdoc = await frame.getAttribute('srcdoc');
ok(!/<html/.test(srcdoc) && /<h2 id="org[0-9a-f]{7}"><span class="section-number-2">1\.<\/span> One<\/h2>/.test(srcdoc), 'body only gives the content without the page');
ok(/^HTML · Untitled|^HTML · .*\.html$/.test(await sheet.locator('h2').innerText()), 'the preview names the file');
await b('Copy').click();
await page.waitForFunction(() => /Copied/.test(document.getElementById('message').textContent));
ok(/Copied/.test(await page.locator('#message').innerText()) && (await page.evaluate(() => navigator.clipboard.readText())) === srcdoc, 'Copy puts the HTML on the clipboard');
const [dl] = await Promise.all([page.waitForEvent('download'), b('Download').click()]);
ok(/\.html$/.test(dl.suggestedFilename()), 'Download gives an .html file');
await page.keyboard.press('Escape');
await sheet.waitFor({ state: 'detached' });

// subtree scope with a saved WebDAV file, and save beside
await page.click('#btn-files'); await b('Save as').click();
await sheet.getByRole('button', { name: /Storage/ }).click();
await sheet.getByRole('button', { name: /WebDAV/ }).click();
await sheet.getByLabel('File name').fill('n.org');
await b('Save').click();
await page.waitForFunction(() => document.getElementById('message').textContent.startsWith('Wrote webdav:n.org'));
await openExport();
await sheet.getByRole('button', { name: /Body only/ }).click();
await sheet.getByRole('button', { name: /Scope/ }).click();
await sheet.getByRole('button', { name: /Save beside the file/ }).click();
ok(await sheet.getByRole('button', { name: /Save beside the file/ }).innerText().then((t) => /On/.test(t)), 'WebDAV buffers offer Save beside the file');
await b('Export').click();
await page.locator('iframe.export-preview').waitFor();
const page1 = await page.locator('iframe.export-preview').getAttribute('srcdoc');
ok(/<html/.test(page1) && /<title>Notes<\/title>/.test(page1), 'with body only off the preview is the whole page');
await b('Download').click();
await page.waitForFunction(() => /Saved/.test(document.getElementById('message').textContent) || /Downloaded/.test(document.getElementById('message').textContent));
await page.waitForTimeout(500);
ok(files.has('n.html') && /<title>Notes<\/title>/.test(files.get('n.html')), 'the page was written beside the Org file');

// LaTeX
await page.keyboard.press('Escape');
await sheet.waitFor({ state: 'detached' });
await openExport();
await sheet.getByRole('button', { name: /Format/ }).click();
await b('LaTeX').click();
await sheet.locator('h2', { hasText: 'Export' }).waitFor();
await sheet.getByRole('button', { name: /Body only/ }).click();
await b('Export').click();
await sheet.locator('pre.export-text').waitFor();
ok(/^\\section\{Two\}\n\\label\{sec:org[0-9a-f]{7}\}/.test(await sheet.locator('pre.export-text').innerText()), 'LaTeX shows as text, with the section command for the subtree chosen before');
ok(/^LaTeX · .*\.tex$/.test(await sheet.locator('h2').innerText()), 'the file is named .tex');
await page.keyboard.press('Escape');

// HTML slides
await openExport();
await sheet.getByRole('button', { name: /Format/ }).click();
await b('HTML slides').click();
await sheet.locator('h2', { hasText: 'Export' }).waitFor();
ok(await sheet.getByRole('button', { name: /Body only/ }).count() === 0, 'body only is not offered for slides');
await sheet.getByRole('button', { name: /Scope/ }).click();
await b('Export').click();
const deck = page.frameLocator('iframe.export-preview');
await deck.locator('.slide.current').waitFor();
ok(/^HTML slides · .*-slides\.html$/.test(await sheet.locator('h2').innerText()), 'the slides file is named -slides.html');
const first = await deck.locator('.slide.current').innerText();
await deck.locator('html').evaluate((w) => w.ownerDocument.defaultView.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })));
ok((await deck.locator('#count').innerText()).startsWith('2 /') && first !== await deck.locator('.slide.current').innerText(), 'the arrow key moves to the next slide inside the preview');
await page.keyboard.press('Escape');

// Plain text
await openExport();
await sheet.getByRole('button', { name: /Format/ }).click();
await b('Plain text').click();
await sheet.locator('h2', { hasText: 'Export' }).waitFor();
const cset = sheet.getByRole('button', { name: /Character set/ });
ok(/ASCII/.test(await cset.innerText()), 'the character set starts as ASCII');
await cset.click();
await cset.click();
ok(/UTF-8/.test(await sheet.getByRole('button', { name: /Character set/ }).innerText()), 'tapping the character set steps through Latin-1 to UTF-8');
if (!/Whole buffer/.test(await sheet.getByRole('button', { name: /Scope/ }).textContent())) await sheet.getByRole('button', { name: /Scope/ }).click();
await b('Export').click();
await sheet.locator('pre.export-text').waitFor();
const txt = await sheet.locator('pre.export-text').innerText();
ok(/[═─]{3}/.test(txt), 'plain text shows as text with the UTF-8 rules under its headlines');
ok(/^Plain text · .*\.txt$/.test(await sheet.locator('h2').innerText()), 'the file is named .txt');
await page.keyboard.press('Escape');

ok(errors.length === 0, `no page errors ${errors.join(';')}`);
await close();
process.exit(failed ? 1 : 0);
