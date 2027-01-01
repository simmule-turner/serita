// A heading in the Document view: its arrow, TODO state, tags and grip are on the first line, the title goes around the tags and the row grows down,
// with many tags, a very long tag, a very long word, a link in the title, a deep heading on a narrow phone, and small and large text.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const check = (what, got, want) => { const good = JSON.stringify(got) === JSON.stringify(want); if (!good) failed++; console.log(`${good ? 'ok    ' : 'FAIL  '}taglayout: ${what}${good ? '' : ` ${JSON.stringify(got)} for ${JSON.stringify(want)}`}`); };
const errors = [];
const DOC = `* Plain
* Groceries :home:
* TODO Book the museum early, before the spring holidays :travel:rome:
* TODO Six tags with a title that is long too, so both need room :travel:rome:family:spring:booking:urgent:
* Pack :travel:rome:family:spring:booking:urgent:
* One tag that is very long :a_single_tag_that_never_seems_to_end_at_all:
* Donaudampfschifffahrtsgesellschaft :travel:rome:
* See the [[https://example.com][opening hours]] of the museum and all of its many rooms :travel:rome:
** Two
*** Three
**** Four
***** Five
****** TODO Deep down, with a title that wraps :travel:rome:
****** TODO Short :rome:
`;
const open = async (width, fs) => {
  const page = await (await browser.newContext({ viewport: { width, height: 1500 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })).newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}/`);
  await page.waitForSelector('.tab.current');
  await page.fill('#editor', DOC);
  await page.evaluate(() => document.activeElement.blur());
  await page.click('#btn-view'); await page.locator('.sheet').getByRole('button', { name: /^Document/ }).click();
  await page.waitForTimeout(200);
  if (fs) await page.evaluate((v) => document.documentElement.style.setProperty('--fs', `${v}px`), fs);
  await page.waitForTimeout(80);
  return page;
};
const look = (page) => page.evaluate(() => [...document.querySelectorAll('.ol-head')].map((r) => {
  const box = (e) => e.getBoundingClientRect(); const mid = (b) => (b.top + b.bottom) / 2;
  const me = box(r); const grip = box(r.querySelector('.grip > span:last-child'));
  const range = document.createRange(); range.selectNodeContents(r.querySelector('.title'));
  const lines = [...range.getClientRects()].filter((b) => b.width > 0);
  const tags = [...r.querySelectorAll('.tag')].map(box);
  const hit = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
  const first = mid(lines[0]); const st = r.querySelector('.st');
  return { name: r.querySelector('.title').textContent.slice(0, 12), height: Math.round(me.height),
    level: [box(r.querySelector('.chev')), ...(st ? [box(st)] : []), grip].every((b) => Math.abs(mid(b) - first) <= 2.5),
    beside: tags.length ? Math.abs(mid(tags[0]) - first) <= (tags[0].height > 40 ? 20 : 2.5) : null,
    gap: tags.length ? Math.round((box(r.querySelector('.grip')).left + 8 - Math.max(...tags.map((t) => t.right))) * 10) / 10 : null,
    clash: tags.some((t, i) => lines.some((l) => hit(t, l)) || tags.slice(i + 1).some((u) => hit(t, u))),
    inside: [...tags, ...lines].every((b) => b.top >= me.top && b.bottom <= me.bottom - 2 && b.right <= grip.left && b.left >= me.left),
    under: lines.length > 1 && tags.length > 0 && Math.max(...lines.map((l) => l.right)) > Math.min(...tags.map((t) => t.left)) };
}));
const phone = await open(393);
const at = await look(phone);
if (process.env.SHOT) await phone.screenshot({ path: process.env.SHOT });
check('the arrow, TODO state and grip are level with the first line', at.filter((r) => !r.level).map((r) => r.name), []);
check('and so are the tags, where there is room to share', at.slice(0, 8).filter((r) => r.beside === false).map((r) => r.name), []);
check('the tags end 8 pixels before the grip', [...new Set(at.map((r) => r.gap).filter((g) => g !== null))], [8]);
check('the title goes on under the tags over the whole width', at[2].under, true);
check('a heading of one line is as high with tags as without', at[1].height, at[0].height);
for (const [what, page] of [['on a phone', phone], ['360 pixels wide', await open(360)], ['with large text', await open(393, 26)], ['with small text', await open(393, 9)], ['on a tablet', await open(900)]]) {
  const rows = await look(page);
  check(`${what} nothing overlaps or leaves its row`, rows.filter((r) => r.clash || !r.inside).map((r) => r.name), []);
}
// The title, or the TODO state before it, begins where the lines under the heading do, whatever the font and its size.
{
  const page = await open(393);
  await page.locator('#btn-view').click(); await page.locator('.sheet').getByRole('button', { name: /^Emacs/ }).first().click();
  await page.fill('#editor', '* One\nbody\n** DONE Two\nSCHEDULED: <2027-01-01 Fri>\n*** Three\nbody\n');
  await page.locator('#btn-view').click(); await page.locator('.sheet').getByRole('button', { name: /^Document/ }).first().click();
  for (const [font, size] of [['monospace', 15], ['sans-serif', 16], ['serif', 26], ['monospace', 9]]) {
    const edges = await page.evaluate(([f, s]) => {
      const root = document.documentElement.style; root.setProperty('--ff', f); root.setProperty('--fs', `${s}px`);
      const left = (e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().left; };
      const lines = [...document.querySelectorAll('.ol-line')].filter((e) => e.textContent.trim());
      return [...document.querySelectorAll('.ol-head')].map((h, i) => { const st = h.querySelector('.st'); return Math.round(Math.abs((st ? st.getBoundingClientRect().left : left(h.querySelector('.title'))) - left(lines[i]))); });
    }, [font, size]);
    check(`${font} at ${size}px: a heading and the line under it begin at the same place`, edges, [0, 0, 0]);
  }
  await page.close();
}
const narrow = await look(await open(360));
check('a deep heading has its tags under the title, and a short one beside it', [narrow.at(-2).beside, narrow.at(-1).beside], [false, true]);
const s = phone.locator('.sheet');
await phone.locator('.ol-head').nth(1).locator('.title').tap();
check('a tap on the title opens its sheet', await s.locator('h2').textContent(), 'Groceries');
await phone.keyboard.press('Escape');
await phone.locator('.ol-head').nth(1).locator('.title').focus(); await phone.keyboard.press('Enter');
await phone.waitForTimeout(100);
check('and so does RET on it', await s.locator('h2').textContent(), 'Groceries');
check('no errors in the page', errors, []);
await close();
process.exit(failed ? 1 : 0);
