// C-c C-o in the agenda opens a link of the highlighted entry: the only one at once, one of several after a question (the Org manual, conformance 0.1.260 r00698).
import { start } from './harness.mjs';
const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}agendalinks: ${m}`); if (!c) failed++; };
const ctx = await browser.newContext({ viewport: { width: 393, height: 780 } });
const page = await ctx.newPage();
page.setDefaultTimeout(6000);
page.on('pageerror', (e) => ok(false, `page error ${e.message}`));
const doc = '* TODO One\nsee [[*Goal][the goal]]\n* TODO Two\n[[*Goal]] and [[#cid][by id]] here\n* TODO Three\nno links\n* TODO Four [[elisp:(+ 1 2)][sum]]\n* TODO Five\n[[https://example.org/x][web]]\n* TODO Six\n[[bbdb:who][person]]\n* TODO Seven\n[[file:other.org::*Deep]]\n* TODO Eight\n** Child\n[[*Goal]]\n* TODO Nine\n:PROPERTIES:\n:SITE: https://example.org/prop\n:END:\n- see [[*Goal][the goal]] and [[bbdb:who][person]] or [[https://example.org/y][web]]\n#+begin_src sh\n[[ -f x ]]\n#+end_src\n** Below\n[[#cid]]\n* Goal\ntext\n* Named\n:PROPERTIES:\n:CUSTOM_ID: cid\n:END:\nend\n';
await page.addInitScript(() => {
  if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'view.emacsKeys': 'true', 'org-agenda-files': '("local:home.org")' }));
  window.opened = []; window.open = (u) => { window.opened.push(u); return {}; };
});
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
const s = page.locator('.sheet'); const b = (n) => s.last().getByRole('button', { name: n });
const save = async (name, text) => { await page.fill('#editor', text); await page.click('#btn-files'); await b('Save as').click(); await s.last().getByLabel('File name').fill(name); await b(/^Save$/).click(); await page.waitForTimeout(400); };
await save('home.org', doc);
await page.click('#btn-files'); await b('New').click(); await save('other.org', '* Top\n* Deep\nhere\n');
await page.click('#btn-files'); await b('New').click(); await page.fill('#editor', 'other tab\n');
const key = async (...ks) => { for (const k of ks) { await page.keyboard.press(k); await page.waitForTimeout(150); } };
const msg = () => page.locator('#message').textContent();
const cur = () => page.evaluate(() => document.querySelector('.arow.current')?.innerText.replace(/\s+/g, ' ').trim() ?? null);
const shown = () => page.locator('.sheet.agenda').count();
const place = () => page.evaluate(() => { const e = document.getElementById('editor'); return e.value.slice(0, e.selectionStart).split('\n').length - 1 + ':' + e.value.split('\n')[e.value.slice(0, e.selectionStart).split('\n').length - 1]; });
const open = async (n) => { await page.waitForTimeout(150); if (!(await shown())) { await key('Alt+x'); await page.keyboard.type('org-todo-list'); await key('Enter'); await page.waitForSelector('.arow'); await page.waitForTimeout(200); } for (const k of ['n', 'p']) for (let i = 0; i < 10 && !(await cur())?.includes(n); i++) await key(k); };
const follow = () => key('Control+c', 'Control+o');

await page.click('#editor');
await open('One'); ok((await cur())?.includes('One'), `the entry is highlighted (${await cur()})`);
await follow(); ok(!(await shown()) && (await place()) === '26:* Goal', `the only link is followed and the agenda closes (${await place()})`);
await page.click('#back'); await page.waitForTimeout(300); ok(!!(await shown()), 'Back returns to the agenda');
await open('Two'); await follow(); ok((await s.last().innerText()).includes('Open which link?') , 'several links: it asks which');
await b(/by id/).click(); await page.waitForTimeout(300); ok((await place()).endsWith('* Named'), `the one picked is followed (${await place()})`);
await page.click('#back'); await page.waitForTimeout(300);
await open('Two'); await follow(); await key('Escape'); ok(!!(await shown()) && (await cur())?.includes('Two'), `no answer leaves the agenda as it was (${await cur()})`);
await open('Two'); await follow(); ok(/All links\s*RET/.test(await s.last().innerText()), 'the list ends with all of them');
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
await key('Enter'); await page.waitForTimeout(400); ok(!(await shown()) && (await place()).endsWith('* Named'), `RET follows each, and the last one is where it ends (${await place()})`);
await page.click('#back'); await page.waitForTimeout(300); ok(!!(await shown()), 'Back returns to the agenda after all');
await open('Three'); await follow(); ok((await msg()) === 'No link to open here' && !!(await shown()), `an entry with no link says so (${await msg()})`);
await open('Eight'); await follow(); ok((await msg()) === 'No link to open here', `a link of a subentry is not offered (${await msg()})`);
await open('Six'); await follow(); ok((await msg()) === 'Not supported: bbdb links' && !!(await shown()), `a link Serita cannot open says so (${await msg()})`);
await open('Five'); await follow(); ok(JSON.stringify(await page.evaluate(() => window.opened)).includes('https://example.org/x') && !!(await shown()), 'a web link opens in the browser and the agenda stays');
await open('Four'); await follow(); await b('Yes').click(); await page.waitForTimeout(300); ok((await msg()).includes('=> 3') && !!(await shown()), `a link in the heading, an elisp one (${await msg()})`);
await open('Seven'); await follow(); await page.waitForTimeout(400); ok(!(await shown()) && (await place()) === '1:* Deep', `a link to another file (${await place()})`);
await page.click('#back'); await page.waitForTimeout(300); await key('q'); await page.click('#back').catch(() => {}); await page.waitForTimeout(200);
ok((await place()).endsWith('* Named'), `Back again goes to where the text was before (${await place()})`);

// by touch: Views, Show, Follow, a tap on a row, then on a link in the pane
await page.click('#editor'); await open('One');
await b('Views').click(); await b(/^Show/).click(); await b(/^Follow/).click(); await page.waitForTimeout(300);
while (await page.locator('.sheet').count() > 1) { await s.last().locator('.dismiss, [aria-label=Close]').first().click(); await page.waitForTimeout(200); }
const link = (n) => page.locator('.apeek .ol-link', { hasText: n });
const tapRow = async (n) => { await page.locator('.arow', { hasText: n }).click(); await page.waitForTimeout(200); };
await tapRow('Nine');
const pane = await page.locator('.apeek pre').textContent();
ok(pane.includes('- see the goal and person or web\n#+begin_src sh\n[[ -f x ]]\n#+end_src\n** Below\n#cid'), `the pane shows links by their description, and a source block as it is (${JSON.stringify(pane)})`);
await page.evaluate(() => { window.opened = []; });
await link('web').click(); await link('prop').click(); await page.waitForTimeout(300);
ok(JSON.stringify(await page.evaluate(() => window.opened)) === '["https://example.org/y","https://example.org/prop"]' && await page.locator('.apeek').isVisible(), `web links open, one in a property too, and the pane stays (${JSON.stringify(await page.evaluate(() => window.opened))})`);
await link('person').click(); await page.waitForTimeout(200); ok((await msg()) === 'Not supported: bbdb links' && !!(await shown()), 'a link Serita cannot open says so');
await link('the goal').click(); await page.waitForTimeout(400); ok(!(await shown()) && (await place()) === '26:* Goal', `a link to a heading goes there (${await place()})`);
await page.click('#back'); await page.waitForTimeout(300); ok(!!(await shown()) && await link('the goal').isVisible(), 'Back returns to the agenda with the pane open');
await link('#cid').click(); await page.waitForTimeout(400); ok((await place()).endsWith('* Named'), `a link below a subheading (${await place()})`);
await page.click('#back'); await page.waitForTimeout(400);
// closing the pane leaves Follow on: a tap on the highlighted row opens it again
for (const how of ['[x]', 'o']) {
  if (!(await page.locator('.apeek').isVisible()) || !(await cur())?.includes('Nine')) await tapRow('Nine');
  if (how === 'o') await key('o'); else await page.locator('.apeek .dismiss').click();
  await page.waitForTimeout(200);
  ok(!(await page.locator('.apeek').isVisible()) && (await cur())?.includes('Nine'), `${how} closes the pane and the row stays highlighted (${await cur()})`);
  await tapRow('Nine'); ok(!!(await shown()) && await page.locator('.apeek').isVisible(), `${how}: a tap opens the pane again`);
}
await tapRow('Nine'); await page.waitForTimeout(200); ok(!(await shown()), 'a second tap goes to the entry');
await browser.close(); await close();
process.exit(failed ? 1 : 0);
