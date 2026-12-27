// God-mode goes on in a search and in the questions at the bottom: letters are Control keys, SPC turns literal mode on and off, and the pad stays when it was
// up, with a key for a space and C-g, in headless Chrome.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}godask: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 393, height: 800 }, hasTouch: true, godStays: true })).newPage();
page.setDefaultTimeout(6000);
page.on('pageerror', (e) => ok(false, `no page error: ${e.message}`));
await page.addInitScript(() => { if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'view.emacsKeys': 'true' })); });
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
const pad = page.locator('#godpad'); const row = page.locator('#findbar');
const keys = async (s) => { for (const k of s.split(' ')) { await page.keyboard.press({ SPC: 'Space', RET: 'Enter', DEL: 'Backspace' }[k] ?? k); await page.waitForTimeout(25); } };
const padKey = async (name) => { await pad.getByRole('button', { name, exact: true }).click(); await page.waitForTimeout(50); };
const text = () => page.inputValue('#editor'); const said = () => page.locator('#message').textContent();
const typed = () => row.locator('input').inputValue(); const at = () => page.evaluate(() => document.getElementById('editor').selectionStart);
const god = async (on) => { if (((await page.getAttribute('#godbtn', 'aria-pressed')) === 'true') !== on) { await page.click('#godbtn'); await page.waitForTimeout(50); } };
const load = async (t) => { await god(false); await page.fill('#editor', t); await page.evaluate(() => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(0, 0); }); await god(true); };

// SPC as a key of a sequence: the pad's space, or a tap on the card
await load('one two\nthree\n'); await page.evaluate(() => document.getElementById('editor').setSelectionRange(2, 2));
await keys('x r'); await padKey('Space'); ok((await row.textContent()).includes('Point to register'), 'x r and the pad\'s space is C-x r SPC'); await keys('q g Shift+> x r j q'); ok((await at()) === 2, `the register holds the place (${await at()})`);
await keys('x Shift+( f x Shift+) x k'); await padKey('Space'); ok(await row.isVisible() && /forward-char/.test(await row.textContent()), 'x k and the pad\'s space is C-x C-k SPC'); await padKey('Quit (C-g)');

// a search
await load('say foo and foo bar\nthen foo bar baz\n');
await keys('s'); ok(await row.isVisible() && await pad.isVisible(), 's starts a search and the pad stays');
await keys('SPC f o o'); ok((await typed()) === 'foo' && (await said()) === 'literal', `SPC, then letters are the text (${await typed()}, ${await said()})`);
await keys('SPC s'); ok((await typed()) === 'foo' && (await page.evaluate(() => document.getElementById('editor').value.slice(0, 1))) === 's', 'SPC again: s is C-s and is not typed');
await keys('RET'); ok((await at()) === 15 && !(await row.isVisible()) && await pad.isVisible(), `it went to the next match and RET ends it (${await at()})`);
await keys('g Shift+<') ; ok((await at()) === 0, 'god-mode goes on in the text');
await keys('s SPC f o o'); await padKey('Space'); await keys('b a r'); ok((await typed()) === 'foo bar', `the pad's space is part of the text and leaves literal mode on (${await typed()})`);
await keys('SPC DEL'); ok((await typed()) === 'foo ba', 'DEL takes the last step back');
await keys('f'); ok(!(await row.isVisible()), 'f, C-f, ends the search and moves');
await keys('g Shift+< s SPC f o o SPC w'); ok((await typed()) === 'foo and', `w, C-w, adds a word (${await typed()})`);
await keys('q SPC'); ok((await typed()) === 'foo and ', 'C-q SPC adds a space');
await keys('x'); ok(!(await row.isVisible()) && (await said()) === 'C-x-', 'x ends it and is the prefix'); await keys('x');
await keys('s SPC f o o SPC 2 s RET'); ok((await at()) === 28, `a number counts (${await at()})`);
await keys('g Shift+< s SPC f o o SPC ;'); ok(await row.isVisible() && (await typed()) === 'foo' && (await said()) === 'C-; is undefined', `a key that means nothing says so (${await said()})`);
await keys('g s'); ok(/M-s-/.test(await said()), `g s is M-s (${await said()})`); await keys('w'); ok((await row.locator('.prompt').textContent()).startsWith('Word'), 'and w after it searches whole words');
await padKey('Quit (C-g)'); ok(!(await row.isVisible()) && (await at()) === 0 && await pad.isVisible(), 'C-g on the pad cancels it');

// what an on-screen keyboard sends: text, not key presses
const soft = async (...cs) => { for (const c of cs) { await page.evaluate((c) => { const e = document.activeElement; if (e.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertText', data: c, bubbles: true, cancelable: true }))) { const p = e.selectionStart; e.setRangeText(c, p, e.selectionEnd, 'end'); e.dispatchEvent(new InputEvent('input', { inputType: 'insertText', data: c, bubbles: true })); } }, c); await page.waitForTimeout(25); } };
await soft('s'); await soft(' ', 'foo', ' '); ok((await typed()) === 'foo', 'an on-screen keyboard does the same, a whole word at a time too'); await soft('s'); ok((await typed()) === 'foo', 'and s is C-s');
// a character that is still being composed cannot be stopped
await page.evaluate(() => { const e = document.activeElement; e.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertCompositionText', data: 'w', bubbles: true, cancelable: false })); e.setRangeText('w', e.selectionStart, e.selectionEnd, 'end'); e.dispatchEvent(new InputEvent('input', { inputType: 'insertCompositionText', data: 'w', bubbles: true })); }); await page.waitForTimeout(40);
ok((await typed()) === 'foo bar', `a composed w is C-w (${await typed()})`); await padKey('Quit (C-g)');

// a question
await keys('g x'); ok(await row.isVisible() && await pad.isVisible(), 'g x asks for a command');
await keys('SPC g o t o x SPC'); ok((await typed()) === 'gotox', 'SPC, letters, SPC');
await keys('a d'); ok((await typed()) === 'otox', `a and d are C-a and C-d (${await typed()})`);
await keys('e DEL'); ok((await typed()) === 'oto', 'e is C-e'); await keys('u 2 b k'); ok((await typed()) === 'o', `u 2 b and k (${await typed()})`); await keys('y'); ok((await typed()) === 'oto', 'y puts it back');
await keys('x h'); ok(/Mark set/.test(await said()), `x h is C-x h (${await said()})`);
await padKey('Quit (C-g)'); ok(!(await row.isVisible()) && await pad.isVisible(), 'C-g on the pad cancels it');
await padKey('Switch buffer (C-x b)'); ok(await row.isVisible() && /buffer/i.test(await row.locator('.prompt').textContent()), 'the pad\'s C-x b asks'); await padKey('Quit (C-g)');

// one-key questions take the key itself
await load('foo foo foo foo\n'); await keys('g Shift+% SPC f o o RET SPC c a t RET');
ok(await pad.isVisible() && /^Query replacing/.test(await row.locator('.prompt').textContent()), 'query replace asks with the pad up');
await keys('y'); ok((await text()) === 'cat foo foo foo\n', 'y answers'); await keys('SPC'); ok((await text()) === 'cat cat foo foo\n', 'SPC too'); await padKey('Space'); ok((await text()) === 'cat cat cat foo\n', 'and the pad\'s space');
await padKey('Quit (C-g)'); ok(!(await row.isVisible()) && (await said()) === 'Quit' && (await text()) === 'cat cat cat foo\n', `C-g on the pad ends it (${await said()})`);
// the pad is not over the question
await keys('s'); await page.waitForTimeout(80); const box = async (s) => page.locator(s).boundingBox(); const p = await box('#godpad'); const f = await box('#findbar'); ok(p.y + p.height <= f.y + 1, `the pad stays above the question (${Math.round(p.y + p.height)}, ${Math.round(f.y)})`); await padKey('Quit (C-g)');
// the text
await load('ab\n'); await padKey('Space'); ok((await text()) === ' ab\n', 'the pad\'s space types a space in the text'); await keys('d'); ok((await text()) === ' b\n', 'and god-mode goes on');
// only when it was up
await god(false); await page.keyboard.press('Control+s'); await page.waitForTimeout(60); ok(!(await pad.isVisible()), 'without god-mode no pad comes up'); await page.keyboard.type('b x'); ok((await typed()) === 'b x', 'and what is typed is the text'); await page.keyboard.press('Escape');

// how solid the pad is
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('serita.settings')); s['view.mode'] = 'text'; localStorage.setItem('serita.settings', JSON.stringify(s)); });
await page.click('#btn-menu'); const sheet = page.locator('.sheet').last(); await sheet.getByRole('button', { name: 'Settings', exact: true }).click(); await page.waitForTimeout(80); await page.locator('.sheet').last().getByRole('button', { name: /^Appearance/ }).click(); await page.waitForTimeout(80);
const less = () => page.locator('.sheet').last().getByRole('button', { name: 'Pad opacity smaller' }); for (let i = 0; i < 8; i++) { await less().click(); await page.waitForTimeout(30); }
ok(await page.evaluate(() => document.documentElement.style.getPropertyValue('--pad') === '0.4' && getComputedStyle(document.querySelector('#godpad .shapes')).opacity === '0.4'), 'Pad opacity stops at 40%');
await less().scrollIntoViewIfNeeded(); if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/opacity.png` });
await close(); process.exit(failed ? 1 : 0);
