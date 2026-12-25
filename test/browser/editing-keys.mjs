// The sections of examples/editing.org on rectangles, macros and registers, typed key by key as each "Try it" says, in the Text view of headless Chrome.
import { readFileSync } from 'node:fs';
import { start } from './harness.mjs';
import { sectionTexts } from '../example-runs.js';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}editing-keys: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
await page.evaluate(() => localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'view.emacsKeys': 'true' })));
await page.reload();
await page.waitForSelector('.tab.current');

const text = readFileSync(new URL('../../examples/editing.org', import.meta.url), 'utf8');
const value = () => page.evaluate(() => document.getElementById('editor').value);
const caret = (n, to = n) => page.evaluate(([a, b]) => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(a, b); }, [n, to]);
const NAMES = { TAB: 'Tab', RET: 'Enter', SPC: 'Space', Esc: 'Escape' };
/** Presses keys written as Emacs writes them (C-x, M-<); a word between quotes is typed. */
const keys = async (list) => {
  for (const k of list.match(/"[^"]*"|\S+/g)) {
    if (k.startsWith('"')) await page.keyboard.type(k.slice(1, -1));
    else { const m = /^(C-)?(M-)?(.+)$/.exec(k); await page.keyboard.press(`${m[1] ? 'Control+' : ''}${m[2] ? 'Alt+' : ''}${NAMES[m[3]] ?? m[3]}`); }
    await page.waitForTimeout(40);
  }
};
/** Types a section: steps are keys, or a function of the text that gives where to put the cursor (one offset, or two to select). */
const section = async (heading, ...steps) => {
  const { before, after } = sectionTexts(text, heading);
  await page.evaluate((t) => { const e = document.getElementById('editor'); e.value = t; e.dispatchEvent(new Event('input')); }, before);
  for (const s of steps) {
    if (typeof s === 'string') await keys(s);
    else { const at = s(await value()); await caret(...[at].flat()); await page.waitForTimeout(40); }
  }
  await page.waitForTimeout(200);
  if (await page.locator('#godpad').isVisible()) await page.keyboard.press('Escape');
  const got = await value();
  ok(got === after, `${heading}${got === after ? '' : `: ${JSON.stringify(got)} instead of ${JSON.stringify(after)}`}`);
};
const first = () => 0;

await section('Copy a column of text', (t) => t.indexOf('red'), 'C-SPC', (t) => t.indexOf('green') + 5, 'Esc x r k', first, 'x r y Esc');
await section('Put the same text on several lines', first, 'C-SPC', (t) => t.indexOf('apples'), 'Esc x r t "- [ ] " RET');
await section('Repeat an edit with a keyboard macro', first, 'Esc x ( Esc "* TODO " Esc n a x ) x e x e Esc');
await section('Count with a macro', first, 'Esc x ( Esc "img-" Esc x k TAB Esc ".jpg " Esc n a x ) u 2 x e Esc');
await section('Keep text in a register', () => [0, 'ann@example.com'.length], 'Esc x r s a', (t) => t.indexOf('From: ') + 6, 'Esc x r i a', (t) => t.indexOf('Reply to: ') + 10, 'Esc x r i a');
await section('Come back to a place', (t) => t.indexOf('Total'), 'M-x "point-to-register" RET p M-< "Draft " Esc x r j p "Grand "');
await section('Let a macro ask before each change', first, 'Esc x ( x SPC q Esc "DONE " Esc n a x ) u 2 x e y n');
await section('Correct a macro step by step', first, 'Esc x ( Esc "ab" Esc n a x ) Esc M-x "kmacro-step-edit-macro" RET y n y y Esc x e Esc');
await section('Collect pieces in one register', () => [0, 4], 'Esc x r s a', (t) => [t.indexOf('blue'), t.indexOf('blue') + 4], 'M-x "append-to-register" RET a', (t) => t.indexOf('Both: ') + 6, 'Esc x r i a');
await section('Put lines in a drawer', (t) => t.indexOf('Called'), 'C-SPC', (t) => t.indexOf('Paid') - 1, 'Esc c x SPC d "CALLS" RET');
await section('Mark words', (t) => t.indexOf('blue'), 'M-@ M-@ C-w');
await section('List the lines that match', first, 'M-s o "milk" RET C-n C-n RET "fresh "');
ok(errors.length === 0, `no page errors ${errors.join('; ')}`);
await close();
process.exit(failed ? 1 : 0);
