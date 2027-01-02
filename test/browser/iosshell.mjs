// The page inside the iOS shell, whose answers are played here as shells/BRIDGE.md gives them: what it calls itself, where the passwords are, copying, links, and what this version cannot do yet.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}iosshell: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 393, height: 791 }, hasTouch: true })).newPage(); page.setDefaultTimeout(5000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  if (window.top !== window) return; // the preview of an export
  const log = { clip: null, secrets: null, links: [], keys: [] }; window.__log = log; const no = (reason) => ({ available: false, reason });
  if (!localStorage.getItem('serita.secrets') && !sessionStorage.getItem('was')) { localStorage.setItem('serita.secrets', '{"github.token":"t0"}'); sessionStorage.setItem('was', '1'); }
  const answers = {
    hello: () => ({ platform: 'ios', version: '0.17.145+shell.0.1.0', key: 'k', capabilities: { links: { available: true }, clipboard: { available: true }, files: no('FILES LATER'), notify: no('ALERTS LATER') } }),
    'secrets.read': () => ({ text: log.secrets, lost: false }), 'secrets.info': () => ({ key: log.secrets ? 'Keychain' : null }), 'secrets.write': (a) => { log.secrets = a.text; return null; },
    'intents.take': () => [], 'clipboard.write': (a) => { log.clip = a.text; return null; }, 'clipboard.read': () => ({ text: log.clip ?? '' }),
    'links.open': (a) => { log.links.push(a.url); return null; }, 'links.openAll': (a) => { log.links.push(...a.urls); return { opened: a.urls.map((_, i) => i === 0) }; }, // the phone took the first one only
  };
  const postMessage = (text) => {
    const { id, method, args, key } = JSON.parse(text); if (method !== 'hello' && key !== 'k') log.keys.push(method);
    setTimeout(() => (answers[method] ? window.__seritaBridge.reply(id, true, answers[method](args)) : window.__seritaBridge.reply(id, false, { code: 'unavailable', message: 'FILES LATER', capability: 'files' })));
  };
  Object.defineProperty(window, 'webkit', { value: { messageHandlers: { serita: { postMessage } } }, configurable: true });
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('NotAllowedError')), readText: () => Promise.reject(new Error('NotAllowedError')) } });
});
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
const log = () => page.evaluate(() => window.__log); const top = page.locator('#layer .sheet').last(); const line = () => page.locator('#message').innerText();
const away = async () => { for (let i = 0; i < 6 && await page.locator('#layer .sheet').count(); i++) await page.keyboard.press('Escape'); };
ok(JSON.parse((await log()).secrets)['github.token'] === 't0' && await page.evaluate(() => localStorage.getItem('serita.secrets') === null), 'the token kept by an earlier version moves to the Keychain');
await page.click('#btn-menu'); ok((await top.locator('h2').innerText()).replace(/\s+/g, ' ') === 'Serita 0.17.145 iOS 0.1.0', `the Menu names it (${await top.locator('h2').innerText()})`); await away();
await page.fill('#editor', 'some text\nhttps://a.test and https://b.test'); await page.evaluate(() => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(0, 0); });
await page.keyboard.press('Control+k'); await page.waitForTimeout(150);
ok((await log()).clip === 'some text', `C-k puts the text on the phone's clipboard (${(await log()).clip}; ${await line()})`);
await page.evaluate(() => { const e = document.getElementById('editor'); e.setSelectionRange(17, 17); });
await page.click('#btn-commands'); await page.keyboard.type('open link'); await page.locator('button:visible[aria-label=Accept]').last().click();
await top.getByRole('button', { name: /^All links/ }).click(); await page.waitForTimeout(300);
ok((await log()).links.join(' ') === 'https://a.test https://b.test', 'both links go to the phone in one call');
const rows = await top.locator('.item').allInnerTexts();
ok(rows.length === 2 && /opened/.test(rows[0]) && !/opened/.test(rows[1]), `the one it did not open stays in the list (${rows.join(' | ').replace(/\n/g, ' ')})`);
await away();
await page.click('#btn-menu'); await top.getByRole('button', { name: /^Export/ }).click(); await page.waitForTimeout(200);
await top.locator('button.primary').last().click(); await top.getByRole('button', { name: 'Download' }).click(); await page.waitForTimeout(300);
ok(/FILES LATER/.test(await line()), `saving an export says why it cannot (${await line()})`);
ok((await log()).keys.length === 0, 'every request carries the key'); ok(errors.length === 0, `no errors (${errors.join('; ')})`);
await browser.close(); await close();
process.exit(failed ? 1 : 0);
