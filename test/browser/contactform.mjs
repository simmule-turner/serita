// Edit contact in headless Chrome: a tree contact's form shows every field it has, and a change is written to that field.
import { start } from './harness.mjs';
import { importVcf } from '../../core/vcard.js';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}contactform: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const btn = (n) => sheet.getByRole('button', { name: n, exact: true });
const vcf = 'BEGIN:VCARD\nVERSION:3.0\nFN:Ann Lee\nN:Lee;Ann;;;\nEMAIL;TYPE=home:ann@x.org\nTEL;TYPE=cell:555 0101\nTEL:555 0102\nADR;TYPE=home:;;1 Main St;Town;ST;12345;USA\nBDAY:1990-04-02\nNOTE:Met at the fair\\, likes tea\nORG:Acme\nTITLE:Chief\nX-FOO:bar\nPHOTO;VALUE=uri:http://x/p.png\nEND:VCARD\n';
const out = importVcf(vcf, { style: 'tree' });
await page.fill('#editor', typeof out === 'string' ? out : out.text);
await page.click('#btn-files'); await btn('Save as').click(); await sheet.getByLabel('File name').fill('people.org'); await btn('Save').click();
await page.waitForFunction(() => document.getElementById('message').textContent.startsWith('Wrote'));
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('serita.settings') ?? '{}'); s['org-contacts-files'] = 'people.org'; localStorage.setItem('serita.settings', JSON.stringify(s)); });
await page.reload(); await page.waitForSelector('.tab.current');
await page.click('#btn-view'); await btn('Contacts').click();
await page.locator('.sheet.agenda .crow').first().click();
await btn('Edit').click();
const form = await sheet.last().locator('label.field').evaluateAll((els) => els.map((l) => [l.querySelector('.cap').textContent, l.querySelector('input,textarea').value]));
for (const [k, v] of [['Phone', '555 0102'], ['Cell', '555 0101'], ['Address (home)', ';;1 Main St;Town;ST;12345;USA'], ['Note', 'Met at the fair, likes tea'], ['Organization', 'Acme'], ['Job title', 'Chief'], ['Email (home)', 'ann@x.org'], ['Birthday', '1990-04-02']]) {
  ok(form.some(([c, x]) => c === k && x === v), `the form shows ${k}`);
}
ok(form.some(([c, x]) => /foo/i.test(c) && x === 'bar'), 'the form shows a field it has no name for (X-FOO)');
ok(form.some(([c, x]) => /photo/i.test(c)), 'the form shows the photo field');
const caps = form.map(([c]) => c);
const at = (re) => caps.findIndex((c) => re.test(c));
ok(at(/^Email \(home\)/) < at(/^Email \(work\)/) || at(/^Email \(work\)/) < 0, 'home e-mail comes before work e-mail');
ok(at(/^Note/) > at(/^Address/) && at(/^Photo/) > at(/^Note/) && at(/^Photo/) === caps.length - 1, `the note and the photo are last (${caps.join(', ')})`);
ok(!caps.some((c, i) => form[i][1] === '' && c !== 'Name'), 'the form shows only fields that hold something');
ok(await btn('Add field').count() === 1, 'Add field is offered');

await sheet.last().getByLabel('Note', { exact: true }).fill('Changed note');
await sheet.last().getByLabel('X foo', { exact: true }).fill('baz');
await btn('Save').click();
await page.waitForTimeout(300);
const body = await page.evaluate(() => document.getElementById('editor').value);
ok(/\*\* Changed note\n:PROPERTIES:\n:FIELDTYPE: note/.test(body) && /\*\* baz\n:PROPERTIES:\n:FIELDTYPE: x-foo/.test(body) && !/Met at the fair/.test(body), 'the changes go to the note and the extra field as headings of the tree');
ok(errors.length === 0, `no page errors ${errors.join('; ')}`);
await close();
process.exit(failed ? 1 : 0);
