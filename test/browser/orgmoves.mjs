// Org's own keys of core/org-moves.js typed in the Emacs view: elements, links, narrowing, fixed-width lines, ORDERED, a list as headings, clock times, numbers, the calendar and what shows.
// What each does to a text is compared with Emacs in test/org-moves.test.js; this is the way from the key to it.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const check = (what, got, want) => { const good = JSON.stringify(got) === JSON.stringify(want); if (!good) failed++; console.log(`${good ? 'ok    ' : 'FAIL  '}orgmoves: ${what}${good ? '' : ` ${JSON.stringify(got)} for ${JSON.stringify(want)}`}`); };
const page = await (await browser.newContext({ viewport: { width: 900, height: 800 } })).newPage();
page.setDefaultTimeout(5000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.clock.setFixedTime(new Date('2027-03-17T15:00:00Z'));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const DOC = `Intro [[https://example.com/a][one]] here
* TODO Parent
plain 41
- a
- [X] b
  - c

#+begin_src sh
ls
#+end_src
:LOGBOOK:
CLOCK: [2027-03-16 Tue 10:00]--[2027-03-16 Tue 11:30] =>  1:30
:END:
<2027-05-09 Sun 10:00> and \\alpha
** TODO Child
See https://example.com/b
* Last
`;
const SHOWN = DOC.replace('[[https://example.com/a][one]]', 'one'); // a link shows its description
const NAMES = { '<left>': 'ArrowLeft', '<right>': 'ArrowRight', '<up>': 'ArrowUp', '<down>': 'ArrowDown' };
const pad = page.locator('#godpad');
// A prefix comes from god-mode, as on a phone: g before a key is M-, G is C-M-, and SPC before a sign picks the C- one where Org has both.
const press = async (keys) => {
  const god = /^C-[cux]/.test(keys);
  if (god && !await pad.isVisible()) await page.keyboard.press('Escape');
  for (const k of keys.split(' ')) {
    const [, c, m, sh, key] = /^(C-)?(M-)?(S-)?(.+)$/.exec(k);
    if (NAMES[key]) { await page.keyboard.press([c && 'Control', m && 'Alt', sh && 'Shift', NAMES[key]].filter(Boolean).join('+')); continue; }
    if (!god) { await page.keyboard.press([c && 'Control', m && 'Alt', key].filter(Boolean).join('+')); continue; }
    if (m) await page.keyboard.press(c ? 'G' : 'g'); else if (/[a-z]/i.test(key) ? !c : c) await page.keyboard.press('Space');
    await page.keyboard.press(key);
  }
  await page.waitForTimeout(80);
};
let narrow = false;
const fresh = async (line, col = 0, text = DOC) => {
  for (let i = 0; i < 3 && await page.locator('.sheet').count(); i++) await page.keyboard.press('Escape');
  const no = page.locator('#findbar button', { hasText: '✕' });
  if (await no.count() && await no.first().isVisible()) await no.first().click();
  if (narrow) await press('C-x n w');
  narrow = false;
  if (await pad.isVisible()) await page.keyboard.press('Escape');
  await page.fill('#editor', text);
  await put(line, col);
};
const put = (line, col = 0) => page.evaluate(([n, c]) => { const e = document.getElementById('editor'); const at = (n > 1 ? e.value.split('\n').slice(0, n - 1).join('\n').length + 1 : 0) + c; e.focus(); e.setSelectionRange(at, at); }, [line, col]);
const now = () => page.evaluate(() => { const e = document.getElementById('editor'); const b = e.value.slice(0, e.selectionStart).split('\n'); return { text: e.value, at: `${b.length}.${b.at(-1).length}`, line: b.length, said: document.getElementById('message').textContent, sheet: document.querySelector('.sheet h2')?.textContent ?? '' }; });
const run = async (keys, line, col) => { await fresh(line, col); await press(keys); narrow = / n [be]$/.test(keys); return now(); };
const lineAfter = async (keys, line, col, n = line) => (await run(keys, line, col)).text.split('\n')[n - 1];

check('C-c C-^ goes out to the heading, C-c C-_ into the block\'s list', [(await run('C-c C-^', 9)).at, (await run('C-c C-_', 2)).at], ['2.0', '3.0']);
check('with nothing around it says so', (await run('C-c C-^', 2)).said, 'No surrounding element');
check('C-c C-x C-n and C-c C-x C-p go to the links', [(await run('C-c C-x C-n', 1)).at, (await run('C-c C-x C-n', 2)).at, (await run('C-c C-x C-p', 17)).at], ['1.6', '16.4', '16.4']);
const end = await run('C-c C-x C-n', 17);
await press('C-c C-x C-n');
check('at the last link it says so, and again goes round', [end.said, (await now()).at, (await now()).said], ['No further link found', '1.6', 'Link search wrapped back to beginning of buffer']);
check('C-x n b and C-x n e narrow', [(await run('C-x n b', 9)).text, (await run('C-x n e', 3)).text], ['#+begin_src sh\nls\n#+end_src\n', 'plain 41\n']);
check('C-x n b off a block', [(await run('C-x n b', 3)).text, (await now()).said], [SHOWN, 'Not in a block']);
await run('C-x n b', 9);
await page.keyboard.press('Escape');
await page.keyboard.type('x');
await press('C-x n w');
narrow = false;
check('typing in the narrowed part and C-x n w', (await now()).text, SHOWN.replace('\nls\n', '\nxls\n'));
check('C-c : on a line', [await lineAfter('C-c :', 3), await lineAfter('C-c : C-c :', 3)], [': plain 41', 'plain 41']);
check('C-c : in a block', (await run('C-c :', 9)).said, 'Cannot insert a fixed-width line here');
check('C-c C-x o', [(await run('C-c C-x o', 15)).said, (await now()).text.includes('** TODO Child\n:PROPERTIES:')], ['Subtasks must be completed in sequence', true]);
check('and off again', [(await run('C-c C-x o C-c C-x o', 15)).text, (await now()).said], [SHOWN, 'Subtasks can be completed in arbitrary order']);
check('C-c C-* makes the list headings, C-c * one line', [(await run('C-c C-*', 5)).text.split('\n').slice(3, 6), (await run('C-c *', 4)).text.split('\n').slice(3, 5)], [['** a', '** DONE b', '*** c'], ['** a', '- [X] b']]);
check('C-S-up and C-S-down move both clock times', [await lineAfter('C-S-<up>', 12, 24), await lineAfter('C-S-<down>', 12, 20)], ['CLOCK: [2027-03-16 Tue 11:00]--[2027-03-16 Tue 12:30] =>  1:30', 'CLOCK: [2027-03-15 Mon 10:00]--[2027-03-15 Mon 11:30] =>  1:30'].map((x, i) => x));
check('off a clock it says so', (await run('C-S-<up>', 3)).said, 'Not at a clock log');
check('C-M-S-right and C-M-S-left on a number', [await lineAfter('C-M-S-<right>', 3, 7), await lineAfter('C-M-S-<left>', 3, 7)], ['plain 42', 'plain 40']);
check('off a number it says so', (await run('C-M-S-<right>', 3, 1)).said, 'Not on a number');
await run('C-c >', 14, 3);
await page.waitForSelector('.sheet.calendar');
check('C-c > opens the Calendar at the date here', (await page.locator('.sheet.calendar').textContent()).includes('May 2027'), true);
await page.keyboard.press('l').catch(() => {});
await page.keyboard.press('q');
await page.waitForSelector('.sheet.calendar', { state: 'detached' });
check('C-c < puts its date in', [await lineAfter('C-c <', 3, 0), await lineAfter('C-c <', 12, 9)].map((x) => /2027-05-\d\d/.test(x)), [true, true]);
await fresh(1, 0);
await page.evaluate(() => { const e = document.getElementById('editor'); e.setSelectionRange(0, e.value.indexOf('\nplain')); });
await press('C-c C-x v');
await put(17);
await press('C-c C-y'.slice(4));
check('C-c C-x v copies a link as it shows', [(await now()).text.includes('Intro one here\n* TODO Parent* Last')], [true]);
await run('C-c C-x P', 15);
await page.keyboard.type('Size: big');
await page.keyboard.press('Enter');
await page.waitForTimeout(80);
check('C-c C-x P sets a property typed with its value', (await now()).text.includes('** TODO Child\n:PROPERTIES:'), true);
check('C-u sets it again', (await run('C-u C-c C-x P', 17)).text.includes('* Last\n:PROPERTIES:'), true);
check('C-c C-x \\ shows entities as characters, and back', [(await run('C-c C-x \\', 1)).said, (await press('C-c C-x \\'), (await now()).said)], ['Entities are now displayed as UTF8 characters', 'Entities are now displayed as plain text']);
check('C-c M-l with nothing stored', (await run('C-c M-l', 3)).said, 'No link to insert');
check('C-c C-< and C-c C->', [await lineAfter('C-c C->', 16, 0, 15), await lineAfter('C-c C-<', 16, 0, 15)].map((x) => x.replace(/ +/g, ' ')), ['*** TODO Child', '* TODO Child']);
check('C-c C-x x asks for the kind of block', /Dynamic block/.test(await (async () => { await run('C-c C-x x', 3); return page.evaluate(() => document.getElementById('findbar').textContent + (document.querySelector('.sheet')?.textContent ?? '')); })()), true);
// In a file: stored links go in, and C-c C-M-w puts a heading first under its target
await fresh(1);
await page.click('#btn-files'); await page.locator('.sheet').getByRole('button', { name: 'Save as', exact: true }).click(); await page.locator('.sheet').getByLabel('File name').fill('a.org'); await page.locator('.sheet').getByRole('button', { name: 'Save', exact: true }).click();
await page.waitForSelector('.sheet', { state: 'detached' });
const TWO = '* One\n* Two\n** Old\n* Three\n';
const store = async () => { await fresh(1, 0, TWO); await press('C-c l'); await put(2); await press('C-c l'); await put(4); };
await store(); await press('C-c M-l');
check('C-c M-l puts in the link stored last', (await now()).text, '* One\n* Two\n** Old\nTwo\n* Three\n');
await store(); await press('C-c C-M-l');
check('C-c C-M-l puts in all of them as a list', (await now()).text, '* One\n* Two\n** Old\n- Two\n- One\n* Three\n');
await press('C-c M-l');
check('and then none is left', (await now()).said, 'No link to insert');
for (const [keys, want] of [['C-c C-M-w', '* One\n* Two\n** Three\n** Old\n'], ['C-c C-w', '* One\n* Two\n** Old\n** Three\n']]) {
  await fresh(4, 0, TWO); await press(keys);
  const two = page.locator('.sheet .item', { hasText: 'Two' });
  if (await two.count()) await two.first().click(); else { await page.keyboard.type('Two'); await page.keyboard.press('Enter'); }
  await page.waitForTimeout(150);
  check(`${keys} under Two`, (await now()).text, want);
}
// The Document view shows a narrowed element too
await run('C-x n e', 2, 0); await put(1);
await page.click('#btn-view'); await page.locator('.sheet').getByRole('button', { name: 'Document', exact: true }).click();
check('the Document view opens on a narrowed buffer', await page.locator('#outline').isVisible(), true);
for (const k of ['Escape', 'c', ':']) await page.keyboard.press(k);
await page.waitForTimeout(80);
check('where a key for the text at the cursor says that there is none', await page.locator('#message').textContent(), 'The Document view has no cursor; use the Emacs view');
check('no errors in the page', errors, []);
await close();
process.exit(failed ? 1 : 0);
