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
ok((await sheet.locator('.item').allInnerTexts()).join('|') === 'Commands|Export|Import|Settings|Info', 'the menu lists Commands, Export, Import, Settings and Info in that order');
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

// Printing: the HTML page gets paged.js and the page style, LaTeX gets the print layout
await openExport();
await sheet.getByRole('button', { name: /Format/ }).click();
await b('HTML').click();
await sheet.locator('h2', { hasText: 'Export' }).waitFor();
await sheet.getByRole('button', { name: /Page numbers for printing/ }).click();
ok(/On/.test(await sheet.getByRole('button', { name: /Page numbers for printing/ }).innerText()), 'Page numbers for printing turns on');
if (!/Whole buffer/.test(await sheet.getByRole('button', { name: /Scope/ }).textContent())) await sheet.getByRole('button', { name: /Scope/ }).click();
if (/On/.test(await sheet.getByRole('button', { name: /Body only/ }).innerText())) await sheet.getByRole('button', { name: /Body only/ }).click();
await b('Export').click();
await page.locator('iframe.export-preview').waitFor();
const printed = await page.locator('iframe.export-preview').getAttribute('srcdoc');
ok(printed.includes('@page') && printed.includes('Paged'), 'the exported HTML carries the page style and paged.js');
await page.keyboard.press('Escape');
await openExport();
await sheet.getByRole('button', { name: /Format/ }).click();
await b('LaTeX').click();
await sheet.locator('h2', { hasText: 'Export' }).waitFor();
ok(/On/.test(await sheet.getByRole('button', { name: /Print layout/ }).innerText()), 'Print layout is on for LaTeX as well');
await sheet.getByRole('button', { name: /Print layout/ }).click();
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

// iCalendar and vCard: the formats come in the order Settings promises, with their own rows; an included file is read from the app's storage
files.set('inc.org', '* Meet\n<2026-12-01 Tue 10:00>\n');
await page.fill('#editor', '#+TITLE: Cal\n#+INCLUDE: "inc.org"\n');
await openExport();
await sheet.getByRole('button', { name: /Format/ }).click();
ok((await sheet.locator('.item').allInnerTexts()).join('|') === 'HTML|HTML slides|LaTeX|Plain text|iCalendar (.ics)|iCalendar, agenda files|vCard (.vcf)', 'the formats are listed HTML, HTML slides, LaTeX, Plain text, iCalendar, agenda files, vCard');
await b('iCalendar (.ics)').click();
await sheet.locator('h2', { hasText: 'Export' }).waitFor();
ok(await sheet.getByRole('button', { name: /Body only/ }).count() === 0 && await sheet.getByRole('button', { name: /Contact layout/ }).count() === 0, 'iCalendar shows neither body only nor the contact rows');
await b('Export').click();
await sheet.locator('pre.export-text').waitFor();
const ics = await sheet.locator('pre.export-text').innerText();
ok(/BEGIN:VCALENDAR/.test(ics) && /SUMMARY:Meet/.test(ics) && /\.ics$/.test(await sheet.locator('h2').innerText()), 'iCalendar shows the calendar; the included file is part of it');
await page.keyboard.press('Escape');
await page.fill('#editor', '* Ada Lovelace\n:PROPERTIES:\n:EMAIL: ada@example.com\n:END:\n');
await openExport();
await sheet.getByRole('button', { name: /Format/ }).click();
await b('vCard (.vcf)').click();
await sheet.locator('h2', { hasText: 'Export' }).waitFor();
await sheet.getByRole('button', { name: /vCard version/ }).click();
ok(/4\.0/.test(await sheet.getByRole('button', { name: /vCard version/ }).innerText()), 'tapping the vCard version steps from 3.0 to 4.0');
await sheet.getByRole('button', { name: /vCard version/ }).click();
await sheet.getByRole('button', { name: /vCard version/ }).click();
await sheet.getByRole('button', { name: /Contact layout/ }).click();
await b('Export').click();
await sheet.locator('pre.export-text').waitFor();
const vcf = await sheet.locator('pre.export-text').innerText();
ok(/BEGIN:VCARD/.test(vcf) && /VERSION:3\.0/.test(vcf) && /EMAIL.*ada@example\.com/.test(vcf), 'vCard shows the card in version 3.0');
await page.keyboard.press('Escape');

// Menu, Import
await page.click('#btn-menu');
await b('Import').click();
await sheet.getByRole('button', { name: 'vCard (.vcf)' }).click();
const chooser = page.waitForEvent('filechooser');
await sheet.getByRole('button', { name: 'Tree' }).click();
const chosen = await chooser;
await chosen.setFiles({ name: 'friends.vcf', mimeType: 'text/vcard', buffer: Buffer.from('BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Ada Lovelace\r\nN:Lovelace;Ada;;;\r\nEMAIL:ada@example.com\r\nEND:VCARD\r\n') });
await page.waitForFunction(() => /Ada Lovelace/.test(document.querySelector('#editor')?.value ?? ''));
ok(/^\* Ada Lovelace/m.test(await page.inputValue('#editor')), 'importing a .vcf opens a new buffer with the contact');

// The export log under Settings, Debugging: it records nothing until it is turned on
await page.click('#btn-menu'); await b('Settings').click(); await sheet.getByRole('button', { name: /^Debugging/ }).click();
ok((await sheet.getByRole('button', { name: /Record export log/ }).innerText()).includes('Off'), 'the export log is off at first');
await sheet.getByRole('button', { name: /Record export log/ }).click();
ok((await sheet.getByRole('button', { name: /Record export log/ }).innerText()).includes('On'), 'Record export log turns it on');
await page.keyboard.press('Escape');
await page.keyboard.press('Escape');
await sheet.waitFor({ state: 'detached' }).catch(() => {});
await page.fill('#editor', '* One\nSee [[*Nowhere]] here.\n');
await openExport();
await sheet.getByRole('button', { name: /Format/ }).click();
await b('HTML').click();
await sheet.locator('h2', { hasText: 'Export' }).waitFor();
await b('Export').click();
await page.waitForFunction(() => /Unable to resolve link/.test(document.querySelector('#message')?.textContent ?? ''));
await page.keyboard.press('Escape');
await sheet.waitFor({ state: 'detached' });
await page.click('#btn-menu');
await b('Settings').click();
await sheet.getByRole('button', { name: /^Debugging/ }).click();
const elogText = await sheet.locator('pre[aria-label="Export log"]').innerText();
ok(/failed after .*Nowhere.*line 2/.test(elogText), 'the export log names the link that stopped the export and its line');
await page.keyboard.press('Escape');

ok(errors.length === 0, `no page errors ${errors.join(';')}`);
await close();
process.exit(failed ? 1 : 0);
