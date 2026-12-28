// Runs every browser test in this folder, each in a process of its own, and lists the ones that failed at the end. CI runs it, in parts.
//   node test/browser/all.mjs [--part 2/6] [--jobs 2] [name ...]
// Two tests run at a time, the long ones first, and the parts get about the same amount of work.
// A test that fails is run once more, by itself after the others: when it passes then, it is reported as unsteady and does not fail the run.
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const NOT_TESTS = new Set(['harness', 'all']); // the server the tests share, and this file
const dir = new URL('./', import.meta.url);
const SHARED = new Set(['typed', 'matrix', 'macrokeys']); // long tests that every part runs a share of (--share 2/6)
const LIMIT = 15 * 60 * 1000;
/** The tests that take much longer than the others, in seconds; the rest count as 5. Only the order and the shares depend on it. */
const LONG = { crawl: 90, godmotion: 68, help: 68, filekeys: 67, macroask: 59, blockkeys: 50, commands: 44, sheets: 44, kmacro: 43, links: 38, sun: 34, readonly: 32, probe261: 30, agendalinks: 27, attach: 27, stickyagenda: 26, alerts: 24, probe260: 23, agendaextra: 20, godtable: 20 };
const weight = (name) => LONG[name] ?? 5;
/** Splits names into parts of about the same length: the longest first, each to the part with the least so far. */
export function shareOut(names, parts) {
  const out = Array.from({ length: parts }, () => ({ sum: 0, names: [] }));
  for (const n of [...names].sort((a, b) => weight(b) - weight(a) || (a < b ? -1 : 1))) { const p = out.reduce((x, y) => (y.sum < x.sum ? y : x)); p.sum += weight(n); p.names.push(n); }
  return out.map((p) => p.names);
}

/** The names of the browser tests, in alphabetical order. */
export const browserTests = () => readdirSync(dir).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4)).filter((n) => !NOT_TESTS.has(n)).sort();

async function main(args) {
  const option = (name, dflt) => { const at = args.indexOf(name); return at < 0 ? dflt : args.splice(at, 2)[1]; };
  const [part, parts] = option('--part', '1/1').split('/').map(Number);
  if (!(part >= 1 && part <= parts)) throw new Error('--part takes a number such as 2/6');
  const jobs = Number(option('--jobs', 2));
  const wanted = args.length ? args : browserTests();
  const names = [...wanted.filter((n) => SHARED.has(n)), ...shareOut(wanted.filter((n) => !SHARED.has(n)), parts)[part - 1]];
  const run = (name) => new Promise((resolve) => {
    const share = SHARED.has(name) && parts > 1 ? ['--share', `${part}/${parts}`] : [];
    const p = spawn(process.execPath, [fileURLToPath(new URL(`${name}.mjs`, dir)), ...share], { timeout: LIMIT, killSignal: 'SIGKILL' });
    let text = '';
    for (const s of [p.stdout, p.stderr]) s.setEncoding('utf8').on('data', (t) => { text += t; });
    p.on('error', (e) => resolve({ ok: false, text: `${text}${e.message}\n` }));
    p.on('close', (code, signal) => resolve({ ok: code === 0, text: signal ? `${text}Stopped (${signal})\n` : text }));
  });
  const failed = [], unsteady = [], again = [];
  let n = 0;
  const say = (state, name, t) => console.log(`${String(n).padStart(3)} of ${names.length}  ${state.padEnd(8)} ${name}  ${Math.round((Date.now() - t) / 1000)} s`);
  const queue = [...names];
  await Promise.all(Array.from({ length: jobs }, async () => {
    while (queue.length) {
      const name = queue.shift(); const t = Date.now();
      const r = await run(name);
      n++;
      say(r.ok ? 'ok' : 'again', name, t);
      if (!r.ok) again.push({ name, text: r.text });
    }
  }));
  for (const { name, text } of again) {
    const t = Date.now();
    const r = await run(name);
    (r.ok ? unsteady : failed).push(name);
    say(r.ok ? 'unsteady' : 'FAILED', name, t);
    console.log((r.ok ? text : r.text).split('\n').filter((l) => !/^ok /.test(l)).slice(0, 40).map((l) => `      ${l}`).join('\n'));
  }
  if (unsteady.length) console.log(`Passed only the second time: ${unsteady.join(', ')}`);
  console.log(failed.length ? `Failed: ${failed.join(', ')}` : `All ${names.length} passed`);
  return failed.length ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(await main(process.argv.slice(2)));
