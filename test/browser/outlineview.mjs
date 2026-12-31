// The Document view draws a document: real checkboxes and radio buttons, bullets, chips, bars and lines. The file keeps its characters, which the Emacs view shows.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}outlineview: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 900 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
await page.evaluate(() => localStorage.setItem('serita.settings', JSON.stringify({ })));
await page.reload();
await page.waitForSelector('.tab.current');
const view = async (name) => { if (await page.locator('#editor').isVisible() === (name === 'Emacs')) return; await page.click('#btn-view'); await page.locator('.sheet').getByRole('button', { name, exact: true }).click(); await page.waitForTimeout(120); };
const DOC = `* TODO [#A] Trip [1/2] :a:b:
DEADLINE: <2027-01-08 Fri>
- [X] train [0/2]
  - [ ] seat
  - [ ] meal
- [ ] box X
  more text
- Water :: one liter
1. first
-----
#+begin_quote
quoted
#+end_quote
* Seat
#+ATTR_ORG: :radio t
- [ ] Aisle
- [X] Window
- [ ] Middle

- [ ] other
`;
await view('Emacs');
await page.fill('#editor', DOC);
await view('Document');
const o = page.locator('#outline');
const row = (t) => o.locator('.ol-line', { hasText: t }).first();
const value = async () => { await view('Emacs'); const v = await page.inputValue('#editor'); await view('Document'); return v; };

ok(await o.locator('input[type=checkbox]').count() === 4 && await o.locator('input[type=radio]').count() === 4, 'checkboxes, and radio buttons in the list marked :radio t');
ok(!/\[[ X-]\]|begin_quote|ATTR_ORG|-----/.test(await o.innerText()), 'none of the characters that stand for them show');
ok(await row('Water').locator('.bullet').innerText() === '•' && await row('first').locator('.bullet').innerText() === '1.', 'a dash is a bullet and a number stays');
ok(await o.locator('hr').count() === 1 && await o.locator('.quote', { hasText: 'quoted' }).count() === 1, 'a rule and a quote');
ok(await o.locator('.ol-head .pri').innerText() === 'A' && (await o.locator('.ol-head .tag').allInnerTexts()).join('|') === 'a|b' && (await o.locator('.ol-head .cookie').innerText()).trim() === '1/2', 'priority, tags and cookie');
ok(await o.locator('.date').innerText() === '<2027-01-08 Fri>', 'a date keeps its Org form');
const x = async (l) => Math.round((await l.boundingBox()).x);
ok(await x(row('box X').locator('.itext')) === await o.locator('.ol-line.cont').first().evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return Math.round(r.getBoundingClientRect().x); }), 'the next line of an item stands under its text');
ok(await x(row('seat').locator('.box')) > await x(row('train').locator('.box')), 'a deeper item stands further in');

// a tap changes the file, and the boxes above follow
await row('seat').locator('.box').click();
await page.waitForTimeout(80);
ok(await row('train').locator('.box').evaluate((e) => e.indeterminate) && await row('seat').locator('.box').isChecked(), 'a parent with some of its boxes checked shows a dash');
ok(await page.evaluate(() => document.activeElement?.type !== 'checkbox'), 'a tapped box does not take the focus');
ok(/- \[-\] train \[1\/2\]\n {2}- \[X\] seat/.test(await value()), 'and the file says so');
await row('Middle').locator('.box').click();
await page.waitForTimeout(80);
ok((await value()).includes('- [ ] Aisle\n- [ ] Window\n- [X] Middle\n\n- [ ] other'), 'a radio button takes the mark from the others of its list');
await view('Emacs');
await page.evaluate(() => { const p = editor.value.indexOf('Aisle') + 2; editor.focus(); editor.setSelectionRange(p, p); });
await page.keyboard.press('Alt+x'); await page.keyboard.type('org-ctrl-c-ctrl-c'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
const after = await page.inputValue('#editor');
ok(after.includes('- [X] Aisle\n- [ ] Window\n- [ ] Middle'), 'C-c C-c in the Emacs view does the same');
await view('Document');

// a search finds the letter in the text and not the one in the box
await page.click('#btn-find');
await page.keyboard.type('box X');
await page.waitForTimeout(100);
ok(await row('more text').count() === 1 && await o.locator('mark.find').innerText() === 'box X', 'a search marks the words in the row');
await page.locator('#findbar').getByRole('button', { name: 'Cancel search' }).click();

// links have a color in both views, and underlined text keeps that of the text
await view('Emacs');
await page.fill('#editor', '* H\nSee [[https://example.com][page]] and _this_.\n');
await page.waitForTimeout(80);
const color = (sel) => page.locator(sel).first().evaluate((e) => getComputedStyle(e).color);
ok(await color('#hl .e-link') === 'rgb(58, 95, 205)' && await color('#hl .e-u:not(.e-link)') === 'rgb(28, 28, 26)', 'Emacs view: a link has its color in Emacs, underlined text that of the text');
await view('Document');
ok(await color('#outline .ol-link') === 'rgb(26, 95, 180)' && await color('#outline u') === 'rgb(28, 28, 26)' && await color('#outline .title') === 'rgb(28, 28, 26)', 'Document view: a link has the link color, underlined text and a heading has the text color');
// an ordered list shows the numbers it will have, and the file keeps those it has
await view('Emacs');
const NUMBERS = '1. one\n1. two\n   1. in two\n   1. also\n1. three\n\n\n1. another list\n';
await page.fill('#editor', NUMBERS);
await view('Document');
ok((await o.locator('.bullet').allInnerTexts()).join(' ') === '1. 2. 1. 2. 3. 1.', 'a list typed as 1. 1. 1. shows as 1. 2. 3.');
ok(await value() === NUMBERS, 'and the file is as it was');
await row('three').click(); await page.locator('.sheet').getByRole('button', { name: 'Repair numbers' }).click(); await page.waitForTimeout(120);
ok((await value()).startsWith('1. one\n2. two\n   1. in two\n   2. also\n3. three\n'), 'Repair numbers writes them');
ok(errors.length === 0, `no page errors ${errors.join(' ')}`);
await close();
process.exit(failed ? 1 : 0);
