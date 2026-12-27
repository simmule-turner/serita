// examples/first-steps.org and the "By touch" lines of the other examples, done on a phone-sized screen as they are written.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}firststeps: ${m}`); if (!c) failed++; };
const errors = [];
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 }, firstRun: true, timezoneId: 'America/New_York' })).newPage();
page.setDefaultTimeout(8000);
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
const sheet = page.locator('.sheet').last();
const tap = (name, exact = true) => sheet.getByRole('button', { name, exact }).first().click();
const title = (t) => page.locator('.ol-head .title', { hasText: t }).first().click();
const text = () => page.evaluate(() => document.getElementById('editor').value);
const msg = () => page.locator('#message').innerText();
/** Waits until the text (or the message) matches; what is folded shows as "..." in it. */
const has = async (re, read = text) => { for (let i = 0; i < 40; i++) { if (re.test(await read())) return true; await page.waitForTimeout(100); } console.log('      got:', (await read()).slice(-700)); return false; };
const gone = () => page.waitForFunction(() => !document.querySelector('.sheet'));
const step = async (name, f) => { try { ok(await f(), name); } catch (e) { ok(false, `${name}: ${e.message.split('\n')[0]}`); while (await page.locator('.sheet').count()) { await sheet.locator('button.dismiss').first().click(); await page.waitForTimeout(200); } } };
const outline = async () => { await page.click('#btn-view'); await sheet.getByRole('button', { name: /^Outline/ }).click(); await gone(); };
const sample = async (f) => { await page.click('#btn-files'); await tap('Sample documents'); await sheet.locator('.item', { hasText: f }).first().click(); await page.waitForFunction((n) => document.querySelector('.tab.current').textContent.includes(n), f); };
const command = async (words, label) => { await page.click('#btn-commands'); await sheet.locator('input').first().fill(words); await sheet.locator('.item', { hasText: label }).first().click(); };
const saveAs = async (name) => { await page.click('#btn-save'); const i = sheet.locator('input').last(); ok((await i.inputValue()) === 'untitled.org', 'the name box holds untitled.org'); await i.fill(name); await tap('Save'); await gone(); };
const weekOfFile = async () => { await page.click('#btn-agenda'); await tap(/To this file/, false); await tap(/Week or day/, false); await page.waitForFunction(() => /Week-agenda/.test(document.querySelector('.sheet')?.textContent ?? '')); };

await step('the first start lists first-steps.org first', async () => { await sheet.locator('.item').first().waitFor(); const t = await sheet.locator('.item').first().innerText(); await sheet.locator('.item').first().click(); return /first-steps\.org/.test(t) && /Start here/.test(t); });
await step('it opens in the Outline view', async () => { await page.locator('.ol-head').first().waitFor(); return true; });
await step('fold and open', async () => { const c = page.locator('.ol-head', { hasText: 'Things to do' }).locator('.chev'); const milk = page.locator('.ol-head .title', { hasText: 'Buy milk' }); await c.click(); await milk.waitFor({ state: 'hidden' }); await c.click(); await milk.waitFor(); const box = page.locator('.ol-line', { hasText: /^\s*- \[ \] find the number/ }); const hidden = !(await box.isVisible()); await c.click(); await box.waitFor(); return hidden; });
await step('finish a task', async () => { await page.locator('.ol-head', { hasText: 'Buy milk' }).locator('.st').click(); return /\*\* DONE Buy milk/.test(await text()); });
await step('tick a box', async () => { const box = page.locator('.ol-line', { hasText: /^\s*- \[ \] find the number/ }).locator('.box'); await box.evaluate((e) => e.scrollIntoView({ block: 'center' })); await box.click(); return has(/TODO Call Ada \[1\/2\]/); });
await step('a date', async () => { await title('Call Ada'); await tap(/Add$/, false); await tap(/^Scheduled/, false); await tap('Today'); await tap('Set'); return has(/TODO Call Ada \[1\/2\]\nSCHEDULED: <\d{4}-\d\d-\d\d \w{3}>/); });
await step('a new task', async () => { await title('Buy milk'); await tap('TODO heading'); await sheet.locator('textarea').fill('Water the plants'); await tap('OK'); await gone(); return /\*\* TODO Water the plants/.test(await text()); });
await step('find', async () => { await page.click('#btn-find'); await page.keyboard.type('lamp'); await page.locator('button:visible', { hasText: '▼' }).last().click(); await page.locator('button:visible', { hasText: '✕' }).last().click(); return true; });
await step('save', async () => { await saveAs('first-steps.org'); return has(/Wrote local:first-steps\.org/, msg); });
await step('the agenda', async () => { await weekOfFile(); await sheet.getByText('Call Ada').first().click(); await gone(); return true; });
await step('capture', async () => { await command('capture', /^Capture/); await tap(/Task/, false); await sheet.locator('textarea').fill('* TODO Buy bread'); await tap('Save'); return has(/Captured to \.notes/, msg); });

await step('weekly-review.org: the week of the file', async () => {
  await sample('weekly-review.org'); await saveAs('weekly-review.org'); await weekOfFile(); await tap('Calendar');
  for (let i = 0; i < 60 && !/November 2026/.test(await sheet.innerText()); i++) await tap('Earlier');
  await tap('23 November 2026'); await tap('Agenda'); await tap('Week'); await page.waitForTimeout(300);
  const t = await sheet.innerText(); await sheet.locator('button.dismiss').first().click(); await gone();
  return /W48/.test(t) && ['Plan the week', 'Team meeting', 'Submit the expense report', 'Water the plants', 'Call the bank'].every((x) => t.includes(x));
});
await step('refile-archive.org: refile and archive to sibling', async () => {
  await sample('refile-archive.org'); await title('Call the plumber'); await sheet.getByText('Refile', { exact: true }).click(); await tap('Refile'); await tap('Projects'); await gone();
  await title('Buy stamps'); await sheet.getByText('Archive', { exact: true }).click(); await tap('To sibling'); await gone();
  const t = await text(); return /\*\* Alpha\n\*\* Call the plumber/.test(t) && /\*\* Archive +:ARCHIVE:/.test(t);
});
await step('logging.org: a note, a new date, no date', async () => {
  await sample('logging.org'); await page.locator('.ol-head .st').first().click(); await sheet.locator('textarea').fill('sent'); await tap('Save'); await gone();
  await title('Water the plants'); await sheet.locator('.chip', { hasText: '2026-12-01' }).click(); await tap('8 December 2026'); await tap('Set'); await gone();
  await title('Drop the schedule'); await sheet.locator('.chip', { hasText: '2026-12-01' }).click(); await tap('Remove'); await gone();
  return (await has(/<2026-12-08 Tue \+1w>/)) && (await has(/\* DONE Write the report\nCLOSED: .*\n:LOGBOOK:/)) && !/Drop the schedule\nSCHEDULED/.test(await text());
});
await step('clocking.org: clock in and out, an effort', async () => {
  await sample('clocking.org'); await title('Write the summary'); await tap('Clock in'); await gone(); await title('Write the summary'); await tap('Clock out'); await gone();
  await title('Write the notes'); await tap(/Add$/, false); await tap(/^Effort/, false); await sheet.getByText('Set effort').waitFor(); return true;
});
while (await page.locator('.sheet').count()) { await sheet.locator('button.dismiss').first().click(); await page.waitForTimeout(200); }
await step('search-replace.org: replace', async () => {
  await sample('search-replace.org'); await command('replace', /^Replace\s*query/);
  const enter = async (t) => { await page.keyboard.type(t); await page.locator('button:visible[aria-label=Accept]').last().click(); await page.waitForTimeout(150); };
  await enter('dog'); await enter('cat'); await page.keyboard.type('!'); await page.waitForTimeout(200);
  return /lazy cat\. The cat sleeps/.test(await text());
});
await step('todo-states.org: a Before in a tab of its own', async () => {
  await sample('todo-states.org'); if (!(await page.locator('#outline').isVisible())) await outline();
  await page.locator('#outline').getByText('Water the plants').first().click(); await tap('Edit code'); await gone();
  const opened = await has(/^\* TODO Water the plants\nSCHEDULED: <2026-10-05 Mon \+1w>\n$/); await page.click('#btn-commands'); await page.keyboard.type('org-todo'); await page.locator('button:visible[aria-label=Accept]').last().click(); return opened && has(/^\* TODO Water the plants\nSCHEDULED: <2026-10-12 Mon \+1w>\n[^]*- State "DONE"/);
});
await step('editing.org: sort, indent, promote and move on the lists and headings of a file', async () => {
  await page.click('#btn-files'); await tap('New'); await gone(); await page.locator('#editor').waitFor(); // an empty file opens as text
  await page.fill('#editor', '* A\n** B\n** C\n- pear\n- apple\n'); await outline();
  await title('C'); await tap('Move up'); await title('C'); await tap('Promote'); await page.waitForTimeout(200);
  await page.locator('.ol-line', { hasText: 'apple' }).click(); await sheet.getByText('Sort', { exact: true }).click(); await tap('Alphabetically'); await gone();
  const sorted = await has(/^\* C\n- apple\n- pear\n\*\* B$/m);
  await page.locator('.ol-line', { hasText: 'pear' }).click(); await tap('Indent'); return sorted && has(/- apple\n {2}- pear/);
});
ok(errors.length === 0, `no page errors ${errors.join(' | ')}`);
await close();
process.exit(failed ? 1 : 0);
