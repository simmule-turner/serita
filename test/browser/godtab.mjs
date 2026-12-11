// God-mode Tab and S-Tab fold and unfold, in the Text view (message line says OVERVIEW / CONTENTS / SHOW ALL) and in the Outline view (rows hide and show).
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}godtab: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const btn = (n) => sheet.getByRole('button', { name: n, exact: true });
const msg = () => page.locator('#message').textContent();
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click(); await btn(/Emacs keys/).click(); await btn('On').click(); await btn('Save').click(); await btn('‹ Settings').click();
await btn('Dismiss').click();
await page.evaluate(() => { const e = document.getElementById('editor'); e.value = '* One\nbody one\n** Child\nchild text\n* Two\nbody two\n'; e.dispatchEvent(new Event('input')); e.focus(); e.setSelectionRange(2, 2); });

// Text view
await page.click('#godbtn');
await page.keyboard.press('Shift+Tab');
ok((await msg()) === 'OVERVIEW', 'S-Tab in god-mode cycles the buffer and says OVERVIEW');
await page.keyboard.press('Shift+Tab');
ok((await msg()) === 'CONTENTS', 'S-Tab again says CONTENTS');
await page.keyboard.press('Shift+Tab');
ok((await msg()) === 'SHOW ALL', 'S-Tab a third time says SHOW ALL');
await page.keyboard.press('Tab');
ok(/FOLDED|CHILDREN|SUBTREE/.test(await msg()), `Tab in god-mode cycles the heading at point (${await msg()})`);
ok(await page.locator('#godbar').isVisible(), 'god-mode stays on after Tab and S-Tab');
await page.keyboard.press('Tab'); await page.keyboard.press('Tab');

// Outline view
await page.click('#btn-view'); await btn('Outline').click();
await page.click('#godbtn');
const text = () => page.locator('#outline').textContent();
ok(/child text/.test(await text()), 'the Outline starts with everything shown');
await page.keyboard.press('Shift+Tab');
await page.waitForTimeout(150);
ok(!/body one|child text/.test(await text()) && /One/.test(await text()), 'S-Tab in the Outline view folds to the top-level headings');
await page.keyboard.press('Shift+Tab');
await page.waitForTimeout(150);
ok(/Child/.test(await text()) && !/child text/.test(await text()), 'S-Tab again shows all headings (CONTENTS)');
await page.keyboard.press('Shift+Tab');
await page.waitForTimeout(150);
ok(/child text/.test(await text()), 'S-Tab a third time shows everything');
await page.keyboard.press('Tab');
await page.waitForTimeout(150);
ok(!/body one/.test(await text()) || !/child text/.test(await text()), 'Tab on the current heading folds it a step');
ok(await page.locator('#godbar').isVisible(), 'god-mode stays on in the Outline view');
ok(errors.length === 0, `no page errors ${errors.join('; ')}`);
await close();
process.exit(failed ? 1 : 0);
