// Babel in headless Chrome: the question before a run, results under the block, Run without asking, the C-c ' edit buffer and its bar.
import { start, godKeys, showView } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}babel: ${m}`); if (!c) failed++; };
const context = await browser.newContext({ viewport: { width: 393, height: 800 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const palette = async (name) => { await page.click('#btn-menu'); await sheet.getByRole('button', { name: 'Commands', exact: true }).click(); await page.keyboard.type(name); await page.keyboard.press('Enter'); };
const at = async (text, line) => {
  await page.fill('#editor', text);
  await page.evaluate((n) => { const e = document.querySelector('#editor'); const p = e.value.split('\n').slice(0, n).join('\n').length + (n ? 1 : 0); e.focus(); e.setSelectionRange(p, p); e.dispatchEvent(new Event('select')); }, line);
};
const { ctrl, meta } = godKeys(page);
const BLOCK = '#+begin_src emacs-lisp\n(+ 1 2)\n#+end_src\n';
await page.evaluate(() => localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text' })));
await page.reload(); await page.waitForSelector('.tab.current');

await at(BLOCK, 1);
await palette('org-babel-execute-src-block');
ok(await sheet.getByRole('heading', { name: 'Run this block?' }).count() === 1, 'a run asks first');
ok((await sheet.innerText()).includes('Evaluate this emacs-lisp code block on your system?') && (await sheet.innerText()).includes('(+ 1 2)'), 'with Emacs\'s question and the code');
await sheet.getByRole('button', { name: 'No', exact: true }).click();
ok((await page.inputValue('#editor')) === BLOCK, 'No leaves the text alone');
ok((await page.locator('#message').innerText()).includes('Evaluation of this emacs-lisp code block is aborted.'), 'and says so');
await palette('org-babel-execute-src-block');
await sheet.getByRole('button', { name: 'Yes', exact: true }).click();
ok((await page.inputValue('#editor')) === `${BLOCK}\n#+RESULTS:\n: 3\n`, 'Yes writes the result under the block');

await page.evaluate(() => localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'org-confirm-babel-evaluate': 'nil' })));
await page.reload(); await page.waitForSelector('.tab.current');
await at(BLOCK, 1);
await palette('org-babel-execute-src-block');
ok(await sheet.count() === 0 && (await page.inputValue('#editor')).endsWith(': 3\n'), 'Run without asking runs at once');

await at('#+begin_src emacs-lisp\n(+ 1\n   2)\n#+end_src\n', 1);
await palette('org-edit-special');
ok((await page.locator('.tab.current .title').innerText()).startsWith('*Org Src ') && (await page.locator('.tab.current .title').innerText()).includes('[ emacs-lisp ]*'), 'C-c \' opens an edit buffer named for the block');
ok(await page.locator('#srcbar').isVisible(), 'with the edit bar');
ok((await page.inputValue('#editor')) === '(+ 1\n   2)\n', 'showing the code');
await page.fill('#editor', '(+ 1 2)\n(* 2 3)\n');
await page.locator('#src-save').click();
ok(await page.locator('#srcbar').isHidden(), 'Save and return closes the bar');
ok((await page.inputValue('#editor')) === '#+begin_src emacs-lisp\n  (+ 1 2)\n  (* 2 3)\n#+end_src\n', 'and puts the code back indented two spaces');
await at('#+begin_src emacs-lisp\n  (+ 1 2)\n  (* 2 3)\n#+end_src\n', 1);
await palette('org-edit-special');
await page.fill('#editor', 'changed');
await page.locator('#src-abort').click();
ok((await page.inputValue('#editor')).includes('  (+ 1 2)') && !(await page.inputValue('#editor')).includes('changed'), 'Abandon leaves the block as it was');

await page.evaluate(() => localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'org-confirm-babel-evaluate': 'nil' })));
await page.reload(); await page.waitForSelector('.tab.current');
await at('#+NAME: dbl\n#+begin_src emacs-lisp :var n=1\n(* n 2)\n#+end_src\n\n#+CALL: dbl(n=4)\n', 5);
await ctrl('c'); await ctrl('c');
ok((await page.inputValue('#editor')).endsWith('#+CALL: dbl(n=4)\n\n#+RESULTS:\n: 8\n'), 'C-c C-c on a #+CALL line writes the result');
await at('src_emacs-lisp{(+ 1 2)} x\n', 0);
await page.evaluate(() => { const e = document.querySelector('#editor'); e.setSelectionRange(5, 5); });
await ctrl('c'); await ctrl('c');
ok((await page.inputValue('#editor')) === 'src_emacs-lisp{(+ 1 2)} {{{results(=3=)}}} x\n', 'and on an inline block');

// highlighting, TAB, expand and demarcate
const LISP = '#+begin_src emacs-lisp :var x=5\n(defun f (x)\n"d"\n(let ((a 1))\n(+ a x)))\n#+end_src\n';
await at(LISP, 4);
ok(await page.locator('main.colored').count() === 1 && await page.locator('#hl .e-keyword').count() >= 2 && await page.locator('#hl .e-string').count() === 1, 'Emacs Lisp in a block is colored');
ok(await page.locator('#hl .e-comment').count() === 2 && await page.locator('#hl .tv-block').count() === 0, 'the begin and end lines have the color Emacs gives them, and the block has no background');
const looks = (root) => page.evaluate((r) => [...document.querySelectorAll(`${r} :is(${r === '#hl' ? '.e-keyword, .e-function, .e-string, .e-variable, .e-type, .e-constant, .e-builtin' : '[class^=fl-]'})`)].map((e) => `${e.className.replace('e-', 'fl-')} ${e.textContent} ${getComputedStyle(e).color}`), root);
const inText = await looks('#hl');
await showView(page, 'outline');
ok(inText.length > 3 && JSON.stringify(await looks('#outline')) === JSON.stringify(inText), `the Document view colors the same words in the same colors (${inText.length})`);
ok(await page.locator('#outline .tv-block').count() === 4 && await page.locator('#outline .tv-blockline').count() === 2, 'and has the block background too');
await showView(page, 'text'); await at(LISP, 4);
await page.keyboard.press('Tab');
const tabbed = (await page.inputValue('#editor')).split('\n');
ok(tabbed[4] === '    (+ a x)))' && tabbed[1] === '  (defun f (x)', 'TAB indents the line as Emacs Lisp does and writes the block back two spaces in');
await at(LISP, 2);
await palette('org-babel-expand-src-block');
ok((await page.locator('.tab.current .title').innerText()).startsWith('*Org-Babel Preview ') && (await page.inputValue('#editor')).startsWith("(let ((x '5))"), 'expand shows the code with its variables in a buffer of its own');
ok(await page.locator('#srcbar').isHidden(), 'without the edit bar');
await at('#+begin_src emacs-lisp\n(a)\n(b)\n#+end_src\n', 2);
await palette('org-babel-demarcate-block');
ok((await page.inputValue('#editor')) === '#+begin_src emacs-lisp\n  (a)\n#+end_src\n\n#+begin_src emacs-lisp\n  (b)\n#+end_src\n', 'demarcate splits a block at the cursor');
await page.evaluate(() => localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'org-src-fontify-natively': 'nil' })));
await page.reload(); await page.waitForSelector('.tab.current');
await at(LISP, 4);
ok(await page.locator('#hl .e-keyword').count() === 0 && await page.locator('#hl .e-gray').count() === 4, 'Highlight source blocks off leaves the code plain');
await showView(page, 'outline'); ok(await page.locator('#outline .tv-block').count() === 4 && await page.locator('#outline [class^=fl-]').count() === 0, 'in the Document view too'); await showView(page, 'text');
ok(await page.locator('#hl .e-comment').count() === 2, 'but the begin and end lines keep their color');

console.log(errors.length ? errors.join('\n') : '');
ok(errors.length === 0, 'no page errors');
await close();
process.exit(failed ? 1 : 0);
