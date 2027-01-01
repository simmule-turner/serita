// Attachments in headless Chrome: a WebDAV server answered by the test holds the org file and the attachments.
import { start, showView } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}attach: ${m}`); if (!c) failed++; };
const files = new Map();
const puts = [];
const gets = [];
const dels = [];
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'etag' };
const context = await browser.newContext({ viewport: { width: 393, height: 800 } });
await context.addInitScript(() => { });
const entry = (path, dir, size) => `<d:response><d:href>/dav/${encodeURI(path)}${dir ? '/' : ''}</d:href><d:propstat><d:prop>${dir ? '<d:resourcetype><d:collection/></d:resourcetype>' : `<d:resourcetype/><d:getcontentlength>${size}</d:getcontentlength>`}</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
await context.route('https://dav.test/**', async (route) => {
  const req = route.request();
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  const name = decodeURIComponent(new URL(req.url()).pathname.replace('/dav/', '')).replace(/\/$/, '');
  const h = req.headers();
  if (req.method() === 'PUT') {
    if (h['if-none-match'] === '*' && files.has(name)) return route.fulfill({ status: 412, headers: cors });
    puts.push(name);
    files.set(name, req.postDataBuffer() ?? Buffer.from(''));
    return route.fulfill({ status: 201, headers: { ...cors, etag: '"e1"' } });
  }
  if (req.method() === 'GET') {
    gets.push(name);
    const f = files.get(name);
    return f ? route.fulfill({ status: 200, headers: { ...cors, etag: '"e1"', 'content-type': 'text/plain' }, body: f }) : route.fulfill({ status: 404, headers: cors });
  }
  if (req.method() === 'DELETE') { dels.push(name); files.delete(name); return route.fulfill({ status: 204, headers: cors }); }
  if (req.method() === 'MKCOL') return route.fulfill({ status: 201, headers: cors });
  if (req.method() === 'PROPFIND') {
    const kids = new Map();
    for (const [p, b] of files) {
      if (name !== '' && !p.startsWith(`${name}/`)) continue;
      const rest = name === '' ? p : p.slice(name.length + 1);
      const first = rest.split('/')[0];
      kids.set(first, rest.includes('/') ? { dir: true } : { size: b.length });
    }
    const body = `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:">${entry(name, true, 0)}${[...kids].map(([k, v]) => entry(name === '' ? k : `${name}/${k}`, v.dir, v.size)).join('')}</d:multistatus>`;
    return route.fulfill({ status: 207, headers: { ...cors, 'content-type': 'application/xml' }, body });
  }
  return route.fulfill({ status: 404, headers: cors });
});
const page = await context.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const b = (name) => sheet.getByRole('button', { name, exact: true });
const said = () => page.locator('#message').innerText();
const settings = async (s) => { await page.evaluate((v) => localStorage.setItem('serita.settings', JSON.stringify({ 'webdav.url': 'https://dav.test/dav/', 'webdav.username': 'me', ...v })), s); await page.reload(); await page.waitForSelector('.tab.current'); if (s['view.mode']) await showView(page, s['view.mode']); };
await page.evaluate(() => localStorage.setItem('serita.secrets', JSON.stringify({ 'webdav.password': 'pw' })));
const OLD = '8de8ca1c-c362-4a74-a3af-278ed5dac015';
files.set(`data/8d/${OLD}/old.txt`, Buffer.from('legacy file'));
const TEXT = `* Meeting\nsee [[attachment:a.txt]]\n* Old\n:PROPERTIES:\n:ID: ${OLD}\n:END:\n`;
await settings({ 'view.mode': 'text' });
await page.fill('#editor', TEXT);
await page.click('#btn-files'); await b('Save as').click();
await sheet.getByRole('button', { name: /Storage/ }).click();
await sheet.getByRole('button', { name: /WebDAV/ }).click();
await sheet.getByLabel('File name').fill('n.org');
await b('Save').click();
await page.waitForFunction(() => document.getElementById('message').textContent.startsWith('Wrote webdav:n.org'));
puts.length = 0;
await settings({ 'view.mode': 'outline' });
await page.waitForSelector('#outline .ol-head');

const pick = async (name, text) => {
  const chooser = page.waitForEvent('filechooser');
  return { chooser, give: async () => (await chooser).setFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(text) }) };
};

// attach a file from the heading sheet
await page.locator('#outline .ol-head', { hasText: 'Meeting' }).locator('.title').click();
await page.locator('.sheet .dots').click();
let p = await pick('a.txt', 'hello');
await b('Attach a file').click();
await p.give();
await page.waitForFunction(() => /File "a.txt" is now an attachment/.test(document.getElementById('message').innerText));
const dirOf = [...puts].find((x) => x.endsWith('/a.txt'));
ok(/^data\/[0-9a-f]{2}\/[0-9a-f-]{34}\/a\.txt$/.test(dirOf ?? ''), `the file is in the uuid layout (${dirOf})`);
ok(files.get(dirOf)?.toString() === 'hello', 'the bytes arrived');
const text = await page.evaluate(() => window.__serita?.text?.() ?? null);

// the heading has the ID and the tag
await page.click('#btn-view').catch(() => {});
await settings({ 'view.mode': 'text' });
const buf = await page.inputValue('#editor');
ok(/^\* Meeting +:ATTACH:\n:PROPERTIES:\n:ID: +[0-9a-f-]{36}\n:END:/.test(buf), 'the heading got an ID and the ATTACH tag');
ok(/(?<!\[)attachment:a\.txt(?!\])/.test(buf), 'the link is untouched');

// the same name again is refused
await settings({ 'view.mode': 'outline' });
await page.locator('#outline .ol-head', { hasText: 'Meeting' }).locator('.title').click();
await page.locator('.sheet .dots').click();
p = await pick('a.txt', 'again');
await b('Attach a file').click();
await p.give();
await page.waitForFunction(() => /File already exists/.test(document.getElementById('message').innerText));
ok(files.get(dirOf).toString() === 'hello', 'the existing file was not replaced');

// the Folder view lists it, and Delete removes it
await page.locator('#outline .ol-head', { hasText: 'Meeting' }).locator('.title').click();
await page.locator('.sheet .dots').click();
await b('Folder').click();
await sheet.getByLabel('a.txt').check();
await b('Delete').click();
await sheet.getByRole('button', { name: 'Yes' }).click();
await page.waitForFunction(() => /Deleted a.txt/.test(document.getElementById('message').innerText));
ok(dels.includes(dirOf) && !files.has(dirOf), 'Delete removed the file from the storage');
await page.locator('.sheet .dismiss').click();

// the org-pwa layout is found only when the layout list names it
await page.locator('#outline .ol-head', { hasText: 'Old' }).locator('.title').click();
await page.locator('.sheet .dots').click();
await b('Folder').click();
await sheet.getByText(/No attachments|in data\//).first().waitFor();
ok(await sheet.getByLabel('old.txt').count() === 0, 'the org-pwa folder is not found by default (Emacs layouts only)');
await page.locator('.sheet .dismiss').click();
await settings({ 'view.mode': 'outline', 'org-attach-id-to-path-function-list': 'uuid ts fallback prefix-id' });
await page.locator('#outline .ol-head', { hasText: 'Old' }).locator('.title').click();
await page.locator('.sheet .dots').click();
await b('Folder').click();
await sheet.getByText(/in data\//).waitFor();
ok(await sheet.getByLabel('old.txt').count() === 1, 'with prefix-id in the layout list, your existing folder is found');
await page.locator('.sheet .dismiss').click();

// a picture attachment is drawn in the Document view
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
files.set(`data/8d/${OLD}/pic.png`, PNG);
await settings({ 'view.mode': 'text', 'org-attach-id-to-path-function-list': 'uuid ts fallback prefix-id', 'org-startup-with-inline-images': 't' });
await page.fill('#editor', `* Old\n:PROPERTIES:\n:ID: ${OLD}\n:END:\n[[attachment:pic.png]]\n`);
await settings({ 'view.mode': 'outline', 'org-attach-id-to-path-function-list': 'uuid ts fallback prefix-id', 'org-startup-with-inline-images': 't' });
await page.waitForSelector('#outline img.ol-image');
ok(await page.locator('#outline img.ol-image').count() === 1, '[[attachment:pic.png]] is drawn as a picture');

// Set DIR from the menu, by its key
await settings({ 'view.mode': 'text' });
await page.fill('#editor', '* Plain\n');
await settings({ 'view.mode': 'outline' });
await page.locator('#outline .ol-head', { hasText: 'Plain' }).locator('.title').click();
await page.locator('.sheet .dots').click(); await b('Attach…').click();
await page.keyboard.press('s');
await page.locator('.sheet input').first().fill('handouts');
await page.keyboard.press('Enter');
await page.waitForFunction(() => /DIR set to/.test(document.getElementById('message').innerText));
await settings({ 'view.mode': 'text' });
ok(/:DIR: +\/handouts\n/.test(await page.inputValue('#editor')) && !/:ATTACH:/.test(await page.inputValue('#editor')), 'Set DIR writes the property and leaves the tag for the first attachment');
// a link to a text attachment opens it as a buffer
files.set(`data/8d/${OLD}/note.org`, Buffer.from('* From attachment\n'));
await settings({ 'view.mode': 'text', 'org-attach-id-to-path-function-list': 'uuid ts fallback prefix-id' });
await page.fill('#editor', `* Old\n:PROPERTIES:\n:ID: ${OLD}\n:END:\n[[attachment:note.org]]\n[[attachment:nothere.txt]]\n`);
await settings({ 'view.mode': 'outline', 'org-attach-id-to-path-function-list': 'uuid ts fallback prefix-id' });
await page.locator('#outline .ol-link').first().click();
await page.waitForFunction(() => document.querySelector('.tab.current')?.textContent.includes('note.org'));
ok(true, 'following [[attachment:note.org]] opens the file as a buffer');
// o opens a file Emacs edits in the app, in the Emacs view; a picture goes to the browser with its own type
const home = async () => { await page.locator('.tab .title', { hasText: /(^|:)n\.org/ }).first().click(); };
await home();
await page.locator('.tab', { hasText: 'note.org' }).locator('button').last().click(); // a tab that is open keeps its view, so it is opened anew below
await settings({ 'view.mode': 'text', 'org-attach-id-to-path-function-list': 'uuid ts fallback prefix-id' });
await page.fill('#editor', `* Old\n:PROPERTIES:\n:ID: ${OLD}\n:END:\n`);
await settings({ 'view.mode': 'outline', 'org-attach-id-to-path-function-list': 'uuid ts fallback prefix-id' });
const openWith = async (key, name) => {
  await page.locator('#outline .ol-head', { hasText: 'Old' }).locator('.title').click();
  await page.locator('.sheet .dots').click(); await b('Attach…').click();
  await page.locator('#layer .sheet').last().getByRole('button', { name: new RegExp(`^Open ${key}$`) }).click();
  await page.locator('#layer .sheet').last().getByRole('button', { name: new RegExp(`^${name}`) }).click();
};
await openWith('o', 'note.org');
await page.waitForFunction(() => document.querySelector('.tab.current')?.textContent.includes('note.org') && document.getElementById('editor').hidden);
ok((await page.locator('#outline .ol-head', { hasText: 'From attachment' }).count()) === 1, 'o on a text attachment opens it in the app, in the view in use (the Document here)');
await home();
await settings({ 'view.mode': 'text' });
await page.fill('#editor', `* Old\n:PROPERTIES:\n:ID: ${OLD}\n:END:\n`);
await settings({ 'view.mode': 'outline', 'org-attach-id-to-path-function-list': 'uuid ts fallback prefix-id' });
const popup = page.waitForEvent('popup');
await openWith('o', 'pic.png');
const shown = await popup;
await shown.waitForLoadState();
ok(await shown.evaluate(() => document.contentType) === 'image/png', 'o on a picture opens it in the browser as image/png, not as the storage said');
// Download saves the file with its name, from the menu and from the Folder view
await home();
await settings({ 'view.mode': 'text' });
await page.fill('#editor', `* Old\n:PROPERTIES:\n:ID: ${OLD}\n:END:\n`);
await settings({ 'view.mode': 'outline', 'org-attach-id-to-path-function-list': 'uuid ts fallback prefix-id' });
await page.locator('#outline .ol-head', { hasText: 'Old' }).locator('.title').click();
await page.locator('.sheet .dots').click(); await b('Attach…').click();
const dl1 = page.waitForEvent('download');
await page.locator('#layer .sheet').last().getByRole('button', { name: /^Download… x$/ }).click();
await page.locator('#layer .sheet').last().getByRole('button', { name: /^pic.png/ }).click();
ok((await dl1).suggestedFilename() === 'pic.png', 'Download from the menu saves the file under its name');
await page.locator('#outline .ol-head', { hasText: 'Old' }).locator('.title').click();
await page.locator('.sheet .dots').click(); await b('Attach…').click();
await page.locator('#layer .sheet').last().getByRole('button', { name: /^Folder f$/ }).click();
await page.locator('#layer .sheet').last().getByLabel('pic.png').check();
const dl2 = page.waitForEvent('download');
await page.locator('#layer .sheet').last().getByRole('button', { name: 'Download', exact: true }).click();
ok((await dl2).suggestedFilename() === 'pic.png', 'Download in the Folder view saves the checked file');
// An export names the files in the folder of the ID, and leaves an example block as it is
await page.keyboard.press('Escape');
await home();
await settings({ 'view.mode': 'text', 'org-attach-id-to-path-function-list': 'uuid ts fallback prefix-id' });
await page.fill('#editor', `* Old\n:PROPERTIES:\n:ID: ${OLD}\n:END:\n[[attachment:note.org][the note]] [[attachment:pic.png]]\n: [[attachment:pic.png]]\n* None\n[[attachment:x.txt][beside]]\n`);
await page.waitForTimeout(400);
await page.click('#btn-menu'); await page.locator('.sheet').last().getByRole('button', { name: 'Export', exact: true }).click();
await page.locator('.sheet').last().getByRole('button', { name: /Format/ }).click(); await page.locator('.sheet').last().getByRole('button', { name: 'HTML', exact: true }).click();
await page.locator('.sheet').last().getByRole('button', { name: 'Export', exact: true }).click();
const doc = await page.locator('iframe.export-preview').getAttribute('srcdoc');
const folder = [...files.keys()].find((n) => n.endsWith('/note.org')).replace(/^.*?(data\/)/, '$1').replace(/note\.org$/, '');
ok(doc.includes(`href="${folder}note.`) && doc.includes(`${folder}pic.png`), `the export links to ${folder}`);
ok(/href="x\.txt">beside/.test(doc), 'an entry without a folder links beside the document');
ok(errors.length === 0, `no page errors ${errors.join('; ')}`);
await close();
process.exit(failed ? 1 : 0);
