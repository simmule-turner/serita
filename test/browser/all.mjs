// Runs every browser test in this folder, each in a process of its own, and lists the ones that failed at the end. CI runs it, in parts.
//   node test/browser/all.mjs [--part 2/6] [name ...]
// A test that fails is run once more: when it passes then, it is reported as unsteady and does not fail the run.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const NOT_TESTS = new Set(['harness', 'all']); // the server the tests share, and this file
const dir = new URL('./', import.meta.url);
const SHARED = new Set(['typed', 'matrix', 'macrokeys']); // long tests that every part runs a share of (--share 2/6)
const LIMIT = 15 * 60 * 1000;

/** The names of the browser tests, in alphabetical order. */
export const browserTests = () => readdirSync(dir).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4)).filter((n) => !NOT_TESTS.has(n)).sort();

function main(args) {
  const at = args.indexOf('--part');
  const [part, parts] = at < 0 ? [1, 1] : args.splice(at, 2)[1].split('/').map(Number);
  if (!(part >= 1 && part <= parts)) throw new Error('--part takes a number such as 2/6');
  const wanted = args.length ? args : browserTests();
  const names = [...wanted.filter((n) => !SHARED.has(n)).filter((_, i) => i % parts === part - 1), ...wanted.filter((n) => SHARED.has(n))];
  const run = (name) => {
    const share = SHARED.has(name) && parts > 1 ? ['--share', `${part}/${parts}`] : [];
    const r = spawnSync(process.execPath, [fileURLToPath(new URL(`${name}.mjs`, dir)), ...share], { encoding: 'utf8', timeout: LIMIT, killSignal: 'SIGKILL', maxBuffer: 1 << 26 });
    return { ok: r.status === 0, text: `${r.stdout ?? ''}${r.stderr ?? ''}${r.error ? `${r.error.message}\n` : ''}` };
  };
  const failed = [], unsteady = [];
  names.forEach((name, i) => {
    const t = Date.now();
    let r = run(name);
    const first = r;
    if (!r.ok) { r = run(name); (r.ok ? unsteady : failed).push(name); }
    console.log(`${String(i + 1).padStart(3)} of ${names.length}  ${r.ok ? (first.ok ? 'ok      ' : 'unsteady') : 'FAILED  '} ${name}  ${Math.round((Date.now() - t) / 1000)} s`);
    if (!first.ok) console.log(first.text.split('\n').filter((l) => !/^ok /.test(l)).slice(0, 40).map((l) => `      ${l}`).join('\n'));
  });
  if (unsteady.length) console.log(`Passed only the second time: ${unsteady.join(', ')}`);
  console.log(failed.length ? `Failed: ${failed.join(', ')}` : `All ${names.length} passed`);
  return failed.length ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
