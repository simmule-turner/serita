// The heading title popup's three buttons: footnote, timer and timestamp type at the cursor (headless Chrome, a 360 pixel phone).
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}headnotes: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 360, height: 780 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet').last();
const btn = (name) => page.locator('.sheet').last().getByRole('button', { name, exact: true });
const field = () => page.locator('.sheet textarea');
const view = async (name) => { await page.click('#btn-view'); await btn(name).click(); };

await page.fill('#editor', '* TODO Plan the review :work:\nbody\n* Other\n');
await view('Outline');
await page.locator('.ol-head .title').first().click();
await btn('Edit title').click();
const fits = await page.evaluate(() => { const s = [...document.querySelectorAll('.sheet')].pop(); return [...s.querySelectorAll('button')].every((b) => { const r = b.getBoundingClientRect(); const o = s.getBoundingClientRect(); return r.left >= o.left && r.right <= o.right && r.width >= 40; }); });
ok(fits, 'every button of the popup fits the 360 pixel sheet');
const place = await page.evaluate(() => { const s = [...document.querySelectorAll('.sheet')].pop(); const i = [...s.querySelectorAll('.icons button')].map((b) => b.getBoundingClientRect()); const f = s.querySelector('textarea').getBoundingClientRect(); const hd = s.querySelector('h2').getBoundingClientRect(); return i.length === 3 && i[0].left - s.getBoundingClientRect().left < 30 && i[0].top >= hd.bottom && i[2].bottom <= f.top && i[0].left < i[1].left && i[1].left < i[2].left; });
ok(place, 'the buttons are in a left-aligned row between the title and the field');
ok((await btn('Insert footnote').count()) === 1 && (await btn('Insert timer').count()) === 1 && (await btn('Insert timestamp').count()) === 1, 'the popup has the three buttons');

await field().evaluate((e) => { e.focus(); e.setSelectionRange(4, 4); });
await btn('Insert footnote').click();
ok((await field().inputValue()) === 'Plan[fn:1] the review', 'the footnote button types the next free reference at the cursor');
await btn('Insert footnote').click();
ok((await field().inputValue()) === 'Plan[fn:1][fn:2] the review', 'a second tap takes the next number');
await btn('Insert timer').click();
ok(/^Plan\[fn:1\]\[fn:2\]0:00:0\d  the review$/.test(await field().inputValue()), 'the timer button types the timer value, starting the timer');
ok(/^Timer start time set to \d\d:\d\d:\d\d, current value is 0:00:0\d$/.test(await page.locator('#message').textContent()), 'the first timer tap says when the timer started and its value');
await btn('Insert timestamp').click();
ok((await page.locator('.sheet').last().textContent()).includes('Timestamp'), 'the timestamp button opens the date sheet');
await btn('Today').click();
await btn('Set').click();
ok(/<\d{4}-\d\d-\d\d \w{3}>/.test(await field().inputValue()), 'the chosen date is typed as an active timestamp');
await field().press('Enter');
const text = await page.evaluate(() => document.getElementById('editor').value);
ok(/^\* TODO Plan\[fn:1\]\[fn:2\]0:00:0\d <\d{4}-\d\d-\d\d \w{3}> the review +:work:\nbody\n/.test(text), 'the title is set with the three insertions, and the tags stay');
ok(/\n\* Footnotes\n\n\[fn:1\] \n\n\[fn:2\] \n|\n\* Footnotes\n\n\[fn:2\] \n\n\[fn:1\] \n/.test(text), 'the definitions of both notes were added under a Footnotes heading');

await page.locator('.ol-head .title').first().click();
await btn('Edit title').click();
await btn('Insert footnote').click();
ok((await field().inputValue()).includes('[fn:3]'), 'a later footnote takes the next number of the file');
await btn('Cancel').click();
const after = await page.evaluate(() => document.getElementById('editor').value);
ok(!after.includes('[fn:3]'), 'cancelling the popup adds no reference and no definition');
ok(errors.length === 0, `no page errors ${errors.join('|')}`);
await close();
process.exit(failed ? 1 : 0);
