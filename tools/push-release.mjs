// Puts a release zip into a git directory: unzips it there, commits its files as "Serita VERSION" and pushes.
// Usage: node tools/push-release.mjs [--dry-run] [--delete] ZIP [DIR]   (DIR: the current directory)
//   --dry-run  makes the same checks and shows the commands and the files, and changes nothing in DIR
//   --delete   also removes the files of the repository that the release does not have
// Needs git and unzip.
import { existsSync, lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { basename, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const USAGE = 'Usage: node tools/push-release.mjs [--dry-run] [--delete] ZIP [DIR]';
const SECRET = /\.(?:jks|keystore|p12)$|keystore-(?:base64|password)/i;
class Stop extends Error {}
const stop = (text) => { throw new Stop(text); };

/** Runs a command and gives what it prints; its own message is the error when it fails. */
function run(command, args, { input, env } = {}) {
  const r = spawnSync(command, args, { encoding: 'utf8', input, maxBuffer: 1 << 28, env: { ...process.env, ...env } });
  if (r.error) stop(r.error.code === 'ENOENT' ? `${command} is not installed` : r.error.message);
  if (r.status !== 0) stop(`${command} ${args.find((a) => /^[a-z]/.test(a)) ?? ''} failed: ${(r.stderr || r.stdout).trim()}`);
  return r.stdout;
}
const names = (text) => text.split('\0').filter(Boolean);
const quoted = (s) => (/^[\w@%+=:,./-]+$/.test(s) ? s : `'${s.replace(/'/g, "'\\''")}'`);
const plural = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;
const there = (path) => { try { return lstatSync(path); } catch { return null; } };

/** The files of a zip; stops when it is damaged, or holds a path that has no place in a release. */
function filesOf(zip) {
  if (!existsSync(zip) || !statSync(zip).isFile()) stop(`${zip} is not a file`);
  run('unzip', ['-tqq', zip]);
  const all = run('unzip', ['-Z1', zip]).split('\n').filter(Boolean);
  const outside = all.find((n) => n.startsWith('/') || /[\\\0]|^[a-z]:/i.test(n) || n.split('/').includes('..'));
  if (outside) stop(`The zip holds a path outside the directory: ${outside}`);
  const git = all.find((n) => n.split('/').some((p) => p.toLowerCase() === '.git'));
  if (git) stop(`The zip holds a file of git itself: ${git}`);
  const secret = all.find((n) => SECRET.test(n));
  if (secret) stop(`The zip holds what looks like a key or a password: ${secret}`);
  const link = run('unzip', ['-Z', zip]).split('\n').find((l) => /^l[rwxsStT-]{9}\s/.test(l)); // the listing starts with the kind of file
  if (link) stop(`The zip holds a link: ${link.split(/\s+/).slice(8).join(' ')}`);
  return all.filter((n) => !n.endsWith('/'));
}

const packageOf = (text, where) => { try { return JSON.parse(text); } catch { return stop(`${where} cannot be read`); } };

function main(argv) {
  const flags = argv.filter((a) => a.startsWith('-'));
  const [zip, given = '.', ...more] = argv.filter((a) => !a.startsWith('-'));
  const unknown = flags.find((f) => !['--dry-run', '--delete'].includes(f));
  if (unknown) stop(`${unknown} is not an option\n${USAGE}`);
  if (!zip || more.length) stop(USAGE);
  const dry = flags.includes('--dry-run');

  // the release
  const files = filesOf(zip);
  if (!files.includes('package.json')) stop(`${zip} is not a Serita release: it has no package.json at its top level`);
  const release = packageOf(run('unzip', ['-p', zip, 'package.json']), 'The package.json of the zip');
  if (release.name !== 'serita' || !/^\d+\.\d+\.\d+$/.test(release.version ?? '')) stop(`${zip} is not a Serita release`);
  const { version } = release;
  const said = /-v?(\d+\.\d+\.\d+)/.exec(basename(zip))?.[1];
  if (said && said !== version) stop(`${basename(zip)} holds version ${version}`);

  // the repository
  if (!existsSync(given)) stop(`${given} does not exist`);
  const inside = spawnSync('git', ['-C', given, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' });
  if (inside.error) stop('git is not installed');
  if (inside.status !== 0) stop(`${given} is not a git directory`);
  const dir = resolve(inside.stdout.replace(/\r?\n$/, ''));
  if (realpathSync(given) !== realpathSync(dir)) stop(`${given} is inside the repository ${dir}: give that directory`);
  const git = (args, o = {}) => run('git', ['-C', dir, ...args], { ...o, env: { GIT_LITERAL_PATHSPECS: '1' } });
  const own = there(join(dir, 'package.json')) ? packageOf(readFileSync(join(dir, 'package.json'), 'utf8'), `${dir}/package.json`) : null;
  if (own && own.name !== 'serita') stop(`${dir} is the repository of ${own.name ?? 'another project'}, not of Serita`);
  const tracked = new Set(names(git(['ls-files', '-z'])));
  if (!own && tracked.size) stop(`${dir} has files, and is not a repository of Serita`);
  const dirty = names(git(['status', '--porcelain', '-z', '--untracked-files=no']));
  if (dirty.length) stop(`${dir} has changes that are not committed:\n${dirty.slice(0, 10).map((l) => `  ${l}`).join('\n')}${dirty.length > 10 ? '\n  ...' : ''}`);

  // what would change, from a copy of the release
  const added = [], changed = [], yours = [];
  const copy = mkdtempSync(join(tmpdir(), 'serita-release-'));
  try {
    run('unzip', ['-qq', zip, '-d', copy]);
    for (const f of files) {
      for (let at = f.lastIndexOf('/'); at > 0; at = f.lastIndexOf('/', at - 1)) if (there(join(dir, f.slice(0, at)))?.isSymbolicLink()) stop(`${f.slice(0, at)} is a link in ${dir}`);
      const here = there(join(dir, f));
      if (!here) { added.push(f); continue; }
      const same = here.isFile() && readFileSync(join(dir, f)).equals(readFileSync(join(copy, f)));
      if (!tracked.has(f)) (same ? added : yours).push(f); else if (!same) changed.push(f);
    }
  } finally { rmSync(copy, { recursive: true, force: true }); }
  if (yours.length) stop(`${plural(yours.length, 'file')} of yours that git does not have would be overwritten:\n${yours.map((f) => `  ${f}`).join('\n')}`);
  const has = new Set(files);
  const gone = [...tracked].filter((f) => !has.has(f));
  const removing = flags.includes('--delete') ? gone : [];

  const list = (title, l) => { if (l.length) console.log(`\n${title} (${l.length})\n${[...l].sort().map((f) => `  ${f}`).join('\n')}`); };
  console.log(`Serita ${own?.version ?? '(none)'} -> ${version}, in ${dir} (${git(['branch', '--show-current']).trim() || 'no branch'})`);
  if (dry) { list('New', added); list('Changed', changed); } else console.log(`${plural(added.length, 'new file')}, ${changed.length} changed`);
  list(removing.length ? 'Removed' : 'Not in the release, and kept; --delete removes them', gone);

  const paths = (l) => ({ input: l.map((f) => `${f}\0`).join('') });
  const FROM = ['--pathspec-from-file=-', '--pathspec-file-nul'];
  const steps = [
    { shown: `unzip -qo ${quoted(zip)} -d ${quoted(dir)}`, run: () => run('unzip', ['-qo', zip, '-d', dir]) },
    // --force: a file of the release goes in even when a .gitignore of yours names it
    { shown: `git -C ${quoted(dir)} add --force ${FROM.join(' ')}   # the ${plural(files.length, 'file')} of the zip`, run: () => git(['add', '--force', ...FROM], paths(files)) },
    ...(removing.length ? [{ shown: `git -C ${quoted(dir)} rm -q ${FROM.join(' ')}   # the ${plural(removing.length, 'file')} above`, run: () => git(['rm', '-q', ...FROM], paths(removing)) }] : []),
    { shown: `git -C ${quoted(dir)} commit -s -m 'Serita ${version}'`, run() {
      if (!names(git(['diff', '--cached', '--name-only', '-z'])).length) return 'end';
      try { return git(['commit', '-q', '-s', '-m', `Serita ${version}`]); } catch (e) {
        return stop(`${e.message}\nThe files are in place and not committed. Commit them, or undo with: git -C ${quoted(dir)} reset --hard`);
      }
    } },
    { shown: `git -C ${quoted(dir)} push`, run() {
      const r = spawnSync('git', ['-C', dir, 'push'], { stdio: 'inherit' }); // it may ask for a password
      if (r.status !== 0) stop(`The commit is made, and not pushed. When the message above is dealt with: git -C ${quoted(dir)} push`);
    } },
  ];
  console.log(dry ? '\nWould run:' : '');
  for (const s of steps) {
    console.log(`${dry ? '  ' : '$ '}${s.shown}`);
    if (!dry && s.run() === 'end') { console.log(`Nothing to commit: the repository has Serita ${version} already`); return; }
  }
  if (!dry) console.log(`Serita ${version} is pushed`);
}

try { main(process.argv.slice(2)); } catch (e) {
  if (!(e instanceof Stop)) throw e;
  console.error(e.message); process.exitCode = 1;
}
