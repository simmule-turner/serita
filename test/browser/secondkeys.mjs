// The second keys Org has for its commands do what the first ones do (the text, the cursor and the message are the same), and the keys that go from block to block.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const check = (what, got, want) => { const good = JSON.stringify(got) === JSON.stringify(want); if (!good) failed++; console.log(`${good ? 'ok    ' : 'FAIL  '}secondkeys: ${what}${good ? '' : ` ${JSON.stringify(got)} for ${JSON.stringify(want)}`}`); };
const page = await (await browser.newContext({ viewport: { width: 900, height: 800 } })).newPage();
page.setDefaultTimeout(5000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.clock.setFixedTime(new Date('2027-03-17T15:00:00Z'));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const DOC = '#+TODO: TODO | DONE\n#+TODO: BUG | FIXED\n* First\n* TODO Second\ntext <2027-03-17 Wed>\n- one\n- two\n- three\n#+begin_quote\nq\n#+end_quote\n#+begin_src emacs-lisp\n(+ 1 2)\n#+end_src\n** Sub\n#+begin_src emacs-lisp\n(+ 3 4)\n#+end_src\n* Last\n';
const NAMES = { RET: 'Enter', TAB: 'Tab', '<left>': 'ArrowLeft', '<right>': 'ArrowRight', '<up>': 'ArrowUp', '<down>': 'ArrowDown' };
const pad = page.locator('#godpad');
// C-c comes from god-mode, as on a phone: a letter is C- and the letter, g before it M-, SPC before it the letter itself; a key of its own is pressed as it is.
const press = async (keys) => {
  const god = /^C-[cu]/.test(keys);
  if (god) await page.keyboard.press('Escape');
  for (const k of keys.split(' ')) {
    const [, c, m, sh, key] = /^(C-)?(M-)?(S-)?(.+)$/.exec(k);
    if (NAMES[key]) { await page.keyboard.press([c && 'Control', m && 'Alt', sh && 'Shift', NAMES[key]].filter(Boolean).join('+')); continue; }
    if (god) { if (m) await page.keyboard.press('g'); else if (!c && !/\d/.test(key)) await page.keyboard.press('Space'); await page.keyboard.press(key); } else await page.keyboard.press([c && 'Control', m && 'Alt', sh && 'Shift', key].filter(Boolean).join('+'));
  }
  await page.waitForTimeout(80);
};
const run = async (keys, line) => {
  await page.fill('#editor', DOC);
  await page.evaluate((n) => { const e = document.getElementById('editor'); const at = e.value.split('\n').slice(0, n).join('\n').length + 1; e.focus(); e.setSelectionRange(at, at); }, line);
  await press(keys);
  const got = await page.evaluate(() => { const e = document.getElementById('editor'); return [e.value, e.selectionStart, document.getElementById('message').textContent, document.querySelector('.sheet h2')?.textContent ?? document.getElementById('findbar').textContent]; });
  for (let i = 0; i < 3 && await page.locator('.sheet').count(); i++) await page.keyboard.press('Escape'); // with no sheet open Escape would turn god-mode on
  if (await pad.isVisible()) await page.keyboard.press('Escape');
  const no = page.locator('#findbar button', { hasText: '✕' });
  if (await no.count() && await no.first().isVisible()) await no.first().click();
  return got;
};
for (const [second, first] of [['C-c <right>', 'S-<right>'], ['C-c <left>', 'S-<left>'], ['C-c <up>', 'S-<up>'], ['C-c <down>', 'S-<down>'], ['C-c C-x L', 'M-S-<left>'], ['C-c C-x R', 'M-S-<right>'],
  ['C-c C-x l', 'M-<left>'], ['C-c C-x r', 'M-<right>'], ['C-c C-x u', 'M-<up>'], ['C-c C-x U', 'M-S-<up>'], ['C-c C-x D', 'M-S-<down>'], ['C-c C-x RET', 'M-RET'], ['C-c C-x m', 'M-RET'], ['C-c C-x M', 'M-S-RET']]) {
  for (const line of [3, 6]) check(`${second} is ${first} on line ${line + 1}`, await run(second, line), await run(first, line));
}
for (const [second, first] of [['C-c C-v C-a', 'C-c C-v a'], ['C-c C-v TAB', 'C-c C-v I'], ['C-c C-v C-j', 'C-c C-v j'], ['C-c C-v C-c', 'C-c C-v c'], ['C-c C-v C-r', 'C-c C-v r'], ['C-c C-v C-o', 'C-c C-v o']]) check(`${second} is ${first}`, await run(second, 12), await run(first, 12));
check('C-c C-x with an arrow is C-S- and the arrow on a heading', [await run('C-c C-x <right>', 3), await run('C-c C-x <left>', 3)], [await run('C-S-<right>', 3), await run('C-S-<left>', 3)]);
check('and off a heading it says so and changes nothing', (await run('C-c C-x <right>', 6)).filter((_, i) => i !== 1 && i !== 3), [DOC, 'Not at a heading']);
check('C-c C-x s lists the structure templates', (await run('C-c C-x s', 4))[3], 'Select a structure template');
const at = async (keys, line) => { const [text, p] = await run(keys, line); return text.slice(0, p).split('\n').length; };
check('C-c M-f and C-c M-b: the next and the previous block', [await at('C-c M-f', 2), await at('C-c M-f C-c M-f', 2), await at('C-c M-b', 18)], [9, 12, 16]);
check('C-c C-v n and p: source blocks only, and a count', [await at('C-c C-v n', 2), await at('C-u 2 C-c C-v C-n', 2), await at('C-c C-v p', 18)], [12, 16, 16]);
check('C-c C-v u: the first line of the block', await at('C-c C-v u', 12), 12);
check('outside a block it says so', (await run('C-c C-v u', 2))[2], 'Not currently in a code block');
check('C-c C-j lists the headings', (await run('C-c C-j', 4))[3], 'Which heading?');
check('C-c | asks as Emacs does', (await run('C-c |', 4))[3].includes('Table size Columns x Rows [e.g. 5x2]:') && !(await run('C-c |', 4))[3].includes('RET='), true);
check('no errors in the page', errors, []);
await close();
process.exit(failed ? 1 : 0);
