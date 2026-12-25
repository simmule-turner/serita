// org-map-entries through other files: a source block reads and changes the agenda files, which open as changed buffers; an export hook and a clock hook too; an error changes none.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}mapentries: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
page.setDefaultTimeout(8000);
page.on('pageerror', (e) => ok(false, `page error ${e.message}`));
const s = page.locator('.sheet'); const b = (n) => s.last().getByRole('button', { name: n, exact: true });
const init = `(add-hook 'org-export-before-processing-functions
  (lambda (backend) (goto-char (point-max))
    (insert "\\nOpen: " (mapconcat #'identity (org-map-entries (lambda () (org-get-heading t t t t)) "/!" 'agenda) ", ") "\\n")))
(add-hook 'org-clock-in-hook (lambda () (org-map-entries (lambda () (org-entry-put nil "SEEN" "yes")) "x" '("two.org"))))
(defun my-titles (name) (mapconcat #'identity (org-map-entries (lambda () (org-get-heading t t t t)) nil (list (concat name ".org"))) "+"))
(defun my-place () (org-map-entries (lambda () (org-toggle-tag "seen" 'on)) nil (list (concat "l" "ist.org"))) (goto-char (point-max)))
(setq org-capture-templates '(("j" "Job" plain (file+function "inbox.org" my-place) "- %(my-titles \\"list\\") %?" :immediate-finish t)))`;
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
await page.evaluate(async (texts) => {
  await new Promise((res, rej) => { const r = indexedDB.open('serita-local', 1); r.onsuccess = () => { const t = r.result.transaction('files', 'readwrite'); for (const [n, text] of Object.entries(texts)) t.objectStore('files').put({ text, version: 'v1' }, n); t.oncomplete = () => { r.result.close(); res(); }; t.onerror = rej; }; r.onerror = rej; });
  localStorage.setItem('serita.settings', JSON.stringify({ 'serita-init-file': 'local:init.el', 'view.emacsKeys': 'true', 'org-confirm-babel-evaluate': 'nil', 'org-agenda-files': '("local:one.org" "local:two.org")' }));
}, { 'init.el': init, 'one.org': '* TODO Aaa :x:\n** Bbb\n', 'two.org': '* Ccc\n* TODO Ddd :x:\n', 'list.org': '* Red\n* Blue\n', 'inbox.org': '* Inbox\n' });
await page.reload();
await b('Run').click();
await page.waitForFunction(() => /Init file: 1 file/.test(document.querySelector('#message')?.textContent ?? ''));
const said = () => page.locator('#message').textContent();
const tabs = () => page.locator('.tab').allInnerTexts();
const saved = (name) => page.evaluate((n) => new Promise((res) => { const r = indexedDB.open('serita-local', 1); r.onsuccess = () => { const q = r.result.transaction('files').objectStore('files').get(n); q.onsuccess = () => { r.result.close(); res(q.result.text); }; }; }), name);
const block = async (code) => {
  await page.fill('#editor', `* TODO Here\n#+begin_src emacs-lisp\n${code}\n#+end_src\n`); await page.waitForTimeout(300);
  await page.evaluate(() => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(16, 16); });
  await page.keyboard.press('Alt+x'); await page.keyboard.type('org-babel-execute-src-block'); await page.waitForTimeout(150); await page.keyboard.press('Enter'); await page.waitForTimeout(900);
  return page.inputValue('#editor');
};
await page.evaluate(() => { document.getElementById('message').textContent = ''; });
const read = await block("(org-map-entries (lambda () (list (org-get-heading t t t t) (file-name-nondirectory (buffer-file-name)))) \"x\" 'agenda)");
ok(/Aaa.*one\.org/.test(read) && /Ddd.*two\.org/.test(read), `a block lists the entries of the agenda files: ${read.split('#+RESULTS:')[1] ?? await said()}`);
ok((await tabs()).length === 1, 'reading opens no file');
const bad = await block("(org-map-entries (lambda () (org-todo \"DONE\") (when (equal (org-get-heading t t t t) \"Ddd\") (error \"Boom\"))) \"x\" 'agenda)");
ok(!/RESULTS/.test(bad) && /Boom/.test(await said()) && (await tabs()).length === 1, 'an error changes no file');
await block("(length (org-map-entries (lambda () (org-todo \"DONE\")) \"x\" '(\"one.org\")))");
ok(/one\.org/.test(await said()) && (await tabs()).length === 2, `a changed file opens in a tab: ${await said()}`);
ok(/^\*scratch\*/.test(await page.locator('.tab.current').innerText()) && /^\* TODO Here/.test(await page.inputValue('#editor')), 'the buffer the block is in stays in front');
ok((await saved('one.org')).startsWith('* TODO Aaa'), 'and is not saved');
await page.click('#btn-menu'); await b('Export').click();
await s.last().getByRole('button', { name: /Format/ }).click(); await b('HTML').click(); await b('Export').click();
const html = await page.locator('iframe.export-preview').getAttribute('srcdoc');
ok(/Open: Ddd\b/.test(html) && !/Open:.*Aaa/.test(html), 'an export hook reads the files, with changes that are not saved yet');
for (let i = 0; i < 6 && await s.count(); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); }
await page.fill('#editor', '* TODO Here\n'); await page.waitForTimeout(300);
await page.click('#editor'); await page.keyboard.press('Alt+x'); await page.keyboard.type('org-clock-in'); await page.keyboard.press('Enter'); await page.waitForTimeout(1000);
ok((await tabs()).length === 3, `a clock hook changes a file: ${await said()}`);
await page.locator('.tab .title', { hasText: 'one.org' }).first().click(); await page.waitForTimeout(300);
ok(/^\* DONE Aaa/.test(await page.inputValue('#editor')), 'the tab shows the change');
await page.locator('.tab .title', { hasText: 'two.org' }).first().click(); await page.waitForTimeout(300);
ok(/:SEEN:\s+yes/.test(await page.inputValue('#editor')), 'and so does the one the hook changed');
// file names that Lisp makes: the run starts again once the file is read, and does everything once
await page.locator('.tab .title', { hasText: 'scratch' }).first().click();
await block('(setq my-runs 0)');
const made = await block('(setq my-runs (1+ my-runs))\n(list my-runs (length (org-map-entries (lambda () (point)) nil (list (concat "li" "st.org")))))');
ok(/RESULTS:\n\| 1 \| 2 \|/.test(made), `a file name made in the Lisp is read, and the block counts once: ${made.split('#+RESULTS:')[1] ?? await said()}`);
await page.click('#editor'); await page.keyboard.press('Alt+x'); await page.keyboard.type('org-capture'); await page.keyboard.press('Enter'); await page.waitForTimeout(500);
await s.last().getByRole('button', { name: /Job/ }).click(); await page.waitForTimeout(1200);
ok(/Captured to inbox\.org; changed, not saved: local:list\.org/.test(await said()), `a capture goes through files: ${await said()}`);
await page.locator('.tab .title', { hasText: 'inbox.org' }).first().click(); await page.waitForTimeout(300);
ok(await page.locator('.tab .title', { hasText: 'inbox.org' }).first().getAttribute('title') === 'local:inbox.org', 'the target file opens under its full name, so it is never open twice');
ok(/^\* Inbox\n- Red\+Blue/.test(await page.inputValue('#editor')), `with what its %(...) found: ${JSON.stringify(await page.inputValue('#editor'))}`);
await page.locator('.tab .title', { hasText: 'list.org' }).first().click(); await page.waitForTimeout(300);
ok(/Red\s+:seen:\n\* Blue\s+:seen:/.test(await page.inputValue('#editor')) && await saved('list.org') === '* Red\n* Blue\n', 'and its target function changed the file, not saved');
await close();
process.exit(failed ? 1 : 0);
