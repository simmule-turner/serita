// org-toggle-checkbox on a heading checks every box of its entry together; again clears them; a selection does the same for its lines.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}boxes: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 393, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
await page.evaluate(() => localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'view.emacsKeys': 'true' })));
await page.reload(); await page.waitForSelector('.tab.current');
await page.fill('#editor', '* H\n- [ ] a\n- [X] b\n- [ ] c\n* Other\n- [ ] z\n');
await page.waitForTimeout(700);
await page.evaluate(() => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(1, 1); });
const press = async () => { await page.keyboard.press('Alt+x'); await page.keyboard.type('org-toggle-checkbox'); await page.keyboard.press('Enter'); await page.waitForTimeout(300); };
await press();
ok((await page.inputValue('#editor')) === '* H\n- [X] a\n- [X] b\n- [X] c\n* Other\n- [ ] z\n', 'on the heading every box of the entry is checked');
await press();
ok((await page.inputValue('#editor')) === '* H\n- [ ] a\n- [ ] b\n- [ ] c\n* Other\n- [ ] z\n', 'again, every box is cleared');
const t = await page.inputValue('#editor');
await page.evaluate((s) => { const e = document.getElementById('editor'); e.setSelectionRange(s.indexOf('- [ ] c'), s.indexOf('* Other') - 1); }, t);
await press();
ok((await page.inputValue('#editor')) === '* H\n- [ ] a\n- [ ] b\n- [X] c\n* Other\n- [ ] z\n', 'a selection changes only the items in it');
ok(errors.length === 0, `no page errors ${errors.join(' ')}`);
await close();
process.exit(failed ? 1 : 0);
