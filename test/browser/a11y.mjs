// What a keyboard or a screen reader needs, in headless Chrome: Tab stays in the top sheet, a sheet takes and gives back the focus, every
// control has a name, and the text on the main screens has a contrast of 4.5:1 or more in both themes.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}a11y: ${m}`); if (!c) failed++; };
const day = new Date(); const iso = (n) => { const d = new Date(day.getFullYear(), day.getMonth(), day.getDate() + n, 12); return d.toISOString().slice(0, 10); };
const text = `#+TITLE: Doc\n* TODO Task :work:\nSCHEDULED: <${iso(0)}>\n** TODO Child\n* DONE Finished\nCLOSED: [${iso(-1)}]\n* TODO Late\nDEADLINE: <${iso(-3)}>\nText with [[https://orgmode.org][a link]], ~code~ and /slant/.\n- [ ] box\n| a | b |\n|---+---|\n| 1 | 2 |\n`;

for (const theme of ['light', 'dark']) {
  const page = await (await browser.newContext({ viewport: { width: 393, height: 800 } })).newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => ok(false, `page error ${e.message}`));
  await page.addInitScript((t) => { if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify({ 'view.theme': t, 'view.mode': 'text', 'org-agenda-files': '("a.org")', 'org-enforce-todo-dependencies': 't' })); }, theme);
  await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
  const top = () => page.locator('.sheet').last();
  const btn = (n) => top().getByRole('button', { name: n });

  /** The texts on the screen whose contrast is too low, and the controls without a name. Disabled controls are exempt. */
  const look = (where) => page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    const over = (colors) => { canvas.fillStyle = '#fff'; canvas.fillRect(0, 0, 1, 1); for (const c of colors) { canvas.fillStyle = c; canvas.fillRect(0, 0, 1, 1); } return [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3); };
    const light = (c) => { const [r, g, b] = c.map((x) => { const v = x / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const root = [...document.querySelectorAll('#layer .sheet')].pop() ?? document.body;
    const low = [];
    for (const el of root.querySelectorAll('*')) {
      if (![...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || el.closest('button:disabled, svg, option, script, style, [aria-hidden="true"]')) continue;
      const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
      if (!r.width || !r.height || s.visibility !== 'visible' || r.top > innerHeight || r.bottom < 0) continue;
      const hit = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, r.top + r.height / 2));
      if (!hit || !(el.contains(hit) || hit.contains(el))) continue;
      const chain = []; let fade = 1;
      for (let x = el; x; x = x.parentElement) { const c = getComputedStyle(x); if (!x.classList.contains('sign')) chain.unshift(c.backgroundColor); fade *= Number(c.opacity); } // the background of a sign is its shape, in the color of the text
      const back = over(chain); const front = over([...chain, s.color]).map((v, i) => v * fade + back[i] * (1 - fade));
      const [a, b] = [light(front), light(back)].sort((p, q) => q - p);
      const ratio = (a + 0.05) / (b + 0.05);
      if (ratio < 4.5) low.push(`${el.tagName.toLowerCase()}.${el.className} "${el.textContent.trim().slice(0, 30)}" ${ratio.toFixed(2)}`);
    }
    const nameless = [...root.querySelectorAll('button, a[href], input, textarea, select')].filter((x) => x.getClientRects().length && !x.closest('[aria-hidden="true"]') && getComputedStyle(x).visibility === 'visible')
      .filter((x) => !(x.getAttribute('aria-label') || x.getAttribute('title') || x.labels?.length || (/BUTTON|A/.test(x.tagName) && /[\p{L}\p{N}]/u.test(x.textContent)))).map((x) => x.outerHTML.slice(0, 90));
    return { low: [...new Set(low)], nameless: [...new Set(nameless)] };
  }).then(({ low, nameless }) => {
    ok(low.length === 0, `${theme}, ${where}: the text can be read ${low.slice(0, 8).join('; ')}`);
    ok(nameless.length === 0, `${theme}, ${where}: every control has a name ${nameless.slice(0, 6).join('; ')}`);
  });

  await page.click('#btn-view').catch(() => {}); await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  await page.fill('#editor', text);
  await page.click('#btn-files'); await btn('Save as').click(); await top().getByLabel('File name').fill('a.org'); await btn(/^Save$/).click(); await page.waitForTimeout(500);
  await page.waitForTimeout(700);
  await look('the Emacs view');
  await page.click('#btn-view'); await btn(/^Document/).click(); await page.waitForTimeout(400);
  await look('the Document view');

  await page.focus('#btn-menu'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  ok(await page.evaluate(() => !!document.activeElement.closest('.sheet')), `${theme}: a sheet takes the focus`);
  await look('Menu');
  let outside = 0;
  const count = await top().locator('button').count();
  for (let i = 0; i < count + 3; i++) { await page.keyboard.press('Tab'); if (!(await page.evaluate(() => !!document.activeElement.closest('.sheet')))) outside++; }
  await page.keyboard.press('Shift+Tab');
  ok(outside === 0 && await page.evaluate(() => !!document.activeElement.closest('.sheet')), `${theme}: Tab goes round inside the sheet`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  ok(await page.evaluate(() => document.activeElement.id) === 'btn-menu', `${theme}: the button that opened the sheet has the focus again`);

  await page.click('#btn-menu'); await btn('Settings').click(); await page.waitForTimeout(200); await look('Settings');
  await btn(/\d+ settings/).click(); await page.waitForTimeout(200); await look('Settings, Emacs');
  await page.reload(); await page.waitForSelector('.tab.current');
  await page.click('#btn-files'); await page.waitForTimeout(200); await look('Files'); await page.keyboard.press('Escape');
  await page.click('#btn-view'); await btn(/^Agenda/).click(); await page.waitForSelector('.sheet.agenda .arow');
  ok(await page.locator('.arow.blocked').count() > 0, `${theme}: a blocked entry shows`);
  await look('Agenda');
  await btn('Calendar').click(); await page.waitForSelector('.sheet.calendar'); await page.waitForTimeout(200); await look('Calendar');
  await page.context().close();
}
await close();
process.exit(failed ? 1 : 0);
