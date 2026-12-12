// Prefix arguments of TAB, C-c C-t, C-c C-w and C-c C-x C-a in headless Chrome; the expected results are what Emacs 30.1 gave (run 0.1.178).
import { start, godKeys } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}prefixkeys: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 393, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const setting = async (v) => { await page.evaluate((x) => localStorage.setItem('serita.settings', JSON.stringify(x)), v); await page.reload(); await page.waitForSelector('.tab.current'); };
await setting({ 'view.emacsKeys': 'true', 'view.mode': 'text', 'org-archive-location': 'arch78.org::' });
const at = async (text, line) => {
  await page.fill('#editor', text);
  await page.evaluate((l) => { const e = document.getElementById('editor'); const o = e.value.split('\n').slice(0, l - 1).reduce((n, s) => n + s.length + 1, 0); e.focus(); e.setSelectionRange(o, o); }, line);
};
const text = () => page.inputValue('#editor');
const { ctrl, plain } = godKeys(page);
const msg = () => page.locator('#message').textContent();

// TAB with a number: on a top-level heading it says so; in a body it does nothing
await at('* A\nbody\n** B\n', 1);
await ctrl('1'); await plain('Tab');
ok((await msg()).includes('Already at top level of the outline') && (await text()) === '* A\nbody\n** B\n', 'a number with TAB on a top-level heading says it is at the top level');
await at('* A\nbody\n** B\n', 2);
await page.evaluate(() => { document.getElementById('message').textContent = ''; });
await ctrl('2'); await plain('Tab');
ok(!(await msg()).includes('top level') && (await text()) === '* A\nbody\n** B\n', 'a number with TAB in a body does nothing');

// C-u C-c C-t changes the state and asks for a note
await at('* TODO A\n', 1);
await ctrl('u'); await ctrl('c'); await ctrl('t');
await page.locator('.sheet textarea').fill('why');
await sheet.getByRole('button', { name: 'Save', exact: true }).click();
ok(/^\* DONE A\n- State "DONE"\s+from "TODO"\s+\[[^\]]+\] \\\\\n  why$/.test(await text()), 'C-u C-c C-t moves to DONE and logs the note');

// C-2 C-c C-w asks "Refile to" and only visits the target
await at('* Alpha\n* Beta\n', 1);
await ctrl('2'); await ctrl('c'); await ctrl('w');
await sheet.locator('.item', { hasText: 'Beta' }).click();
ok((await text()) === '* Alpha\n* Beta\n', 'a number other than 3 with C-c C-w moves nothing');

// C-u C-c C-x C-a archives the finished children, not the heading; C-u C-u archives nothing
await at('* A\n** DONE One\n** TODO Two\n', 1);
await ctrl('u'); await ctrl('c'); await ctrl('x'); await ctrl('a');
await sheet.getByRole('button', { name: 'Yes', exact: true }).click();
await page.waitForTimeout(400);
ok((await text()) === '* A\n** TODO Two\n', 'C-u C-c C-x C-a asks, and on a yes archives the DONE child and keeps the TODO one');
await at('* A\n** DONE One\n', 1);
await ctrl('u'); await ctrl('c'); await ctrl('x'); await ctrl('a');
await sheet.getByRole('button', { name: 'No', exact: true }).click();
await page.waitForTimeout(400);
ok((await text()) === '* A\n** DONE One\n', 'a no to the archive question leaves the entry');
await at('* A\n** DONE One\n', 1);
await ctrl('u'); await ctrl('u'); await ctrl('c'); await ctrl('x'); await ctrl('a');
await page.waitForTimeout(300);
ok((await text()) === '* A\n** DONE One\n', 'C-u C-u C-c C-x C-a does nothing');
ok(errors.length === 0, `no page errors ${errors.join(';')}`);
await close();
process.exit(failed ? 1 : 0);
