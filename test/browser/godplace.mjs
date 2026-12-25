// The key of the god-mode pad that follows the cursor: c` in a table, ct on a heading, cc on a checkbox, a source block or a #+ line, in both views.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}godplace: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
page.setDefaultTimeout(6000);
page.on('pageerror', (e) => ok(false, `page error ${e.message}`));
await page.addInitScript(() => { if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'view.emacsKeys': 'true' })); });
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
const DOC = '#+TITLE: T\n* TODO Head\nplain text\n- [ ] box\n- no box\n#+begin_src emacs-lisp\n(+ 1 2)\n#+end_src\n#+begin_example\nx\n#+end_example\n| a | b |\n|---+---|\n';
const WANT = ['cc', 'ct', null, 'cc', null, 'cc', 'cc', 'cc', null, null, null, 'c`', null];
const pad = page.locator('#godpad'); const key = page.locator('#godpad .gk[title*="(C-c"]');
const shown = async () => ((await key.isVisible()) ? key.textContent() : null);
const text = () => page.evaluate(() => document.getElementById('editor').value);
const msg = () => page.locator('#message').textContent();
const toLine = async (n) => { await page.evaluate((k) => { const e = document.getElementById('editor'); e.focus(); const o = e.value.split('\n').slice(0, k).join('\n').length + (k ? 1 : 0); e.setSelectionRange(o + 1, o + 1); }, n); await page.waitForTimeout(60); };
await page.fill('#editor', DOC);
await toLine(0); await page.keyboard.press('Escape'); await pad.waitFor();
const got = []; for (let i = 0; i < WANT.length; i++) { await toLine(i); got.push(await shown()); }
ok(JSON.stringify(got) === JSON.stringify(WANT), `the key fits each line of the Text view (${JSON.stringify(got)})`);
const box = async (n) => page.locator(`#godpad button[aria-label="${n}"]`).boundingBox();
const place = await box('Up'); await toLine(2); const without = await box('Up'); ok(place.x === without.x && place.y === without.y, 'no other key moves');
await toLine(1); await key.click(); await page.waitForTimeout(200);
ok(/^\* DONE Head$/m.test(await text()) && await pad.isVisible(), 'ct changes the TODO state, and god-mode stays on');
await toLine((await text()).split('\n').indexOf('- [ ] box')); await key.click(); await page.waitForTimeout(200);
ok(/^- \[X\] box$/m.test(await text()), 'cc checks the box');
await toLine(0); await key.click(); await page.waitForTimeout(200);
ok(/Local setup has been refreshed/.test(await msg()), 'cc on a #+ line applies it');
await toLine((await text()).split('\n').indexOf('(+ 1 2)')); await key.click();
await page.locator('.sheet h2', { hasText: 'Run this block?' }).waitFor(); ok(true, 'cc on a source block asks to run it');
await page.locator('.sheet').last().getByRole('button', { name: /^(No|Cancel)$/ }).first().click(); await page.waitForTimeout(200);

// The Outline view
await page.fill('#editor', DOC); await page.waitForTimeout(200);
if (await pad.isVisible()) await page.keyboard.press('Escape');
await page.click('#btn-view'); await page.getByRole('button', { name: 'Outline', exact: true }).click(); await page.waitForTimeout(300);
await page.click('#godbtn'); await pad.waitFor();
const seen = []; const row = () => page.evaluate(() => { const r = document.querySelector('#outline .godrow, #outline .god, #outline [class*="god"]'); return (r?.innerText ?? '').replace(/\s+/g, ' ').trim(); });
for (let i = 0; i < 14; i++) { seen.push(`${await row()}=${await shown()}`); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(60); }
console.log(JSON.stringify(seen));
const goTo = async (k, re) => { for (let i = 0; i < 16; i++) await page.keyboard.press('ArrowUp'); for (let i = 0; i < 16 && !((await shown()) === k && re.test(await row())); i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(60); } return (await shown()) === k; };
ok(await goTo('ct', /Head/), 'ct shows on a heading'); await key.click(); await page.waitForTimeout(200);
ok(/^\* DONE Head$/m.test(await text()), 'ct changes the tinted heading');
ok(await goTo('cc', /box/), 'cc shows on a checkbox'); await key.click(); await page.waitForTimeout(200);
ok(/^- \[X\] box$/m.test(await text()), 'cc checks the tinted box');
ok(await goTo('cc', /1 2/), 'cc shows on a source block'); await key.click();
await page.locator('.sheet h2', { hasText: 'Run this block?' }).waitFor(); ok(true, 'cc asks to run the tinted block');
await close();
process.exitCode = failed ? 1 : 0;
