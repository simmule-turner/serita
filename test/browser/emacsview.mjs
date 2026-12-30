// The Emacs view of an Org file: the colors of Emacs's faces, links that show their description, what an edit beside them does, and the colors of a search.
import { start, godKeys } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}emacsview: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 393, height: 800 }, colorScheme: 'light' })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const { ctrl, meta } = godKeys(page);
const DOC = `#+TITLE: Trips
* TODO [#A] Book [[https://example.com/a][the hotel]] [1/2] :travel:
SCHEDULED: <2027-01-08 Fri>
:PROPERTIES:
:CITY: Lisbon
:END:
- [X] *flight* and =code=
** DONE Pay the hotel
| hotel | 120 |
See [[https://hotel.org]] now.
#+begin_src emacs-lisp
(defun hotel () "x")
#+end_src
`;
const set = async (t) => { await page.fill('#editor', ''); await page.fill('#editor', t); };
const shown = () => page.inputValue('#editor');
const at = (t, k = 0) => page.evaluate(([x, n]) => { const e = document.getElementById('editor'); e.focus(); const i = e.value.indexOf(x) + n; e.setSelectionRange(i, i); }, [t, k]);
const command = async (name) => { await meta('x'); await page.keyboard.type(name); await page.keyboard.press('Enter'); await page.waitForTimeout(80); };
/** The whole text, with links written in full. */
const real = async () => { await command('org-toggle-link-display'); const t = await shown(); await command('org-toggle-link-display'); return t; };
const color = (t) => page.evaluate((x) => { const w = document.createTreeWalker(document.getElementById('hl'), NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) if (n.data.includes(x)) { const s = getComputedStyle(n.parentElement); return `${s.color} ${s.fontWeight >= 600 || parseFloat(s.webkitTextStrokeWidth) > 0 ? 'b' : ''}${s.textDecorationLine.includes('underline') ? 'u' : ''}`.trim(); } return null; }, t);

await set('#+STARTUP: literallinks\n[[x:y][de]]\n');
ok((await shown()).includes('[[x:y][de]]'), '#+STARTUP: literallinks shows links in full');
await set(DOC);
ok((await shown()).includes('Book the hotel [1/2]') && (await shown()).includes('See https://hotel.org now.'), 'a link shows its description, or its address when it has none');
ok(await page.evaluate(() => [...document.querySelectorAll('#hl .hl-line')].map((e) => e.textContent.replace(/\n$/, '')).join('\n') === document.getElementById('editor').value), 'the drawn text is the text of the field');
const want = { Trips: 'rgb(25, 25, 112) b', '#+TITLE:': 'rgb(127, 127, 127)', TODO: 'rgb(255, 0, 0) b', '[#A]': 'rgb(160, 32, 240)', ' Book ': 'rgb(0, 0, 255)', 'the hotel': 'rgb(58, 95, 205) u', '[1/2]': 'rgb(255, 0, 0) b', ':travel:': 'rgb(0, 0, 255) b', 'SCHEDULED:': 'rgb(160, 32, 240)', '<2027-01-08 Fri>': 'rgb(160, 32, 240) u', ':PROPERTIES:': 'rgb(0, 0, 255)', ':CITY:': 'rgb(160, 32, 240)', DONE: 'rgb(34, 139, 34) b', 'Pay the hotel': 'rgb(188, 143, 143)', '| hotel': 'rgb(0, 0, 255)', '=code=': 'rgb(127, 127, 127)', '#+begin_src': 'rgb(178, 34, 34)', defun: 'rgb(160, 32, 240)' };
for (const [t, c] of Object.entries(want)) { const got = await color(t); ok(got === c, `${t} is ${c}${got === c ? '' : `, not ${got}`}`); }
await page.emulateMedia({ colorScheme: 'dark' });
await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
ok(await color('the hotel') === 'rgb(0, 255, 255) u' && await color(' Book ') === 'rgb(135, 206, 250)', 'the dark theme has the colors Emacs has on a dark background');
await page.emulateMedia({ colorScheme: 'light' });
await page.waitForFunction(() => document.documentElement.dataset.theme !== 'dark');

// typing and deleting beside and in a link
const edit = async (t, k, ...keys) => { await set('a [[x:y][de]] b\n'); await at(t, k); for (const key of keys) await page.keyboard.press(key); return real(); };
ok(await edit('a de', 2, '!') === 'a ![[x:y][de]] b\n', 'typed before the link, it is outside');
ok(await edit('a de', 3, '!') === 'a [[x:y][d!e]] b\n', 'typed in the description, it is inside');
ok(await edit('a de', 4, '!') === 'a [[x:y][de]]! b\n', 'typed after the link, it is outside');
ok(await edit('a de', 4, 'Backspace') === 'a [[x:y][d]] b\n', 'DEL after the link takes the last letter shown');
ok(await edit('a de', 4, 'Backspace', 'Backspace') === 'a  b\n', 'with its last letter the link goes');
ok(await edit('a de', 2, 'Delete') === 'a [[x:y][e]] b\n' , 'C-d at the start takes the first letter');

// Copy and Cut take the link with its address
const copied = (type) => page.evaluate((t) => { const e = document.getElementById('editor'); const i = e.value.indexOf('de b'); e.focus(); e.setSelectionRange(i, i + 2); const d = new DataTransfer(); e.dispatchEvent(new ClipboardEvent(t, { clipboardData: d, bubbles: true, cancelable: true })); return d.getData('text/plain'); }, type);
await set('a [[x:y][de]] b\n');
ok(await copied('copy') === '[[x:y][de]]', 'Copy takes the link with its address');
ok(await copied('cut') === '[[x:y][de]]' && await real() === 'a  b\n', 'and Cut too, and the link is gone');

// a search
await set(DOC); await at('#+TITLE');
await ctrl('s'); await page.keyboard.type('hotel'); await page.waitForTimeout(80);
const marks = await page.locator('#hl mark').evaluateAll((l) => l.map((e) => `${e.className} ${e.textContent} ${getComputedStyle(e).backgroundColor}`));
ok(marks.filter((m) => m === 'isearch hotel rgb(205, 0, 205)').length === 1 && marks.filter((m) => m === 'lazy hotel rgb(175, 238, 238)').length === 4, `the match and the other matches have Emacs's colors: ${marks.join('|')}`);
await ctrl('g'); await page.waitForTimeout(80);
await at('#+TITLE'); await ctrl('s'); await page.keyboard.type('example.com'); await page.waitForTimeout(80);
ok((await page.locator('#hl mark.isearch').allInnerTexts()).join('') === 'the hotel', 'a match in the address of a link shows on the link');
await ctrl('g'); await page.waitForTimeout(80);
ok((await page.locator('#hl mark').count()) === 0, 'and no color is left after the search');

ok(errors.length === 0, `no errors ${errors.join('; ')}`);
await close();
process.exit(failed ? 1 : 0);
