// Lists from the keys, in headless Chrome. The text results are what Emacs gave (conformance cases li-*).
import { start, godKeys } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}lists: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 393, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const btn = (n) => sheet.getByRole('button', { name: n, exact: true });
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click(); await btn(/Emacs keys/).click(); await btn('On').click(); await btn('Save').click(); await btn('‹ Settings').click(); await btn('Dismiss').click();
const at = async (text, line, col = 0) => {
  await page.fill('#editor', text);
  await page.evaluate(([l, c]) => { const e = document.getElementById('editor'); const o = e.value.split('\n').slice(0, l - 1).reduce((n, s) => n + s.length + 1, 0) + c; e.focus(); e.setSelectionRange(o, o); }, [line, col]);
};
const text = () => page.inputValue('#editor');
const cursor = () => page.evaluate(() => document.getElementById('editor').selectionStart);
const { ctrl, meta, plain } = godKeys(page);

// M-RET at the end of an item (li-mret-end), and in a numbered list (li-mret-ord)
await at('* H\n- one\n- two\n- three\n', 3, 5);
await meta('Enter');
ok((await text()) === '* H\n- one\n- two\n- \n- three\n' && (await cursor()) === '* H\n- one\n- two\n- '.length, 'M-RET adds an item below');
await at('* H\n1. one\n2. two\n3. three\n', 3, 6);
await meta('Enter');
ok((await text()) === '* H\n1. one\n2. two\n3. \n4. three\n', 'M-RET in a numbered list renumbers');

// M-S-RET adds a checkbox (li-msret)
await at('* H\n- one\n- two\n', 2, 5);
await page.keyboard.press('Alt+Shift+Enter');
ok((await text()) === '* H\n- one\n- [ ] \n- two\n', 'M-S-RET adds an item with a checkbox');

// C-c - cycles the bullet (li-cminus-1, li-cminus-2) and makes an item of text (li-cminus-text)
await at('* H\n- one\n- two\n- three\n', 2, 3);
await ctrl('c'); await plain('-');
ok((await text()) === '* H\n+ one\n+ two\n+ three\n', 'C-c - changes the bullet of the whole list');
await ctrl('c'); await plain('-');
ok((await text()) === '* H\n1. one\n2. two\n3. three\n', 'again it numbers the list');
await at('* H\nplain text\n', 2, 3);
await ctrl('c'); await plain('-');
ok((await text()) === '* H\n- plain text\n', 'C-c - on text makes an item');

// C-c * on an item (li-heading), C-c C-c on a numbered list renumbers (li-cc-ord)
await at('* H\n- one\n- two\n', 2, 3);
await ctrl('c'); await plain('*');
ok((await text()) === '* H\n** one\n- two\n', 'C-c * turns an item into a heading');
await at('* H\n1. a\n5. b\n9. c\n', 2, 3);
await ctrl('c'); await ctrl('c');
ok((await text()) === '* H\n1. a\n2. b\n3. c\n', 'C-c C-c renumbers');

// C-c ^ sorts (li-sort-a); a key in the sheet picks how
await at('* H\n- pear\n- apple\n- fig\n', 2, 3);
await ctrl('c'); await plain('^');
await page.locator('.sheet').getByRole('button', { name: 'Alphabetically', exact: true }).click();
ok((await text()) === '* H\n- apple\n- fig\n- pear\n', 'C-c ^ sorts the list');

// S-RIGHT on a bullet cycles it, like C-c - (li-sright)
await at('* H\n- one\n- two\n', 2, 0);
await page.keyboard.press('Shift+ArrowRight');
ok((await text()) === '* H\n+ one\n+ two\n', 'S-RIGHT on a bullet changes the bullet of the list');
await at('* H\n- one\n- two\n', 2, 4);
await page.keyboard.press('Shift+ArrowRight');
ok((await text()) === '* H\n+ one\n+ two\n', 'S-RIGHT in the text of an item changes the bullet too (li3-sarrow-text)');

// S-RIGHT with the cursor in the indent of a nested item changes the bullet and selects nothing (the outline.org example)
await at('* H\n- one\n    - A child item\n    - Another child\n', 3, 2);
await page.keyboard.press('Shift+ArrowRight');
ok((await text()) === '* H\n- one\n    + A child item\n    + Another child\n' && (await page.evaluate(() => { const e = document.getElementById('editor'); return e.selectionStart === e.selectionEnd; })), 'S-RIGHT in the indent of a nested item changes its bullet and does not select');

// S-right on the nested item
await at('* H\n- one\n    - A child item\n    - Another child\n', 3, 0);
await page.keyboard.press('Shift+ArrowRight');
ok((await text()) === '* H\n- one\n    + A child item\n    + Another child\n' && (await page.evaluate(() => { const e = document.getElementById('editor'); return e.selectionStart === e.selectionEnd; })), 'Shift and → change the bullet of a nested item and do not select');

// C-2 C-c - picks the kind of bullet, typed in god-mode as on a phone
await at('* H\n- one\n- two\n', 2, 3);
const bar = () => page.locator('#godbar').textContent();
await ctrl('2');
const echo1 = (await bar()).trim();
await ctrl('c');
const echo2 = (await bar()).trim();
await page.keyboard.press('-');
await page.keyboard.press('Escape');
ok(/C-2/.test(echo1) && echo2 === 'God-mode · C-c-', `the god-mode line names C-2 and then waits after C-c (${echo1} / ${echo2})`);
ok((await text()) === '* H\n1. one\n2. two\n', 'C-2 C-c - typed in god-mode picks the bullet');

// C-2 C-c - several times in a row
await at('* H\n- one\n- two\n', 2, 3);
for (const d of ['1', '2', '2', '2']) { await ctrl(d); await ctrl('c'); await plain('-'); }
ok((await text()).split('\n')[1] === '1. one', 'C-2 C-c - several times in a row picks the same bullet each time');

// Bold over two lines shows its closing marker once in the Outline view
await at('* H\nsome *bold\ntext* end\n', 1);
await page.click('#btn-view'); await sheet.getByRole('button', { name: 'Outline', exact: true }).click();
ok((await page.locator('#outline .ol-line').allTextContents()).includes('text* end'), 'the closing marker of multi-line bold is printed once');
ok(errors.length === 0, 'no page errors');
await close();
process.exit(failed ? 1 : 0);
