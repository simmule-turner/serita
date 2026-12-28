// Several agenda views open at once (org-agenda-sticky): each stays as it was made until it is refreshed or closed (conformance 0.1.268, "sticky").
import { start } from './harness.mjs';
const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}stickyagenda: ${m}`); if (!c) failed++; };
const ctx = await browser.newContext({ viewport: { width: 393, height: 780 } });
const page = await ctx.newPage();
page.setDefaultTimeout(6000);
page.on('pageerror', (e) => ok(false, `page error ${e.message}`));
const doc = '* TODO One :home:\n* TODO Two\n* TODO Three :home:\npaper\n* TODO Four\n';
await page.addInitScript(() => {
  if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'view.emacsKeys': 'true', 'org-agenda-files': '("local:home.org")' }));
});
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
const s = page.locator('.sheet'); const b = (n) => s.last().getByRole('button', { name: n });
await page.fill('#editor', doc); await page.click('#btn-files'); await b('Save as').click(); await s.last().getByLabel('File name').fill('home.org'); await b(/^Save$/).click(); await page.waitForTimeout(400);
const key = async (...ks) => { for (const k of ks) { await page.keyboard.press(k); await page.waitForTimeout(170); } };
const msg = () => page.locator('#message').textContent();
const cur = () => page.evaluate(() => document.querySelector('.sheet.agenda .arow.current')?.innerText.replace(/\s+/g, ' ').trim() ?? null);
const rows = () => page.evaluate(() => [...document.querySelectorAll('.sheet.agenda .arow')].map((r) => /One|Two|Three|Four/.exec(r.innerText)?.[0]).join(' '));
const shown = () => page.locator('.sheet.agenda').count();
const title = () => page.evaluate(() => document.querySelector('.sheet.agenda')?.innerText.slice(0, 160).replace(/\s+/g, ' ') ?? null);
// held C-c stays copy in the text, so the menu opens by its name there
const menu = async (...ks) => { if (await shown()) await key('Control+c', 'a'); else { await page.click('#editor'); await key('Alt+x'); await page.keyboard.type('org-agenda'); await key('Enter'); } await page.waitForTimeout(200); await key(...ks); };
const HINT = 'Sticky Agenda buffer, use ‘r’ to refresh';

await page.click('#editor');
await menu('*'); ok((await msg()) === 'Sticky agenda enabled' && /Keep views open\s*On/.test(await s.last().innerText()), `* in the menu turns it on and the menu stays (${await msg()})`);
await key('t'); await page.waitForSelector('.arow'); ok((await rows()) === 'One Two Three Four', `the TODO list (${await rows()})`);
await key('n', 'n'); const at = await cur();
await key('q'); ok(!(await shown()), 'q leaves the agenda');
await menu('t'); await page.waitForTimeout(300); ok((await msg()) === HINT && (await cur()) === at, `t shows it as it was, with its row (${await msg()}; ${await cur()} / ${at})`);
await menu('a'); await page.waitForTimeout(300); ok(!(await rows()).includes('One') && !!(await shown()), `C-c a in a view opens another (${await rows()})`);
await key('q'); await page.waitForTimeout(300); ok((await cur()) === at, `q goes back to the one below (${await cur()})`);
await menu('Escape'); await page.waitForTimeout(300); ok((await cur()) === at, `a menu left without a pick leaves the view (${await cur()})`);
await key('q'); ok(!(await shown()), 'q again goes back to the text');

// an edit in the file does not change a kept view until r
await page.fill('#editor', `* TODO Zero\nline\n${doc.replace('* TODO Four', '* DONE Four')}`); await page.waitForTimeout(200); await page.click('#editor');
await menu('t'); await page.waitForTimeout(300); ok((await rows()) === 'One Two Three Four' && !(await title()).includes('Zero'), `an edit in the file does not show (${await rows()})`);
await key('Tab'); await page.waitForTimeout(400);
const line = await page.evaluate(() => { const e = document.getElementById('editor'); return e.value.slice(0, e.selectionStart).split('\n').length - 1 + ':' + e.value.split('\n')[e.value.slice(0, e.selectionStart).split('\n').length - 1]; });
ok(/^\d+:\* TODO (Two|Three)/.test(line), `an entry still leads to its heading (${line})`);
await page.click('#back'); await page.waitForTimeout(400); ok((await rows()) === 'One Two Three Four', `Back shows the kept view (${await rows()})`);
await key('r'); await page.waitForTimeout(400); ok((await rows()).trim() === 'One Two Three' && (await title()).includes('Zero'), `r makes it again (${await rows()} / ${await title()})`);

// the Open views list
await menu('m'); await page.waitForTimeout(200); await page.keyboard.type('home'); await key('Enter'); await page.waitForTimeout(400); ok((await rows()) === 'One Three', `a tag search is a view of its own (${await rows()})`);
await b('Views').click(); await page.waitForTimeout(200); ok(/Open views\s*3\s*›/.test(await s.last().innerText()), `Views counts them (${(await s.last().innerText()).replace(/\s+/g, ' ')})`);
await b(/^Open views/).click(); await page.waitForTimeout(200); const list = (await s.last().innerText()).replace(/\s+/g, ' ');
ok(/Tags: home \d\d:\d\d ✓/.test(list) && list.includes('TODO list') && list.includes('Close Refresh'), `the list (${list})`);
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
await b(/^TODO list/).click(); await page.waitForTimeout(400); ok((await rows()).trim() === 'One Two Three', `a tap shows one (${await rows()})`);
await b('Views').click(); await b(/^Open views/).click(); await b(/^Close$/).click(); await page.waitForTimeout(400); ok((await rows()) === 'One Three', `Close uncovers the one below (${await rows()})`);
await key('Control+u', 'r'); await page.waitForTimeout(200); ok((await page.evaluate(() => document.activeElement.value)) === 'home', 'C-u r asks for the match again, with the one it has'); await page.evaluate(() => document.activeElement.select()); await page.keyboard.type('-home'); await key('Enter'); await page.waitForTimeout(400); ok((await rows()).trim() === 'Two Four', `and shows it (${await rows()})`);
await key('x'); await page.waitForTimeout(300); if (await shown()) await key('q'); if (await shown()) await key('q');
ok(!(await shown()), 'x closes the view');

// marks and the span stay with their view; an argument and a heading that is gone make it again
await menu('t'); await key('n', 'm'); const marks = () => page.locator('.sheet.agenda .arow.marked, .sheet.agenda .arow [aria-checked=true], .sheet.agenda .arow input:checked').count();
const had = await marks(); await menu('a'); await key('d'); await page.waitForTimeout(300); const day = await title(); await key('q');
await page.waitForTimeout(300); ok(had > 0 && (await marks()) === had, `marks stay with their view (${had}, ${await marks()})`);
await menu('a'); await page.waitForTimeout(300); ok((await title()) === day && day.includes('Day-agenda'), `the span too (${await title()})`);
await key('q'); await key('q'); if (await shown()) await key('q');
await page.fill('#editor', '* TODO Two\n* TODO Four\n'); await page.waitForTimeout(200);
await menu('t'); await page.waitForTimeout(300); ok((await rows()) === 'Two Four', `with a heading gone the view is made again (${await rows()})`);
await key('q');
await menu('<', 't'); await page.waitForTimeout(300); ok((await msg()) === HINT && !(await title()).includes('only'), `a limit is not for a view that is kept (${await msg()})`);
await key('q'); await menu('<', '#'); await page.waitForTimeout(300); ok((await title()).includes('only'), `a view made with one keeps it (${await title()})`);
await key('q'); await menu('#'); await page.waitForTimeout(300); ok((await title()).includes('only'), `also when it is shown again (${await title()})`);
await key('q'); if (await shown()) await key('q');

// off closes them all
await menu('*'); ok((await msg()) === 'Sticky agenda disabled', `* turns it off (${await msg()})`);
await key('t'); await page.waitForTimeout(300); ok((await msg()) !== HINT && (await rows()).trim() === 'Two Four', 'then each view is made new');
await b('Views').click(); await page.waitForTimeout(200); ok(/Open views\s*Off\s*›/.test(await s.last().innerText()), 'Views says Off');
await close(); process.exit(failed ? 1 : 0);
