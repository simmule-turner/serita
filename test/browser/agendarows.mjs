// Agenda rows make no room for parts another row has: on a phone what stands before the title is a line above it, on a wide screen it is
// beside it; nothing overlaps or is cut, and a single time has no dots after it.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}agendarows: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 360, height: 800 } })).newPage();
page.on('pageerror', (e) => ok(false, `page error ${e.message}`));
const d = new Date(Date.now()); const p = (n) => String(n).padStart(2, '0'); const iso = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
const text = `#+CATEGORY: Household-projects
* TODO Write the quarterly report for the board
SCHEDULED: <${iso}>
* TODO Call the plumber about the kitchen sink
SCHEDULED: <${iso} 10:00-11:00>
* TODO Pay the electricity bill before the holidays and the end of the year :home:money:urgent:household:
DEADLINE: <${iso}>
* Events
:PROPERTIES:
:CATEGORY: Diary
:END:
%%(diary-date ${d.getMonth() + 1} ${d.getDate()} ${d.getFullYear()}) 15:49 Winter Solstice (EST)
`;
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
await page.evaluate((t) => new Promise((done) => { localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'org-agenda-files': '("local:ag.org")', 'org-agenda-span': "'day", 'diary-show-holidays-flag': 'nil' })); const q = indexedDB.open('serita-local', 1); q.onsuccess = () => { const x = q.result.transaction('files', 'readwrite'); x.objectStore('files').put({ text: t, version: 'v1' }, 'ag.org'); x.oncomplete = () => { q.result.close(); done(); }; }; }), text);
await page.reload(); await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet').last();
/** Every row: its texts and boxes. */
const rows = () => page.evaluate(() => [...document.querySelectorAll('.arow')].map((r) => { const box = (e) => { const b = e?.getBoundingClientRect(); return b && b.width ? { x: b.left, y: b.top, r: b.right, b: b.bottom } : null; }; return { title: r.querySelector('.atitle').textContent, parts: [...r.querySelectorAll('.acol')].map((e) => e.textContent), meta: box(r.querySelector('.ameta')), at: box(r.querySelector('.atitle')), tags: box(r.querySelector('.atags')), row: box(r), current: r.getAttribute('aria-current') }; }));
const apart = (a, b) => !a || !b || a.r <= b.x + 1 || b.r <= a.x + 1 || a.b <= b.y + 1 || b.b <= a.y + 1;
const check = async (where, above) => {
  const all = await rows(); const find = (t) => all.find((r) => r.title.includes(t));
  const sun = find('Solstice'), plumber = find('plumber'), report = find('quarterly'), bill = find('electricity');
  ok(all.length === 4 && [sun, plumber, report, bill].every(Boolean), `${where}: the four entries`);
  ok(sun.parts.join('|') === 'Diary|15:49' && report.parts.join('|') === 'Household-projects|Scheduled:' && plumber.parts.join('|') === 'Household-projects|10:00-11:00|Scheduled:', `${where}: each has only its own parts, the category whole (${sun.parts.join(' ')})`);
  ok(all.every((r) => (above ? r.meta.b <= r.at.y + 1 : r.meta.r <= r.at.x + 1)), `${where}: the title is ${above ? 'under' : 'beside'} them`);
  ok(all.every((r) => apart(r.meta, r.at) && apart(r.meta, r.tags) && apart(r.at, r.tags) && [r.meta, r.at, r.tags].every((b) => !b || b.r <= r.row.r + 1)), `${where}: nothing overlaps or runs off the row`);
  if (above) ok(all.every((r) => r.at.r - r.at.x > (r.row.r - r.row.x) * 0.85), `${where}: the title has the width of the screen`);
  ok(all.every((r) => r.current === null), `${where}: no row says it is the current one`);
};
await page.click('#btn-agenda'); await sheet.getByRole('button', { name: /^Week or day/ }).click(); await page.waitForSelector('.arow');
await check('phone', true);
await page.setViewportSize({ width: 1000, height: 800 }); await page.waitForTimeout(150);
await check('wide', false);
await page.setViewportSize({ width: 360, height: 800 });
await sheet.getByRole('button', { name: 'Calendar', exact: true }).click(); await page.waitForSelector('.sheet.calendar .arow');
ok((await rows()).every((r) => r.meta.b <= r.at.y + 1 && apart(r.meta, r.tags)), 'the Calendar\'s entries are laid out the same');
await close();
process.exit(failed ? 1 : 0);
