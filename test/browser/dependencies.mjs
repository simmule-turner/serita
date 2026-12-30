// org-enforce-todo-dependencies and org-enforce-todo-checkbox-dependencies in headless Chrome: C-c C-t on a heading with open work below it says why it cannot finish, as Emacs does, and a heading with nothing open finishes (conformance 0.1.195 to 0.1.198).
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}dependencies: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
async function run(text, settings, line = 0) {
  await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
  await page.evaluate((s) => { localStorage.setItem('serita.settings', JSON.stringify(s)); }, settings);
  await page.reload(); await page.waitForSelector('.tab.current');
  if (!(await page.locator('#editor').isVisible())) { await page.click('#btn-view'); await page.getByRole('button', { name: 'Emacs', exact: true }).click(); }
  await page.fill('#editor', text);
  await page.evaluate((n) => { const e = document.getElementById('editor'); e.focus(); const i = e.value.split('\n').slice(0, n).join('\n').length + (n ? 1 : 0); e.setSelectionRange(i, i); }, line);
  await page.click('#godbtn');
  for (const k of ['c', 't']) await page.keyboard.press(k);
  await page.waitForTimeout(300);
  return { text: await page.evaluate(() => document.getElementById('editor').value), msg: await page.evaluate(() => document.getElementById('message').textContent) };
}
const KW = '#+TODO: TODO | DONE\n';
const DEP = { 'org-enforce-todo-dependencies': 't' };
let r = await run(KW + '* TODO Parent\n** TODO Child\n', DEP, 1);
ok(r.text.includes('* TODO Parent') && r.msg === 'TODO state change from TODO to DONE blocked (by "TODO Child")', `an open child blocks (${r.msg})`);
r = await run(KW + '* TODO Parent\n** DONE Child\n', DEP, 1);
ok(r.text.includes('* DONE Parent'), 'a done child does not');
r = await run(KW + '* TODO Parent\n** TODO Child\n', {}, 1);
ok(r.text.includes('* DONE Parent'), 'with the setting off the parent finishes');
r = await run(KW + '* TODO Parent\n- [ ] one\n', { 'org-enforce-todo-checkbox-dependencies': 't' }, 1);
ok(r.text.includes('* TODO Parent') && /blocked \(by contained checkboxes\)/.test(r.msg), `an unchecked box blocks (${r.msg})`);
r = await run(KW + '* TODO Parent\n- [X] one\n', { 'org-enforce-todo-checkbox-dependencies': 't' }, 1);
ok(r.text.includes('* DONE Parent'), 'checked boxes do not');
r = await run(KW + '* TODO Parent\n:PROPERTIES:\n:ORDERED: t\n:END:\n** TODO Zed\n** TODO Yak\n', DEP, 6);
ok(r.text.includes('** TODO Yak') && /blocked \(by "\*\* TODO Zed"\)/.test(r.msg), `an earlier open sibling blocks under :ORDERED: (${r.msg})`);
ok(errors.length === 0, `no page errors ${errors.join(' | ')}`);
await close();
if (failed) process.exit(1);
