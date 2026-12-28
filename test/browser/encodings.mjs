// A file that is not UTF-8, one with a byte order mark and one with Windows line endings: opened, edited and saved through the app, the rest of their bytes stay as they were.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}encodings: ${m}`); if (!c) failed++; };
const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
const latin = (t) => Buffer.from(t, 'latin1');
const files = { 'latin.org': latin('* Caf\xe9\nna\xefve\n'), 'bom.org': latin('\xef\xbb\xbf* TODO One\n'), 'dos.org': latin('* One\r\ntext\r\n* Two\r\n'), 'mix.org': latin('* One\r\ntwo\nthree\r\n') };
const n = {}; const id = (f) => `${f}-${n[f] ?? 0}`;
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
await context.route('https://api.github.com/**', async (route) => {
  const u = new URL(route.request().url()); const method = route.request().method();
  const json = (status, body) => route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  if (u.pathname.endsWith('/git/ref/heads/main')) return json(200, { object: { type: 'commit', sha: 'c1' } });
  if (u.pathname.includes('/git/trees')) return json(200, { truncated: false, tree: Object.keys(files).map((path) => ({ path, type: 'blob', sha: id(path), size: files[path].length })) });
  const f = decodeURIComponent(/\/contents\/(.*)$/.exec(u.pathname)?.[1] ?? '');
  if (method === 'PUT') { const b = route.request().postDataJSON(); files[f] = Buffer.from(b.content, 'base64'); n[f] = (n[f] ?? 0) + 1; return json(200, { content: { path: f, sha: id(f) } }); }
  if (!files[f]) return json(404, { message: 'Not Found' });
  return json(200, { type: 'file', encoding: 'base64', path: f, sha: id(f), size: files[f].length, content: files[f].toString('base64') });
});
const page = await context.newPage(); page.setDefaultTimeout(8000);
page.on('pageerror', (e) => ok(false, `page error ${e.message}`));
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
await page.evaluate(() => {
  localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'github.owner': 'me', 'github.repo': 'org', 'github.branch': 'main' }));
  localStorage.setItem('serita.secrets', JSON.stringify({ 'github.token': 'tok' }));
});
await page.reload(); await page.waitForSelector('.tab.current');
const sheet = () => page.locator('.sheet').last(); const btn = (t) => sheet().locator('button', { hasText: t }).first(); const pause = (ms = 350) => page.waitForTimeout(ms);
const open = async (f) => {
  await page.click('#btn-files'); await btn(/^Open$/).click(); await pause();
  if (!/github:/.test(await sheet().innerText())) { await btn(/^Storage/).click(); await pause(); await btn(/^GitHub/).click(); await pause(); }
  await sheet().locator('.item', { hasText: f }).click(); await pause(500);
};
const type = async (at, text) => { await page.locator('#editor').evaluate((e, a) => { e.focus(); e.setSelectionRange(a, a); }, at); await page.keyboard.type(text); await pause(150); };
const save = async () => { await page.click('#btn-save'); await pause(500); };
const shown = () => page.locator('#editor').inputValue();

await open('latin.org');
ok(await shown() === '* Café\nnaïve\n', `Latin-1 is read (${JSON.stringify(await shown())})`);
await type(6, 's'); await save();
ok(files['latin.org'].equals(latin('* Caf\xe9s\nna\xefve\n')), 'and saved as Latin-1');
await type(7, ' €'); await save();
ok(/latin\.org is Latin-1, which has no €\. Save it as UTF-8\?/.test(await sheet().innerText()), 'a letter it lacks is asked about');
await btn('No').click(); await pause();
ok(files['latin.org'].equals(latin('* Caf\xe9s\nna\xefve\n')) && /Not saved/.test(await page.locator('#message').textContent()), 'No saves nothing');
await page.reload(); await page.waitForSelector('.tab.current'); await pause(600);
ok(/€/.test(await shown()), 'the edit is there after a restart'); await save();
ok(await page.locator('.sheet').count() === 1, 'and the encoding is still known'); await btn('Yes').click(); await pause(500);
ok(files['latin.org'].toString('utf8') === '* Cafés €\nnaïve\n', 'Yes saves UTF-8');

await open('bom.org');
ok(await shown() === '* TODO One\n', 'the byte order mark is not in the text');
await type(10, '!'); await save(); ok(files['bom.org'].equals(latin('\xef\xbb\xbf* TODO One!\n')), 'and is there again in the file');

await open('dos.org'); await type(5, '!'); await save();
ok(files['dos.org'].equals(latin('* One!\r\ntext\r\n* Two\r\n')), `Windows line endings stay (${JSON.stringify(files['dos.org'].toString())})`);
await open('mix.org'); ok(await shown() === '* One␍\ntwo\nthree␍\n', 'a carriage return shows in a mixed file'); await type(5, '!'); await save();
ok(files['mix.org'].equals(latin('* One!\r\ntwo\nthree\r\n')), `mixed line endings stay (${JSON.stringify(files['mix.org'].toString())})`);
await close();
process.exit(failed ? 1 : 0);
