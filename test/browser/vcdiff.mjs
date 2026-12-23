// C-x v = (vc-diff) on a file in the GitHub repository: the saved file against the latest commit, and with C-u two revisions; other storage says it has no version control.
import { start, godKeys } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}vcdiff: ${m}`); if (!c) failed++; };
const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
const sha = (n) => n.toString(16).padStart(40, '0');
const history = [{ sha: sha(1), text: '* A\none\n', subject: 'first' }, { sha: sha(2), text: '* A\none\ntwo\n', subject: 'second' }, { sha: sha(3), text: '* A\none\nTWO\nthree\n', subject: 'third' }];
const b64 = (t) => Buffer.from(t, 'utf8').toString('base64');
await context.route('https://api.github.com/**', async (route) => {
  const u = new URL(route.request().url());
  const json = (status, body) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(body) });
  if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
  if (u.pathname === '/repos/me/org/git/ref/heads/main') return json(200, { object: { type: 'commit', sha: history.at(-1).sha } });
  if (u.pathname.includes('/git/trees')) return json(200, { truncated: false, tree: [{ path: 'a.org', type: 'blob', sha: 'blob03', size: 20 }] });
  const m = /^\/repos\/me\/org\/(contents|commits)(?:\/(.*))?$/.exec(u.pathname);
  if (!m) return json(404, { message: 'Not Found' });
  if (m[1] === 'commits' && m[2] === undefined) return json(200, [...history].reverse().map((c) => ({ sha: c.sha, commit: { message: c.subject, committer: { date: `2026-12-${String(10 + Number(c.sha.at(-1))).padStart(2, '0')}T17:12:00Z` } } })));
  if (m[1] === 'commits') { const ref = decodeURIComponent(m[2]); const c = ref === 'main' ? history.at(-1) : history.find((x) => x.sha === ref); return c ? json(200, { sha: c.sha, files: [{ filename: 'a.org', additions: 3, deletions: 1 }] }) : json(422, { message: 'No commit found' }); }
  if (route.request().method() === 'PUT') {
    const body = route.request().postDataJSON();
    history.push({ sha: sha(history.length + 1), text: Buffer.from(body.content, 'base64').toString('utf8'), subject: body.message });
    return json(200, { content: { path: 'a.org', sha: `blob${history.length}` }, commit: { message: body.message } });
  }
  const ref = u.searchParams.get('ref');
  const c = ref === 'main' ? history.at(-1) : history.find((x) => x.sha === ref);
  if (!c || decodeURIComponent(m[2]) !== 'a.org') return json(404, { message: 'Not Found' });
  return json(200, { type: 'file', encoding: 'base64', path: 'a.org', sha: `blob${c.sha.slice(-2)}`, content: b64(c.text) });
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
await page.evaluate(() => {
  localStorage.setItem('serita.settings', JSON.stringify({ 'github.owner': 'me', 'github.repo': 'org', 'github.branch': 'main', 'emacs.keys': true }));
  localStorage.setItem('serita.secrets', JSON.stringify({ 'github.token': 'tok' }));
});
await page.reload();
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const btn = (n) => sheet.last().getByRole('button', { name: n, exact: typeof n === 'string' });
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click(); await btn(/Emacs keys/).click(); await btn('On').click(); await btn('Save').click();
await btn('‹ Settings').click().catch(() => {}); await btn('Dismiss').click().catch(() => {});
const message = () => page.locator('#message').textContent();
const prompt = () => page.locator('#findbar .prompt').textContent();
const { ctrl, plain } = godKeys(page);
const run = async () => { await ctrl('x'); await plain('v'); await plain('='); await page.waitForTimeout(400); };

await page.fill('#editor', 'plain\n');
await run();
ok(/No VC backend is responsible/.test(await message()), `a buffer with no file: ${await message()}`);

await page.click('#btn-files'); await btn('Open').click(); await page.waitForTimeout(400); await btn(/Change/).click(); await page.waitForTimeout(300); await btn(/GitHub/).click(); await page.waitForTimeout(500); await btn(/^a.org/).click();
await page.waitForFunction(() => document.querySelector('.tab.current .title')?.textContent === 'a.org', null, { timeout: 5000 }).catch(() => {});
ok((await page.locator('.tab.current .title').textContent()) === 'a.org', 'the file opens from GitHub');
ok((await page.inputValue('#editor')) === history.at(-1).text, 'with the newest text');
await run();
ok(/No changes between working revision and workfile/.test(await message()), `no changes: ${await message()}`);

history.push({ sha: sha(4), text: `${history.at(-1).text}remote\n`, subject: 'fourth' }); // someone else pushed after this copy was read
await run();
ok(/Finding changes in/.test(await message()), `with changes: ${await message()}`);
ok((await page.locator('.tab.current .title').textContent()) === '*vc-diff*', 'the *vc-diff* tab opens');
const text = await page.inputValue('#editor');
ok(text.startsWith('diff --git a/a.org b/a.org\nindex ') && / 100644\n--- a\/a.org\n\+\+\+ b\/a.org\n@@ /.test(text) && /^-remote$/m.test(text), `git's form: ${JSON.stringify(text.slice(0, 160))}`);
await page.locator('#editor').click(); await page.keyboard.type('zzz');
ok((await page.inputValue('#editor')) === text, 'it is read-only: typing changes nothing');

const cu = async () => { await page.locator('.tab', { hasText: 'a.org' }).first().click(); await ctrl('u'); await ctrl('x'); await plain('v'); await plain('='); };
const rows = () => page.locator('.sheet').last().locator('.item.rev');
await cu();
await page.waitForFunction(() => /Older revision/.test(document.querySelector('#layer .sheet')?.textContent ?? ''));
ok((await rows().count()) === 4, `the older revision is a list of the four commits: ${await rows().count()}`);
await page.waitForFunction(() => /\+3\s*−1/.test(document.querySelector('#layer .sheet .item.rev')?.textContent ?? ''), null, { timeout: 4000 }).catch(() => {});
const first = await rows().first().innerText();
ok(/Dec \d+, \d\d:\d\d/.test(first) && /\+3\s*−1/.test(first) && /ago|today|yesterday/.test(first) && /^0{7}/m.test(first), `a row has the date and time, the changed lines, the age and the id: ${JSON.stringify(first)}`);
ok(await rows().first().evaluate((e) => e.classList.contains('chosen')), 'the newest commit is the marked default');
ok(!/Update a.org/.test(first), 'the message Serita writes itself is not repeated');
await rows().nth(3).click();
await page.waitForFunction(() => /Newer revision/.test(document.querySelector('#layer .sheet')?.textContent ?? ''));
ok(/Current source/.test(await sheet.last().innerText()) && (await rows().nth(4).getAttribute('aria-disabled')) === 'true', 'the newer list starts with Current source and the older pick cannot be chosen again');
await rows().nth(3).click(); await page.waitForTimeout(500);
const two = await page.inputValue('#editor');
ok(/^\+two$/m.test(two) && /^diff --git/.test(two), `the two commits: ${JSON.stringify(two.slice(0, 120))}`);

await cu();
await page.waitForFunction(() => /Older revision/.test(document.querySelector('#layer .sheet')?.textContent ?? ''));
await btn(/Other revision/).click();
await page.waitForSelector('#findbar .prompt');
ok((await prompt()) === 'Older revision: ', 'Other revision asks for a name to type');
await page.keyboard.type('nosuch'); await page.keyboard.press('Enter');
await page.waitForFunction(() => /Newer revision/.test(document.querySelector('#layer .sheet')?.textContent ?? ''));
await rows().filter({ hasText: 'Current source' }).click(); await page.waitForTimeout(400);
ok(/^Failed \(status 128\): git --no-pager diff-index --exit-code -p nosuch  -- a.org$/.test(await message()), `an unknown revision: ${await message()}`);
// an unsaved edit: the question comes first, and again while the buffer is still modified
await page.locator('.tab', { hasText: 'a.org' }).first().click();
await page.fill('#editor', `${history.at(-1).text}edit\n`);
await run();
const asked = async () => page.waitForFunction(() => /Buffer a.org modified; save it\?/.test(document.querySelector('#layer .sheet')?.textContent ?? ''), null, { timeout: 3000 }).then(() => true, () => false);
ok(await asked(), 'an unsaved buffer is asked about');
await btn('No').click();
ok(await asked(), 'and asked once more while it is still modified');
await btn('No').click(); await page.waitForTimeout(500);
ok(/^Finding changes in/.test(await message()) && !/edit/.test(await page.inputValue('#editor')), `No keeps going with the saved copy, without the unsaved edit: ${await message()}`);
// a file on other storage
await page.click('#btn-files'); await btn('Save as').click(); await page.waitForTimeout(400);
await btn(/Change/).click(); await page.waitForTimeout(300); await btn('App storage').click(); await page.waitForTimeout(300);
await sheet.last().getByLabel('File name').fill('l.org');
await btn('Save').click();
await page.waitForFunction(() => /^Wrote local:l.org/.test(document.getElementById('message').textContent), null, { timeout: 5000 }).catch(() => {});
await run();
ok(/^File is not under version control$/.test(await message()), `local storage: ${await message()}`);
ok(errors.length === 0, `no page errors ${errors.join(' ')}`);
await close();
process.exit(failed ? 1 : 0);
