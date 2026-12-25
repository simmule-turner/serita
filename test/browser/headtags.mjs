// Tags stay lined up while a heading is typed; a word being composed by a keyboard is left alone until the cursor leaves the line. C-x h and C-x C-x in a prompt.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (good, what, got = '') => { if (!good) failed++; console.log(`${good ? 'ok    ' : 'FAIL  '}headtags: ${what}${good ? '' : ` ${JSON.stringify(got)}`}`); };
const page = await (await browser.newContext({ viewport: { width: 1000, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => { if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'view.emacsKeys': 'true' })); });
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const line = (title) => `* ${title}${' '.repeat(77 - 2 - title.length - 5)}:tag:`;
const put = (t, p) => page.evaluate(([x, q]) => { const e = document.getElementById('editor'); e.value = x; e.dispatchEvent(new Event('input')); e.focus(); e.setSelectionRange(q, q); }, [t, p]);
const got = () => page.evaluate(() => { const e = document.getElementById('editor'); return { text: e.value, at: e.selectionStart }; });

await put(`${line('One')}\nbody\n`, 5);
await page.keyboard.type(' two', { delay: 20 });
let g = await got();
ok(g.text === `${line('One two')}\nbody\n` && g.at === 9, 'typed letters keep the tags at column 77', g);

const cdp = await page.context().newCDPSession(page);
await put(`${line('One')}\nbody\n`, 5);
await cdp.send('Input.imeSetComposition', { text: 'x', selectionStart: 1, selectionEnd: 1 });
await cdp.send('Input.imeSetComposition', { text: 'xy', selectionStart: 2, selectionEnd: 2 });
g = await got();
ok(g.text === `${line('One').replace('One', 'Onexy')}\nbody\n`, 'a word being composed is left alone', g);
await cdp.send('Input.insertText', { text: 'xyz' });
await page.waitForTimeout(100);
await page.evaluate(() => { const e = document.getElementById('editor'); const p = e.value.indexOf('body') + 2; e.setSelectionRange(p, p); });
await page.waitForTimeout(150);
g = await got();
ok(g.text === `${line('Onexyz')}\nbody\n` && g.at === g.text.indexOf('body') + 2, 'the tags are lined up when the cursor leaves the heading', g);

await page.keyboard.press('Alt+x');
await page.waitForTimeout(150);
const field = () => page.evaluate(() => document.activeElement.value);
await page.keyboard.type('somewords');
await page.keyboard.press('Control+x'); await page.keyboard.press('h');
await page.keyboard.press('Control+w');
ok((await field()) === '', 'C-x h C-w clears the answer', await field());
await page.keyboard.press('Control+y');
ok((await field()) === 'somewords', 'and C-y brings it back', await field());
ok(errors.length === 0, 'no page errors', errors);
await close();
process.exit(failed ? 1 : 0);
