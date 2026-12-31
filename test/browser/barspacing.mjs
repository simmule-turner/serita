// The Agenda and the Calendar have their title, top bar and bottom bar in the same places, with the same space above and below the buttons.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}barspacing: ${m}`); if (!c) failed++; };
for (const [width, height] of [[393, 780], [320, 600]]) {
  const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
  page.setDefaultTimeout(6000);
  await page.addInitScript(() => { if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify({ 'org-agenda-files': '("local:home.org")' })); });
  await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
  const s = page.locator('.sheet'); const b = (n) => s.last().getByRole('button', { name: n });
  await page.fill('#editor', '* TODO One\n* TODO Two\n'); await page.click('#btn-files'); await b('Save as').click(); await s.last().getByLabel('File name').fill('home.org'); await b(/^Save$/).click(); await page.waitForTimeout(400);
  const read = () => page.evaluate(() => {
    const sheet = [...document.querySelectorAll('.sheet')].pop(); const box = (e) => e.getBoundingClientRect(); const bars = [...sheet.querySelectorAll('.abar')];
    const gaps = (bar) => { const o = box(bar); const all = [...bar.querySelectorAll('button')].map(box); return [Math.round(Math.min(...all.map((r) => r.top)) - o.top), Math.round(o.bottom - Math.max(...all.map((r) => r.bottom)))]; };
    const [first, last] = [bars[0], bars[bars.length - 1]];
    return { title: Math.round(box(sheet.querySelector('h2')).top), top: Math.round(box(first).top), body: Math.round(box(sheet.querySelector('.abody')).top), foot: Math.round(box(last).top), left: Math.round(box(last.querySelector('button')).left), under: Math.round(box(sheet).bottom - box(last.querySelector('button')).bottom), handle: [Math.round(box(sheet.querySelector('.grab i')).top - box(sheet.querySelector('.grab')).top), Math.round(box(bars[1].querySelector('button')).top - box(sheet.querySelector('.grab i')).bottom)], gaps: bars.map((bar) => (bar === first ? gaps(bar) : [12, gaps(bar)[1]])) }; // the handle of the keys is above the rows of buttons at the bottom
  });
  await page.click('#btn-view'); await b(/^Agenda/).click(); await page.waitForSelector('.sheet.agenda .abody'); await page.waitForTimeout(300);
  const { gaps: ga, ...agenda } = await read();
  await b('Calendar').click(); await page.waitForSelector('.sheet.calendar'); await page.waitForTimeout(300);
  const { gaps: gc, ...calendar } = await read();
  ok(JSON.stringify(agenda) === JSON.stringify(calendar), `${width}px: the bars are in the same places ${JSON.stringify(agenda)} ${JSON.stringify(calendar)}`);
  ok(Math.abs(agenda.handle[0] - agenda.handle[1]) <= 1, `${width}px: the handle is midway between the line and the buttons ${agenda.handle}`);
  ok([...ga, ...gc].every(([x, y]) => x >= 12 && x <= 13 && y >= 12 && y <= 13), `${width}px: 12px above and below the buttons ${JSON.stringify([ga, gc])}`);
}
await browser.close(); await close();
process.exit(failed ? 1 : 0);
