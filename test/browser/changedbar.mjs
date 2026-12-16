// A file that changed in storage: a one-line banner under the tabs (Diffs, Update, Keep) and nothing loads by itself; Update is one undo step, in headless Chrome.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}changedbar: ${m}`); if (!c) failed++; };
const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const btn = (n) => page.locator('.sheet').last().getByRole('button', { name: n, exact: true });
const bar = page.locator('#changebar');
const value = () => page.locator('#editor').inputValue();
await page.click('#btn-files'); await btn('New').click(); await page.waitForTimeout(150);
await page.fill('#editor', '* One\nline\n');
await page.click('#btn-files'); await btn('Save as').click(); await page.locator('.sheet').last().getByLabel('File name').fill('a.org'); await btn('Save').click();
await page.waitForFunction(() => [...document.querySelectorAll('.tab')].some((t) => t.textContent.startsWith('a.org'))); await page.waitForTimeout(400);

const other = await ctx.newPage();
await other.goto(`${base}/`);
await other.waitForSelector('.tab.current');
await other.waitForFunction(() => [...document.querySelectorAll('.tab')].some((t) => t.textContent.startsWith('a.org')));
await other.fill('#editor', '* One\nline\nfrom the other tab\n');
await other.click('#btn-save');
await other.waitForFunction(() => document.getElementById('message').textContent.startsWith('Wrote'));
await page.bringToFront();
await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
await bar.waitFor({ state: 'visible', timeout: 5000 });
ok((await bar.locator('.t').textContent()).startsWith('Newest in'), 'a changed file shows the banner');
ok((await bar.locator('button').allTextContents()).join('|') === 'Diffs|Update|Keep', 'the banner has Diffs, Update and Keep');
ok(!(await value()).includes('from the other tab'), 'the text is not loaded by itself');
ok((await bar.boundingBox()).height < 50, 'the banner is one line');
await bar.getByRole('button', { name: 'Update' }).click();
await page.waitForFunction(() => document.getElementById('editor').value.includes('from the other tab'));
ok((await bar.locator('.t').textContent()).startsWith('Updated from') && (await bar.locator('button').allTextContents()).join('|') === 'Undo|Diffs', 'Update loads the copy and offers Undo');
await bar.getByRole('button', { name: 'Undo' }).click();
ok(!(await value()).includes('from the other tab'), 'Undo takes the update back');
ok(await bar.isHidden(), 'the banner goes away after Undo');

// Keep: the same stored copy is not offered again
await other.bringToFront(); await other.fill('#editor', '* One\nline\nsecond change\n'); await other.click('#btn-save');
await other.waitForFunction(() => document.getElementById('message').textContent.startsWith('Wrote'));
await page.bringToFront();
await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
await bar.waitFor({ state: 'visible', timeout: 5000 });
await bar.getByRole('button', { name: 'Keep' }).click();
ok(await bar.isHidden(), 'Keep hides the banner');
await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
await page.waitForTimeout(500);
ok(await bar.isHidden(), 'the kept copy is not offered again');

// Save with a newer stored copy: the banner offers Overwrite and nothing is written until it is pressed
await other.bringToFront(); await other.fill('#editor', '* One\nline\nthird change\n'); await other.click('#btn-save');
await other.waitForFunction(() => document.getElementById('message').textContent.startsWith('Wrote'));
await page.bringToFront();
await page.fill('#editor', '* One\nmine\n');
await page.click('#btn-save');
await bar.getByRole('button', { name: 'Overwrite' }).waitFor({ timeout: 5000 });
ok((await bar.locator('button').allTextContents()).join('|').match(/^Diffs\|(Update|Merge)\|Overwrite$/) !== null, 'a stale save shows Diffs, Update or Merge, and Overwrite');
await bar.getByRole('button', { name: 'Diffs' }).click();
await page.waitForTimeout(300);
ok((await page.locator('.tab.current').textContent()).includes('*Diff*'), 'Diffs opens the changes');
await page.locator('.tab', { hasText: 'a.org' }).locator('button.title').click();
await bar.getByRole('button', { name: 'Overwrite' }).click();
await page.waitForFunction(() => document.getElementById('message').textContent.startsWith('Wrote'));
ok(await bar.isHidden(), 'Overwrite saves and the banner goes away');
ok(errors.length === 0, `no page errors ${errors.join(' | ')}`);
await close();
if (failed) process.exit(1);
