// Lisp functions in an export: the example of examples/export.org runs from the init file, and a function set in Settings writes the headings.
import { readFileSync } from 'node:fs';
import { start } from './harness.mjs';
const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}exportlisp: ${m}`); if (!c) failed++; };
const example = readFileSync(new URL('../../examples/export.org', import.meta.url), 'utf8');
const init = /\*\* Functions of your own[\s\S]*?#\+begin_src emacs-lisp\n([\s\S]*?)#\+end_src/.exec(example)[1];
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
page.on('pageerror', (e) => ok(false, `page error ${e.message}`));
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
await page.evaluate(async (text) => {
  await new Promise((res, rej) => { const r = indexedDB.open('serita-local', 1); r.onsuccess = () => { const t = r.result.transaction('files', 'readwrite'); t.objectStore('files').put({ text, version: 'v1' }, 'init.el'); t.oncomplete = () => { r.result.close(); res(); }; t.onerror = rej; }; r.onerror = rej; });
  localStorage.setItem('serita.settings', JSON.stringify({ 'serita-init-file': 'local:init.el', 'org-latex-format-headline-function': '(lambda (todo type priority text tags info) (concat "Set: " text))' }));
}, init);
await page.reload();
const s = page.locator('.sheet'); const b = (n) => s.last().getByRole('button', { name: n, exact: true });
await b('Run').click();
await page.waitForFunction(() => /Init file: 1 file/.test(document.querySelector('#message')?.textContent ?? ''));
const said = await page.locator('#message').textContent();
ok(!/problem/.test(said), `the init file runs without a problem (${said})`);
await page.fill('#editor', '#+AUTHOR: Ann\n* TODO Heading\nText with *bold* and yt:abc here.\n');
await page.waitForTimeout(400);
const quit = async () => { for (let i = 0; i < 6 && await s.count(); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); } };
const exported = async (format) => {
  await page.click('#btn-menu'); await b('Export').click();
  await s.last().getByRole('button', { name: /Format/ }).click(); await b(format).click();
  await b('Export').click(); await page.waitForTimeout(1200);
  const frame = page.locator('iframe.export-preview');
  const t = await frame.count() ? await frame.getAttribute('srcdoc') : `${await s.last().innerText().catch(() => '')}${await page.locator('#message').textContent()}`; await quit(); return t;
};
const html = await exported('HTML');
ok(/\[TODO\] Heading<\/h2>/.test(html), 'the heading function writes the heading');
ok(/<mark><b>bold<\/b> ?<\/mark>/.test(html), 'the filter changes bold text');
ok(/href="https:\/\/youtu\.be\/abc">abc<\/a>/.test(html), 'the link type has its own function');
ok(/Written by Ann\./.test(html), 'the function before the export adds its line, and the macro in it is written out');
ok(/\\section\{Set: Heading\}/.test(await exported('LaTeX')), 'a function set in Settings writes the LaTeX heading');
await close();
process.exit(failed ? 1 : 0);
