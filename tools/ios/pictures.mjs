// Pictures of Serita in Safari on simulated iPhones, with the newest iOS and the major version before it when the Mac has both.
//   node tools/ios/pictures.mjs [folder]      needs a Mac with Xcode; .github/workflows/iphone.yml runs it on one of GitHub's
// The folder gets a picture of every screen in light and dark, index.html to look through them, report.txt and, from the UI test in tools/ios/keyboard, the real keyboard and how the sheets moved.
import { execFile, spawn } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { serve } from './server.mjs';

const PORT = 8123; // tools/ios/keyboard/Tests/KeyboardTests.swift opens it too
const out = resolve(process.argv[2] ?? 'iphone-pictures');
const run = promisify(execFile);
const simctl = (...args) => run('xcrun', ['simctl', ...args], { maxBuffer: 1 << 26 });
const lines = []; const pictures = [];
const say = (line) => { console.log(line); lines.push(line); };
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
let wrong = 0;
const check = (good, line) => { if (!good) wrong++; say(`${good ? 'ok  ' : 'LOOK'} ${line}`); };

/** One plain iPhone for each of the two newest major versions of iOS. */
export function choose(devices) {
  const phones = Object.entries(devices).flatMap(([runtime, list]) => { const v = /iOS-(\d+)-(\d+)/.exec(runtime); return v ? [{ major: +v[1], minor: +v[2], list: list.filter((d) => d.isAvailable !== false && /^iPhone/.test(d.name)) }] : []; })
    .filter((r) => r.list.length).sort((a, b) => b.major - a.major || b.minor - a.minor);
  const model = (d) => { const m = /^iPhone (\d+)$/.exec(d.name); return m ? +m[1] : 0; };
  return [...new Set(phones.map((p) => p.major))].slice(0, 2).map((major) => { const r = phones.find((p) => p.major === major); return { ios: `${r.major}.${r.minor}`, ...[...r.list].sort((a, b) => model(b) - model(a))[0] }; });
}

async function screens(phone, label) {
  let finish; const ended = new Promise((r) => { finish = r; });
  const server = await serve(PORT, {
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
  const project = resolve('tools/ios/keyboard'); const result = join(out, `${label}-keyboard.xcresult`);
  const server = await serve(PORT, {
    keyboard: (f) => {
      const tops = f.frames.map((x) => x[1]);
      check(f.whole, `${label} keyboard, ${f.name}: the text box is ${f.whole ? 'whole' : 'cut off'} (box ${f.box.join('-')}, room ${f.room} of ${f.window}, slid ${f.slid})`);
      say(`     ${label} keyboard, ${f.name}: the sheet stood at ${f.frames.map(([t, y]) => `${y} from ${t} ms`).join(', ')}; ${tops.length === 1 ? 'it did not move' : `it moved ${tops.length - 1} times`}; keyboard kept: ${f.kept}`);
    },
    failed: (f) => check(false, `${label} keyboard: ${f.message}`),
  });
  const video = spawn('xcrun', ['simctl', 'io', phone.udid, 'recordVideo', '--codec=h264', '--force', join(out, `${label}-keyboard.mp4`)], { stdio: 'ignore' });
  try {
    await run('xcodegen', ['generate', '--spec', 'project.yml'], { cwd: project });
    await run('xcodebuild', ['test', '-project', 'SeritaKeyboard.xcodeproj', '-scheme', 'Keyboard', '-destination', `id=${phone.udid}`, '-resultBundlePath', result, 'CODE_SIGNING_ALLOWED=NO'], { cwd: project, maxBuffer: 1 << 28, timeout: 12 * 60000 });
    check(true, `${label}: the keyboard test ran`);
  } catch (e) {
    const log = `${e.stdout ?? ''}\n${e.stderr ?? ''}`; writeFileSync(join(out, `${label}-xcodebuild.log`), log);
    check(false, `${label}: the keyboard test did not pass: ${log.split('\n').filter((l) => /error:|failed:|Failing/.test(l)).slice(0, 8).join(' | ') || e.message.slice(0, 300)} (all of it in ${label}-xcodebuild.log)`);
  }
  const stopped = new Promise((r) => { video.once('exit', r); }); video.kill('SIGINT'); await Promise.race([stopped, sleep(10000)]);
  server.closeAllConnections(); server.close();
  if (!existsSync(result)) return;
  const raw = join(out, 'attachments'); mkdirSync(raw, { recursive: true });
  try {
    await run('xcrun', ['xcresulttool', 'export', 'attachments', '--path', result, '--output-path', join(raw, label)]);
    for (const test of JSON.parse(readFileSync(join(raw, label, 'manifest.json'), 'utf8'))) for (const a of test.attachments ?? []) {
      const name = /^([a-z0-9-]+)_/.exec(a.suggestedHumanReadableName ?? '')?.[1]; if (!name || !/\.(png|heic|jpe?g)$/i.test(a.exportedFileName)) continue; // the tool adds its own number after an underscore
      const file = `${label}-keyboard-${name}${/\.\w+$/.exec(a.exportedFileName)[0]}`; cpSync(join(raw, label, a.exportedFileName), join(out, file)); pictures.push({ file, label, theme: 'keyboard', name });
    }
  } catch (e) { check(false, `${label}: the pictures of the keyboard test could not be taken out: ${e.message.slice(0, 200)}`); }
}

function pages() {
  const text = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const groups = [...new Set(pictures.map((p) => `${p.label} ${p.theme}`))];
  writeFileSync(join(out, 'index.html'), `<!DOCTYPE html><meta charset="utf-8"><title>Serita on an iPhone</title><style>body{font:16px system-ui;margin:20px}div{display:flex;flex-wrap:wrap;gap:16px}figure{margin:0;width:260px}img{width:100%;border:1px solid #999;border-radius:16px}pre{white-space:pre-wrap}</style><h1>Serita on an iPhone</h1>${groups.map((g) => `<h2>${text(g)}</h2><div>${pictures.filter((p) => `${p.label} ${p.theme}` === g).sort((a, b) => a.file.localeCompare(b.file)).map((p) => `<figure><a href="${text(p.file)}"><img loading="lazy" src="${text(p.file)}"></a><figcaption>${text(p.name)}</figcaption></figure>`).join('')}</div>`).join('')}<h2>Report</h2><pre>${text(lines.join('\n'))}</pre>`);
  writeFileSync(join(out, 'report.txt'), `${lines.join('\n')}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Serita on an iPhone\n\n${wrong} to look at, ${pictures.length} pictures. They are in the artifact below: unpack it and open index.html.\n\n\`\`\`\n${lines.filter((l) => !l.startsWith('ok  ')).join('\n')}\n\`\`\`\n`);
}

async function main() {
  mkdirSync(out, { recursive: true });
  const phones = choose(JSON.parse((await simctl('list', 'devices', 'available', '-j')).stdout).devices);
  if (!phones.length) throw new Error('no simulated iPhone on this Mac');
  say(`Serita ${/VERSION = '([^']+)'/.exec(readFileSync('app/version.js', 'utf8'))[1]} on ${phones.map((p) => `${p.name}, iOS ${p.ios}`).join(' and ')}`);
  for (const phone of phones) {
    const label = `${phone.name.replace(/\W+/g, '-').toLowerCase()}-ios-${phone.ios}`;
    try {
      await simctl('boot', phone.udid).catch((e) => { if (!/Booted/.test(e.stderr)) throw e; });
      await run('xcrun', ['simctl', 'bootstatus', phone.udid, '-b'], { timeout: 10 * 60000 });
      await simctl('status_bar', phone.udid, 'override', '--time', '9:41', '--batteryState', 'charged', '--batteryLevel', '100');
      await screens(phone, label);
      if (phone === phones[0]) await keyboard(phone, label);
    } catch (e) { check(false, `${label}: ${e.message.slice(0, 400)}`); }
    await simctl('shutdown', phone.udid).catch(() => {});
    pages();
  }
  say(`${wrong} to look at, ${pictures.length} pictures in ${out}`);
  pages();
  process.exit(pictures.length ? 0 : 1);
}
if (process.argv[1] && import.meta.url.endsWith('/tools/ios/pictures.mjs') && resolve(process.argv[1]).endsWith('/tools/ios/pictures.mjs')) await main();
