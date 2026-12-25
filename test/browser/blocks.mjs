// Custom agenda commands in headless Chrome: the command asks for a key, then shows each block under its header with the separator between.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}blocks: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 393, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
await page.fill('#editor', '#+TODO: TODO NEXT | DONE\n* NEXT First thing :work:\n* TODO Second thing\n* Plain\n');
await page.waitForTimeout(700);
const btn = (n) => page.locator('.sheet').last().getByRole('button', { name: n });
await page.click('#btn-files'); await btn('Save as').click(); await page.locator('.sheet').last().getByLabel('File name').fill('blk.org'); await btn('Save').click();
await page.waitForFunction(() => document.getElementById('message').textContent.startsWith('Wrote'));
await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('serita.settings') ?? '{}');
  s['view.emacsKeys'] = 'true';
  s['org-agenda-files'] = '("blk.org")';
  s['org-agenda-custom-commands'] = `(setq org-agenda-custom-commands '(("n" "Next and todo" ((todo "NEXT" ((org-agenda-overriding-header "Up next") (org-agenda-todo-keyword-format "%s:") (org-agenda-remove-tags t))) (todo "TODO" ((org-agenda-overriding-header "Later")))))))`;
  localStorage.setItem('serita.settings', JSON.stringify(s));
});
await page.reload(); await page.waitForSelector('.tab.current');
await page.click('#editor'); await page.keyboard.press('Alt+x'); await page.keyboard.type('org-agenda'); await page.keyboard.press('Enter');
await page.waitForTimeout(400);
const chooser = page.locator('.sheet').last();
ok(/Next and todo/.test(await chooser.innerText()), 'the chooser lists the command');
await page.keyboard.press('n'); await page.waitForTimeout(500); 
await page.waitForSelector('.sheet.agenda');
const a = page.locator('.sheet.agenda');
const t = await a.innerText();
ok(/Up next/.test(t) && /Later/.test(t), 'each block shows its overriding header');
ok(/First thing/.test(t) && /Second thing/.test(t) && !/Plain/.test(t), 'the entries of each block show');
ok(/NEXT: First thing/.test(t) && !/:work:/.test(t) && /TODO Second thing/.test(t), 'a block has its own agenda settings');
ok((await a.locator('.arow').count()) === 2, 'one row for each entry');
await a.locator('.arow').first().click();
await page.waitForTimeout(300);
ok(!(await page.locator('.sheet.agenda').count()), 'tapping a row leaves the agenda');
ok(errors.length === 0, `no page errors ${errors.join(' ')}`);
// a block with its own file, a blocked parent, a time in a heading and the clock report of the command
const put = async (name, text) => {
  await page.keyboard.press('Escape');
  await page.click('#btn-files'); await btn('New').click(); await page.waitForTimeout(300);
  await page.fill('#editor', text); await page.waitForTimeout(500);
  await page.click('#btn-files'); await btn('Save as').click(); await page.locator('.sheet').last().getByLabel('File name').fill(name); await btn('Save').click();
  await page.waitForFunction((n) => document.getElementById('message').textContent.includes(n), name);
};
await put('own.org', '* TODO Parent\n** TODO Child\n');
await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('serita.settings'));
  s['org-enforce-todo-dependencies'] = 't';
  s['org-agenda-custom-commands'] = `(setq org-agenda-custom-commands '(("f" "Own files" ((todo "" ((org-agenda-files '("own.org")))) (todo "NEXT") (agenda "" ((org-agenda-span 'day)))) ((org-agenda-start-with-clockreport-mode t)))))`;
  localStorage.setItem('serita.settings', JSON.stringify(s));
});
await page.reload(); await page.waitForSelector('.tab.current');
await page.click('#editor'); await page.keyboard.press('Alt+x'); await page.keyboard.type('org-agenda'); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
await page.keyboard.press('f'); await page.waitForSelector('.sheet.agenda');
const rows = await a.locator('.arow').evaluateAll((els) => els.map((e) => [e.querySelector('.atitle').textContent, e.classList.contains('blocked')]).filter(([title]) => /^(?:TODO|NEXT)/.test(title))); // a holiday of the day the test runs is not part of it
ok(JSON.stringify(rows) === JSON.stringify([['TODO Parent', true], ['TODO Child', false], ['NEXT First thing', false]]), `a block lists its own file, and a blocked entry is dimmed ${JSON.stringify(rows)}`);
ok(/Clock report/.test(await a.innerText()), 'the command shows its clock report');
await a.locator('.arow').nth(1).click(); await page.waitForTimeout(400);
ok(/own\.org/.test(await page.locator('.tab.current').innerText()), 'a row of that file opens it');
await close();
process.exit(failed ? 1 : 0);
