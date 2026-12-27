// A page an attachment opens in the app's origin runs no script, and tangling asks before it replaces a file it did not write.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}untrusted: ${m}`); if (!c) failed++; };
const ctx = await browser.newContext({ viewport: { width: 393, height: 780 } });
const page = await ctx.newPage(); page.setDefaultTimeout(6000);
page.on('pageerror', (e) => ok(false, `page error ${e.message}`));
await page.addInitScript(() => { if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'view.emacsKeys': 'true' })); });
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
const s = page.locator('.sheet'); const b = (n) => s.last().getByRole('button', { name: n });
const wait = () => page.waitForTimeout(350);
const saveAs = async (n, t) => { await page.fill('#editor', t); await page.click('#btn-files'); await b('Save as').click(); await s.last().getByLabel('File name').fill(n); await b(/^Save$/).click(); await wait(); };
const tangle = async () => { await page.click('#editor'); await page.keyboard.press('Alt+x'); await page.keyboard.type('org-babel-tangle'); await page.keyboard.press('Enter'); await wait(); };
const msg = () => page.locator('#message').textContent();
const code = (x) => `#+begin_src emacs-lisp :tangle mine.el\n${x}\n#+end_src\n`;
await saveAs('mine.el', '(my work)\n'); await page.click('#btn-files'); await b('New').click(); await saveAs('doc.org', code('(one)'));
await tangle(); ok((await s.last().innerText()).includes('File ‘mine.el’ exists; overwrite?'), `a file it did not write: it asks (${(await s.last().innerText()).replace(/\s+/g, ' ')})`);
await b('No').click(); await wait(); ok((await msg()) === 'Canceled', `No leaves it (${await msg()})`);
await tangle(); await b('Yes').click(); await wait(); ok(/^Tangled 1 file/.test(await msg()), `Yes replaces it (${await msg()})`);
await page.fill('#editor', code('(two)')); await tangle(); ok((await s.count()) === 0 && /^Tangled 1 file/.test(await msg()), `its own output is replaced without a question (${await msg()})`);
// scripts in a blob page: the policy of the app goes with it (the line "csp: CSP violation" below is that refusal)
const [pop] = await Promise.all([ctx.waitForEvent('page'), page.evaluate(() => { window.open(URL.createObjectURL(new Blob(['<p>x</p><script>document.title="ran"</script>'], { type: 'text/html' })), '_blank', 'noopener'); })]);
await pop.waitForTimeout(500); ok((await pop.title()) !== 'ran', 'an opened page runs no script');
await ctx.close(); await close(); process.exit(failed ? 1 : 0);
