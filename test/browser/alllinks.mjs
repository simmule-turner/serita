// All links with several web pages: where the browser lets one new page open for a tap, the others stay in a list, a tap for each; where it
// lets them all open there is no list; and the Android app hands every address to the shell in one call, with no list either.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}alllinks: ${m}`); if (!c) failed++; };
const errors = [];
for (const kind of ['one page', 'every page', 'app', 'app, no default browser']) {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
  page.setDefaultTimeout(10000); page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((k) => {
    window.__opened = []; let left = 1;
    addEventListener('click', () => { left = 1; }, true);
    window.open = (url) => { if (k === 'one page' && left-- < 1) return null; const w = { opener: window }; window.__opened.push([url, w]); return w; };
    if (!k.startsWith('app')) return;
    const caps = Object.fromEntries(['notify', 'links', 'clipboard', 'files'].map((c) => [c, { available: true }]));
    window.SeritaAndroid = { post(j) { const { id, method, args } = JSON.parse(j); if (method === 'links.openAll') args.urls.forEach((u) => window.__opened.push([u, {}])); setTimeout(() => window.__seritaBridge.reply(id, true, method === 'hello' ? { platform: 'android', version: 'test', capabilities: caps } : method === 'secrets.read' ? { text: null, lost: false } : method === 'intents.take' ? [] : method === 'links.openAll' ? { browser: k === 'app' ? 'x' : null } : null), 0); } };
  }, kind);
  await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
  const urls = () => page.evaluate(() => window.__opened.map(([u]) => u));
  const sheet = page.locator('.sheet').last(); const rows = () => sheet.locator('.item').allInnerTexts();
  await page.fill('#editor', 'https://a.test and https://b.test or [[https://c.test][see]]');
  await page.evaluate(() => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(16, 16); });
  await page.click('#btn-commands'); await page.keyboard.type('open link'); await page.locator('button:visible[aria-label=Accept]').last().click();
  await sheet.getByRole('button', { name: /^All links/ }).click(); await page.waitForTimeout(300);
  if (kind === 'every page') {
    ok((await page.locator('.sheet').count()) === 0 && (await urls()).join(' ') === 'https://a.test https://b.test https://c.test', 'all three open, and no list');
    ok(await page.evaluate(() => window.__opened.every(([, w]) => w.opener === null)), 'no page keeps a way back to this one');
  } else if (kind === 'one page') {
    ok((await urls()).join() === 'https://a.test', 'the browser opened the first');
    ok(/https:\/\/a\.test\s*opened ✓/.test((await rows())[0]) && /b\.test\s*line 1/.test((await rows())[1]) && /see\s*line 1/.test((await rows())[2]), `the list: ${(await rows()).join(' | ').replace(/\n/g, ' ')}`);
    await sheet.locator('.item').nth(1).click(); await sheet.locator('.item').nth(2).click();
    ok((await urls()).join(' ') === 'https://a.test https://b.test https://c.test' && (await rows()).every((r) => /opened ✓/.test(r)), 'a tap opens each of the others, and the list stays');
    await sheet.locator('button.dismiss').click(); await page.waitForFunction(() => !document.querySelector('.sheet'));
  } else {
    ok((await urls()).join(' ') === 'https://a.test https://b.test https://c.test', 'the app hands on all three');
    if (kind === 'app') ok((await page.locator('.sheet').count()) === 0, 'and shows no list: the browser has them');
    else ok((await rows()).length === 3, 'with no default browser Android asks, so the list stays');
  }
  await page.close();
}
ok(errors.length === 0, `no page errors ${errors.join(' | ')}`);
await close();
process.exit(failed ? 1 : 0);
