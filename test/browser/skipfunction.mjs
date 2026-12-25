// Skip functions of the user's own: the example of examples/weekly-review.org runs from the init file in a custom command, and org-agenda-skip-function-global in every view.
import { readFileSync } from 'node:fs';
import { start } from './harness.mjs';
const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}skipfunction: ${m}`); if (!c) failed++; };
const example = readFileSync(new URL('../../examples/weekly-review.org', import.meta.url), 'utf8');
const init = /A function of your own[\s\S]*?#\+begin_src emacs-lisp\n([\s\S]*?)#\+end_src/.exec(example)[1];
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
page.on('pageerror', (e) => ok(false, `page error ${e.message}`));
const s = page.locator('.sheet'); const b = (n) => s.last().getByRole('button', { name: n, exact: true });
/** Starts the app with files of this device and settings, and runs the init file. */
const open = async (more) => {
  await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
  await page.evaluate(async ([texts, set]) => {
    await new Promise((res, rej) => { const r = indexedDB.open('serita-local', 1); r.onsuccess = () => { const t = r.result.transaction('files', 'readwrite'); for (const [n, text] of Object.entries(texts)) t.objectStore('files').put({ text, version: 'v1' }, n); t.oncomplete = () => { r.result.close(); res(); }; t.onerror = rej; }; r.onerror = rej; });
    localStorage.setItem('serita.settings', JSON.stringify({ 'serita-init-file': 'local:init.el', 'view.emacsKeys': 'true', 'org-agenda-files': '("local:p.org")', 'diary-show-holidays-flag': 'nil', ...set }));
  }, [{ 'init.el': init, 'p.org': '* Paint\n** DONE Buy\n** TODO Sand\n** TODO Coat :later:\n* Garden\n** TODO Dig\n** TODO Plant\n' }, more]);
  await page.reload();
  if (await b('Run').waitFor({ timeout: 2500 }).then(() => true, () => false)) await b('Run').click();
  await page.waitForFunction(() => /Init file: 1 file/.test(document.querySelector('#message')?.textContent ?? ''));
  return page.locator('#message').textContent();
};
const rows = async (keys, command = 'org-agenda') => {
  await page.click('#editor'); await page.keyboard.press('Alt+x'); await page.keyboard.type(command); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  await page.keyboard.press(keys); await page.waitForTimeout(600);
  const out = await page.evaluate(() => [...document.querySelectorAll('.sheet.agenda .arow')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()));
  return { out, message: await page.locator('#message').textContent() };
};
ok(!/problem/.test(await open({})), 'the init file runs without a problem');
const first = await rows('1');
ok(first.out.length === 2 && /Sand/.test(first.out[0]) && /Dig/.test(first.out[1]), `the first open task of each project: ${first.out.join(' | ')}`);
await open({ 'org-agenda-skip-function-global': "'(org-agenda-skip-entry-if 'regexp \"Dig\")" });
const both = await rows('1');
ok(both.out.length === 1 && /Sand/.test(both.out[0]), `the global function counts as well: ${both.out.join(' | ')}`);
await open({ 'org-agenda-skip-function-global': "'(no-such-function)" });
const bad = await rows('1');
ok(bad.out.length === 0 && /Symbol’s function definition is void: no-such-function/.test(bad.message), `an error in the function is shown: ${bad.message}`);
await close();
process.exit(failed ? 1 : 0);
