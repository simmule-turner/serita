// The buttons of the top bar: their order, one size, inside a narrow screen, and what Agenda and Commands open in both views, in headless Chrome.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}toolbar: ${m}`); if (!c) failed++; };
const errors = [];
for (const width of [320, 360, 390, 800]) {
  const page = await (await browser.newContext({ viewport: { width, height: 700 } })).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}/`);
  await page.waitForSelector('.tab.current');
  const boxes = await page.evaluate(() => [...document.querySelectorAll('#toolbar button')].map((b) => { const r = b.getBoundingClientRect(); return { name: b.getAttribute('aria-label'), x: r.x, right: r.right, w: r.width, h: r.height }; }));
  ok(boxes.map((b) => b.name).join() === 'Files,Save,Agenda,Commands,Find,View,Menu', `${width}: the order (${boxes.map((b) => b.name)})`);
  ok(boxes.every((b) => Math.abs(b.w - boxes[0].w) < 1 && b.h === 44 && b.w >= 40), `${width}: one size (${boxes[0].w} by ${boxes[0].h})`);
  ok(boxes.at(-1).right <= width - 9 && boxes.every((b, i) => !i || b.x > boxes[i - 1].right), `${width}: inside the screen, none over another`);
  const gaps = boxes.slice(1).map((b, i) => b.x - boxes[i].right);
  if (width < 440) ok(Math.max(...gaps) - Math.min(...gaps) < 1, `${width}: the same space between all of them`);
  if (width === 390) {
    const top = () => page.locator('#layer .sheet').last();
    for (const view of ['Emacs', 'Document']) {
      await page.click('#btn-view'); await top().getByRole('button', { name: new RegExp(`^${view}`) }).click();
      await page.click('#btn-agenda');
      await top().waitFor();
      ok(/^Agenda/.test(await top().innerText()) && (await top().innerText()).includes('TODO list'), `${view}: Agenda opens the menu of C-c a`);
      await top().locator('button.dismiss').click();
      await page.click('#btn-commands');
      await page.waitForTimeout(200);
      if (view === 'Emacs') ok(/M-x/.test(await page.evaluate(() => document.body.innerText)), 'Emacs: Commands asks for M-x');
      else ok(/^Commands/.test(await top().innerText()), 'Document: Commands opens the list');
      if (view === 'Emacs') await page.keyboard.press('Escape'); else await top().locator('button.dismiss').click();
      await page.waitForTimeout(200);
    }
  }
  await page.close();
}
ok(!errors.length, `no error in the page ${errors.join('; ')}`);
await close();
process.exit(failed ? 1 : 0);
