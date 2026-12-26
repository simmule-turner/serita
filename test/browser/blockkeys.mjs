// The agenda keys inside custom commands with several blocks: a key acts on the block of the highlighted entry, the modes on every agenda block, and what shows
// afterwards are the entries and dates Emacs 30.1 showed (conformance 0.1.263), in headless Chrome.
import { readFileSync } from 'node:fs';
import { start } from './harness.mjs';

const fx = JSON.parse(readFileSync(new URL('../fixtures/block-keys.json', import.meta.url), 'utf8'));
const { base, browser, close } = await start();
const NAMES = { RET: 'Enter', SPC: ' ', TAB: 'Tab' };
let failed = 0;
const ctx = await browser.newContext({ viewport: { width: 1000, height: 900 }, timezoneId: 'America/New_York' });
await ctx.addInitScript(([now, commands]) => {
  const Real = Date; const skew = now * 1000 - Real.now();
  window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + skew); } static now() { return Real.now() + skew; } };
  localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'view.emacsKeys': 'true', 'org-agenda-files': '("local:f.org" "local:g.org")', 'diary-show-holidays-flag': 'nil', 'org-agenda-use-time-grid': 'nil', 'org-agenda-span': '10', 'org-agenda-start-on-weekday': 'nil', 'org-agenda-custom-commands': commands }));
}, [fx.now, fx.commands]);

async function one(c) {
  const page = await ctx.newPage(); page.setDefaultTimeout(5000);
  try {
    await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
    await page.evaluate((files) => new Promise((ok) => { const q = indexedDB.open('serita-local', 1); q.onsuccess = () => { const t = q.result.transaction('files', 'readwrite'); for (const [name, text] of Object.entries(files)) t.objectStore('files').put({ text, version: 'v1' }, name); t.oncomplete = () => { q.result.close(); ok(); }; }; }), fx.files);
    await page.click('#editor'); await page.keyboard.press('Escape'); for (const k of ['c', ' ', 'a', c.view]) await page.keyboard.press(k);
    await page.waitForSelector('.abody'); await page.waitForTimeout(120);
    const state = () => page.evaluate(() => ({
      rows: [...document.querySelectorAll('.arow')].map((x) => x.innerText.replace(/\s+/g, ' ').trim()), at: [...document.querySelectorAll('.arow')].findIndex((x) => x.classList.contains('current')),
      dates: [...document.querySelectorAll('.aday')].map((x) => x.textContent.replace(/\s+/g, ' ').trim()).filter((x) => /^(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day \d/.test(x)), message: document.getElementById('message').textContent,
      asks: !!document.querySelector('#findbar:not([hidden]) .prompt') || document.querySelectorAll('#layer .sheet').length > 1 }));
    for (let i = 0; i < 40; i++) { const { at } = await state(); if (at === c.row) break; await page.keyboard.press(at < c.row ? 'n' : 'p'); await page.waitForTimeout(10); }
    const answers = [...c.answers]; const keys = c.keys.split(' ');
    for (const k of keys) {
      await page.keyboard.press(k.replace(/^C-/, 'Control+').replace(/^SPC$/, ' ')); await page.waitForTimeout(50);
      while (answers.length && (await state()).asks) { for (const w of answers.shift().split(' ')) await (NAMES[w] ? page.keyboard.press(NAMES[w]) : page.keyboard.type(w)); await page.waitForTimeout(100); }
    }
    await page.waitForTimeout(100);
    const s = await state();
    const wrong = ['rows', 'dates'].filter((k) => JSON.stringify(s[k]) !== JSON.stringify(c[k])).concat(c.message !== undefined && s.message !== c.message ? ['message'] : []);
    if (wrong.length) failed++;
    console.log(`${wrong.length ? 'FAIL  ' : 'ok    '}blockkeys: ${c.id} ${c.keys} at row ${c.row} of ${c.view}${wrong.map((k) => ` | ${k}: ${JSON.stringify(s[k])}, not ${JSON.stringify(c[k])}`).join('')}`);
  } finally { await page.close(); }
}
const queue = [...fx.cases];
await Promise.all([1, 2].map(async () => { while (queue.length) await one(queue.shift()); }));
await close(); process.exit(failed ? 1 : 0);
