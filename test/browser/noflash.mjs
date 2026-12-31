// Going between the Agenda and the Calendar, and from one day or month to the next, never leaves a moment with no panel, when the page behind would show; and a tap in that moment does nothing.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const check = (what, got, want) => { const good = JSON.stringify(got) === JSON.stringify(want); if (!good) failed++; console.log(`${good ? 'ok    ' : 'FAIL  '}noflash: ${what}${good ? '' : ` ${JSON.stringify(got)} for ${JSON.stringify(want)}`}`); };
const page = await (await browser.newContext({ viewport: { width: 393, height: 700 }, hasTouch: true, isMobile: true })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => localStorage.setItem('serita.settings', JSON.stringify({ 'org-agenda-files': '("local:home.org")' })));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const s = page.locator('.sheet');
await page.fill('#editor', '* TODO Book the hotel\nSCHEDULED: <2026-12-31 Thu>\n');
await page.click('#btn-files');
await s.getByRole('button', { name: 'Save as' }).click();
await s.last().getByLabel('File name').fill('home.org');
await s.last().getByRole('button', { name: /^Save$/ }).click();
await s.first().waitFor({ state: 'detached' });
await page.click('#btn-view');
await s.getByRole('button', { name: /^Agenda/ }).click();
await page.waitForSelector('.sheet.agenda');

/** Presses the button twice and tells the fewest and the most panels there were from the press until the new one was drawn. */
const press = (name) => page.evaluate(async (label) => {
  const layer = document.getElementById('layer');
  const old = layer.querySelector('.sheet');
  const b = [...old.querySelectorAll('button')].find((x) => x.textContent === label || x.getAttribute('aria-label') === label);
  let least = 9; let most = 0;
  const count = () => { const n = layer.querySelectorAll('.sheet').length; least = Math.min(least, n); most = Math.max(most, n); };
  b.click(); count(); b.click(); count();
  const inert = old.isConnected && old.inert;
  const end = performance.now() + 5000;
  while (old.isConnected && performance.now() < end) { await new Promise((r) => { setTimeout(r, 0); }); count(); }
  const now = layer.querySelector('.sheet');
  return `${least}-${most} ${inert} ${layer.childElementCount} ${now?.classList[2]} ${now?.inert}`;
}, name);
for (const [name, then] of [['Calendar', 'calendar'], ['Today', 'calendar'], ['Agenda', 'agenda'], ['Month', 'agenda'], ['Day', 'agenda'], ['Today', 'agenda'], ['Calendar', 'calendar'], ['Agenda', 'agenda']]) {
  check(`${name}: one panel all the time, and the old one dead`, await press(name), `1-1 true 2 ${then} false`);
}
await page.keyboard.press('q');
await s.first().waitFor({ state: 'detached' });
check('q leaves nothing on the screen', await page.evaluate(() => document.getElementById('layer').childElementCount), 0);
await page.click('#btn-view');
await s.getByRole('button', { name: /^Agenda/ }).click();
await page.locator('.sheet.agenda .arow').first().click();
await page.keyboard.press('Enter');
await s.first().waitFor({ state: 'detached' });
check('going to an entry leaves nothing on the screen', await page.evaluate(() => document.getElementById('layer').childElementCount), 0);
check('no errors in the page', errors, []);
await close();
process.exit(failed ? 1 : 0);
