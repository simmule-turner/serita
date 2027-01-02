// Pictures of Serita in Safari on simulated iPhones, with the newest iOS of the Mac and the major version before it when it has both.
//   node tools/ios/pictures.mjs [folder]      needs a Mac with Xcode; .github/workflows/iphone.yml runs it on one of GitHub's
// The folder gets a picture of every screen in light and dark, index.html to look through them, report.txt and, from the UI test in tools/ios/keyboard, the real keyboard and how the sheets moved.
import { execFile, spawn } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { serve } from './server.mjs';

const PORT = 8123; // tools/ios/keyboard/Tests/KeyboardTests.swift opens it too
export const out = resolve(process.argv[2] ?? 'iphone-pictures');
export const run = promisify(execFile);
export const simctl = (...args) => run('xcrun', ['simctl', ...args], { maxBuffer: 1 << 26 });
const lines = []; const pictures = [];
const began = Date.now();
/** Each line with the minutes and seconds since the start, which show what a slow Mac spends its time on. */
export const say = (text) => { const s = Math.round((Date.now() - began) / 1000); const line = `${String(Math.floor(s / 60)).padStart(2)}:${String(s % 60).padStart(2, '0')} ${text}`; console.log(line); lines.push(line); };
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
let wrong = 0;
export const check = (good, line) => { if (!good) wrong++; say(`${good ? 'ok  ' : 'LOOK'} ${line}`); };

/** One plain iPhone for each of the two newest major versions of iOS, on the newest iOS that Xcode's own SDK (`sdk`, as 27.1) knows when there is one; with `duo` the newest folding one too. */
export function choose(devices, sdk = '999.0', duo = false) {
  const [top, last] = sdk.split('.').map(Number);
  const phones = Object.entries(devices).flatMap(([runtime, list]) => {
    const v = /iOS-(\d+)-(\d+)/.exec(runtime); if (!v) return [];
    const [major, minor] = [+v[1], +v[2]]; const known = major < top || (major === top && minor <= last);
    return list.filter((d) => d.isAvailable !== false && /^iPhone/.test(d.name)).map((d) => ({ ...d, major, minor, known, model: +(/^iPhone (\d+)$/.exec(d.name)?.[1] ?? 0) }));
  });
  const best = (l) => [...l].sort((a, b) => (b.model > 0) - (a.model > 0) || b.known - a.known || b.minor - a.minor || b.model - a.model)[0];
  const majors = [...new Set(phones.map((p) => p.major))].sort((a, b) => b - a).slice(0, 2);
  const folding = duo ? phones.filter((p) => /Duo/.test(p.name)).sort((a, b) => b.known - a.known || b.major - a.major || b.minor - a.minor)[0] : null;
  const plain = majors.map((major) => best(phones.filter((p) => p.major === major)));
  return [...plain, ...(folding && !plain.includes(folding) ? [folding] : [])].map((p) => ({ ...p, ios: `${p.major}.${p.minor}` }));
}

/**
 * The Mac may have several versions of Xcode, and the one in use need not know an iOS that has a plain iPhone: then the newest one that does, of `names` such as Xcode_27.2.app. The UI
 * tests hung on iOS 27.0 with a newer Xcode in use.
 */
export function chooseXcode(names, devices) {
  const plain = new Set(Object.entries(devices).filter(([, list]) => list.some((d) => d.isAvailable !== false && /^iPhone \d+$/.test(d.name))).map(([runtime]) => /iOS-(\d+-\d+)/.exec(runtime)?.[1]));
  return names.flatMap((name) => { const v = /^Xcode_(\d+)\.(\d+)\.app$/.exec(name); return v && plain.has(`${v[1]}-${v[2]}`) ? [{ name, major: +v[1], minor: +v[2] }] : []; }).sort((a, b) => b.major - a.major || b.minor - a.minor)[0]?.name ?? null;
}

async function screens(phone, label) {
  let finish; const ended = new Promise((r) => { finish = r; });
  const server = await serve(PORT, {
    theme: (f) => simctl('ui', phone.udid, 'appearance', f.theme),
    picture: async (f) => {
      const file = `${label}-${f.theme}-${String(f.n).padStart(2, '0')}-${f.name}.png`;
      await simctl('io', phone.udid, 'screenshot', '--type=png', join(out, file));
      pictures.push({ file, label, theme: f.theme, name: f.name });
      const notes = [...f.errors.map((e) => `error: ${e}`), ...f.odd];
      if (f.marks) for (const m of f.marks) say(`     ${label} ${f.theme} "${m.title}": middle of the arrow ${m.arrow}, state ${m.state}, tag ${m.tag}, grip ${m.grip}; grip at ${m.gripAt}, … at ${m.dotsAt}`);
      check(notes.length === 0, `${label} ${f.theme} ${f.name}${notes.length ? `: ${notes.join('; ')}` : ''}${f.n === 1 ? ` (window ${f.window.join(' x ')})` : ''}`);
    },
    done: () => finish(null), failed: (f) => finish(f.message),
  });
  await simctl('openurl', phone.udid, `http://localhost:${PORT}/`);
  const failed = await Promise.race([ended, sleep(8 * 60000).then(() => 'the tour did not end in 8 minutes')]);
  server.closeAllConnections(); server.close();
  check(!failed, `${label}: the tour${failed ? ` stopped: ${failed}` : ' went through every screen'}`);
}

async function keyboard(phone, label) {
  const server = await serve(PORT, {
    theme: (f) => simctl('ui', phone.udid, 'appearance', f.theme),
    keyboard: (f) => {
      const tops = f.frames.map((x) => x[1]);
      check(f.whole, `${label} keyboard, ${f.name}: the text box is ${f.whole ? 'whole' : 'cut off'} (box ${f.box.join('-')}, room ${f.room} of ${f.window}, slid ${f.slid})`);
      check(tops.length === 1 || !f.known, `${label} keyboard, ${f.name}: the sheet stood at ${f.frames.map(([t, y]) => `${y} from ${t} ms`).join(', ')}; ${tops.length === 1 ? 'it did not move' : `it moved ${tops.length - 1} times`}${f.known ? '' : ', as the keyboard was not known yet'}; keyboard kept: ${f.kept}`);
    },
    failed: (f) => check(false, `${label} keyboard: ${f.message}`),
  });
  const video = spawn('xcrun', ['simctl', 'io', phone.udid, 'recordVideo', '--codec=h264', '--force', join(out, `${label}-keyboard.mp4`)], { stdio: 'ignore' });
  await uiTest(phone, label, { folder: 'tools/ios/keyboard', project: 'SeritaKeyboard', scheme: 'Keyboard', theme: 'keyboard' });
  const stopped = new Promise((r) => { video.once('exit', r); }); video.kill('SIGINT'); await Promise.race([stopped, sleep(10000)]);
  server.closeAllConnections(); server.close();
}

const MINUTES = 10; // for one UI test, its building included; it takes about three
/** Makes the Xcode project in `folder`, runs its UI test on the phone, and takes out what the test kept: pictures, and texts, which go to the report. False when it hung: the phone is then no use for more. */
export async function uiTest(phone, label, { folder, project, scheme, theme, only = null, env = {}, signed = false, again = true }) {
  let hung = false; const cwd = resolve(folder); const result = join(out, `${label}-${theme}.xcresult`);
  try {
    await run('xcodegen', ['generate', '--spec', 'project.yml'], { cwd, env: { ...process.env, ...env } });
    await run('xcodebuild', ['test', '-project', `${project}.xcodeproj`, '-scheme', scheme, '-destination', `id=${phone.udid}`, '-resultBundlePath', result, ...(only ? [`-only-testing:${only}`] : []), ...(signed ? [] : ['CODE_SIGNING_ALLOWED=NO'])], { cwd, maxBuffer: 1 << 28, timeout: MINUTES * 60000 });
    check(true, `${label}: the ${theme} test ran`);
  } catch (e) {
    if (again && !e.killed && /Failed to get matching snapshots|Unable to perform work on main run loop/.test(e.stdout ?? '')) { say(`     ${label}: the ${theme} test got no answer from the phone; once more`); rmSync(result, { recursive: true, force: true }); return uiTest(phone, label, { folder, project, scheme, theme, only, env, signed, again: false }); }
    const log = `${e.stdout ?? ''}\n${e.stderr ?? ''}`; writeFileSync(join(out, `${label}-${theme}-xcodebuild.log`), log); hung = e.killed === true; if (hung) await simctl('io', phone.udid, 'screenshot', '--type=png', join(out, `${label}-${theme}-stopped.png`)).catch(() => {});
    check(false, `${label}: the ${theme} test ${e.killed ? `was stopped after ${MINUTES} minutes` : 'did not pass'}: ${[...new Set(log.split('\n').filter((l) => /error:|failed:|Failing/.test(l)))].slice(0, 12).join(' | ') || e.message.slice(0, 300)} (all of it in ${label}-${theme}-xcodebuild.log)`);
  }
  if (hung) return false;
  if (!existsSync(result)) return true;
  const raw = join(out, 'attachments'); mkdirSync(raw, { recursive: true });
  try {
    await run('xcrun', ['xcresulttool', 'export', 'attachments', '--path', result, '--output-path', join(raw, label, theme)], { timeout: 3 * 60000 });
    for (const test of JSON.parse(readFileSync(join(raw, label, theme, 'manifest.json'), 'utf8'))) for (const a of test.attachments ?? []) {
      const name = /^([a-z0-9-]+)_/.exec(a.suggestedHumanReadableName ?? '')?.[1]; if (!name) continue; // the tool adds its own number after an underscore
      if (/\.txt$/i.test(a.exportedFileName)) { for (const line of readFileSync(join(raw, label, theme, a.exportedFileName), 'utf8').split('\n')) say(`     ${label} ${name}: ${line}`); continue; }
      if (!/\.(png|heic|jpe?g)$/i.test(a.exportedFileName)) continue;
      const file = `${label}-${theme}-${name}${/\.\w+$/.exec(a.exportedFileName)[0]}`; cpSync(join(raw, label, theme, a.exportedFileName), join(out, file)); pictures.push({ file, label, theme, name });
    }
  } catch (e) { check(false, `${label}: the pictures of the ${theme} test could not be taken out: ${e.message.slice(0, 200)}`); }
  return true;
}

function pages() {
  const text = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const groups = [...new Set(pictures.map((p) => `${p.label} ${p.theme}`))];
  writeFileSync(join(out, 'index.html'), `<!DOCTYPE html><meta charset="utf-8"><title>Serita on an iPhone</title><style>body{font:16px system-ui;margin:20px}div{display:flex;flex-wrap:wrap;gap:16px}figure{margin:0;width:260px}img{width:100%;border:1px solid #999;border-radius:16px}pre{white-space:pre-wrap}</style><h1>Serita on an iPhone</h1>${groups.map((g) => `<h2>${text(g)}</h2><div>${pictures.filter((p) => `${p.label} ${p.theme}` === g).sort((a, b) => a.file.localeCompare(b.file)).map((p) => `<figure><a href="${text(p.file)}"><img loading="lazy" src="${text(p.file)}"></a><figcaption>${text(p.name)}</figcaption></figure>`).join('')}</div>`).join('')}<h2>Report</h2><pre>${text(lines.join('\n'))}</pre>`);
  writeFileSync(join(out, 'report.txt'), `${lines.join('\n')}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Serita on an iPhone\n\n${wrong} to look at, ${pictures.length} pictures. They are in the artifact below: unpack it and open index.html.\n\n\`\`\`\n${lines.filter((l) => !/^ *\d+:\d\d ok  /.test(l)).join('\n')}\n\`\`\`\n`);
}

/** Starts each phone in turn, does `work(phone, label)` on it and writes the page and the report. The run fails without a picture and, with `strict`, when anything is to look at. `duo`: the folding iPhone too, whose clock stands at the side. */
export async function onPhones(what, work, { strict = false, duo = false } = {}) {
  mkdirSync(out, { recursive: true });
  const { devices } = JSON.parse((await simctl('list', 'devices', 'available', '-j')).stdout);
  const xcode = existsSync('/Applications') ? chooseXcode(readdirSync('/Applications'), devices) : null;
  if (xcode) process.env.DEVELOPER_DIR = `/Applications/${xcode}/Contents/Developer`;
  say(`${xcode ?? 'the Xcode in use'}; this Mac has ${Object.entries(devices).filter(([r, l]) => /iOS/.test(r) && l.length).map(([r, l]) => `${r.replace(/.*iOS-/, 'iOS ').replace('-', '.')}: ${l.map((d) => d.name).filter((n) => /^iPhone/.test(n)).join(', ')}`).join('; ')}`);
  const phones = choose(devices, (await run('xcrun', ['--sdk', 'iphonesimulator', '--show-sdk-version'])).stdout.trim(), duo);
  if (!phones.length) throw new Error('no simulated iPhone on this Mac');
  say(`${what} ${/VERSION = '([^']+)'/.exec(readFileSync('app/version.js', 'utf8'))[1]} on ${phones.map((p) => `${p.name}, iOS ${p.ios}`).join(' and ')}`);
  for (const phone of phones) {
    const label = `${phone.name.replace(/\W+/g, '-').toLowerCase()}-ios-${phone.ios}`;
    try {
      await simctl('boot', phone.udid).catch((e) => { if (!/Booted/.test(e.stderr)) throw e; });
      await run('xcrun', ['simctl', 'bootstatus', phone.udid, '-b'], { timeout: 10 * 60000 });
      say(`     ${label}: started`);
      await simctl('status_bar', phone.udid, 'override', '--time', '9:41', '--batteryState', 'charged', '--batteryLevel', '100');
      await work(phone, label);
    } catch (e) { check(false, `${label}: ${e.message.slice(0, 400)}`); }
    await simctl('shutdown', phone.udid).catch(() => {});
    pages();
  }
  say(`${wrong} to look at, ${pictures.length} pictures in ${out}`);
  pages();
  process.exit(pictures.length && !(strict && wrong) ? 0 : 1);
}
if (process.argv[1] && import.meta.url.endsWith('/tools/ios/pictures.mjs') && resolve(process.argv[1]).endsWith('/tools/ios/pictures.mjs')) {
  await onPhones('Serita in Safari', async (phone, label) => {
    await keyboard(phone, label); // first, as it closes the tip that Safari shows over its first page
    await screens(phone, label);
  });
}
