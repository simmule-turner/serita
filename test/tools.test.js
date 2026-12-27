import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, cpSync, existsSync, readFileSync, renameSync, symlinkSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const root = process.cwd();

function run(script, cwd) {
  return spawnSync('node', [join(root, 'tools', script)], { cwd, encoding: 'utf8' });
}

function project(files) {
  const dir = mkdtempSync(join(tmpdir(), 'serita-'));
  mkdirSync(join(dir, 'tools'));
  cpSync(join(root, 'tools/denylist.txt'), join(dir, 'tools/denylist.txt'));
  writeFileSync(join(dir, 'PROVENANCE.md'), '# log\n');
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(dir, name, '..'), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  return dir;
}

test('denylist-check passes on clean code and fails on a license marker', () => {
  assert.equal(run('denylist-check.mjs', project({ 'core/a.js': 'export const a = 1;\n' })).status, 0);
  const marker = ['SPDX-License-', 'Identifier: G', 'PL-3.0-or-later'].join('');
  const bad = project({ 'core/b.js': `// ${marker}\n` });
  assert.equal(run('denylist-check.mjs', bad).status, 1);
});

test('provenance-check fails until the file has an entry', () => {
  const dir = project({ 'core/c.js': 'export {};\n' });
  assert.equal(run('provenance-check.mjs', dir).status, 1);
  writeFileSync(join(dir, 'PROVENANCE.md'), '## `core/c.js`\n');
  assert.equal(run('provenance-check.mjs', dir).status, 0);
});

test('license-check passes for this project', () => {
  assert.equal(run('license-check.mjs', root).status, 0);
});

test('dco-check skips outside a git repository', () => {
  const r = run('dco-check.mjs', project({}));
  assert.equal(r.status, 0);
  assert.match(r.stdout, /skipped/);
});

test('dco-check skips commits listed in .dco-exempt and fails on others', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dco-'));
  const git = (...a) => execFileSync('git', ['-C', dir, '-c', 'user.name=T', '-c', 'user.email=t@example.com', ...a], { encoding: 'utf8' });
  git('init', '-q');
  git('commit', '-q', '--allow-empty', '-m', 'unsigned');
  const sha = git('rev-parse', 'HEAD').trim();
  const check = () => spawnSync('node', [join(root, 'tools/dco-check.mjs')], { cwd: dir, encoding: 'utf8' });
  assert.equal(check().status, 1);
  writeFileSync(join(dir, '.dco-exempt'), `# old\n${sha.slice(0, 12)}\n`);
  assert.equal(check().status, 0);
});

test('the commit-msg hook refuses a commit when the git name or email is unset', async () => {
  const { mkdtempSync, writeFileSync } = await import('node:fs');
  const { spawnSync } = await import('node:child_process');
  const { tmpdir } = await import('node:os');
  const { join, resolve } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'hook-'));
  const msg = join(dir, 'MSG');
  writeFileSync(msg, 'x\n');
  const hook = resolve('.githooks/commit-msg');
  const env = { ...process.env, HOME: dir, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' };
  const r = spawnSync('sh', [hook, msg], { cwd: dir, env, encoding: 'utf8' });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /user\.name/);
});

// ---- push-release: a throwaway repository with a remote, and small zips ----
const write = (dir, files) => { for (const [name, text] of Object.entries(files)) { mkdirSync(join(dir, name, '..'), { recursive: true }); writeFileSync(join(dir, name), text); } };
const pkg = (version, name = 'serita') => JSON.stringify({ name, version });
function releaseZip(version, files, name = `serita-v${version}.zip`) {
  const dir = mkdtempSync(join(tmpdir(), 'serita-zip-'));
  write(join(dir, 'in'), { 'package.json': pkg(version), ...files });
  execFileSync('zip', ['-qr', join(dir, name), '.'], { cwd: join(dir, 'in') });
  return join(dir, name);
}
function repository(files = { 'package.json': pkg('1.0.0'), 'a.txt': 'one\n', 'old.txt': 'old\n' }) {
  const top = mkdtempSync(join(tmpdir(), 'serita-git-'));
  const dir = join(top, 'my repo');
  const git = (...args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  execFileSync('git', ['init', '-q', '--bare', join(top, 'origin.git')]);
  execFileSync('git', ['init', '-q', '-b', 'main', dir], { stdio: 'ignore' });
  git('config', 'user.name', 'Test'); git('config', 'user.email', 'test@example.org'); git('config', 'commit.gpgsign', 'false'); git('config', 'core.hooksPath', '/dev/null');
  git('remote', 'add', 'origin', join(top, 'origin.git'));
  write(dir, files);
  for (const name of Object.keys(files)) utimesSync(join(dir, name), 1e9, 1e9); // older than the release, as in a real repository: git can take a file of the same size from the same second for unchanged
  git('add', '-A'); git('commit', '-q', '-m', 'start'); git('push', '-q', '-u', 'origin', 'main');
  return { top, dir, git, state: () => git('rev-parse', 'HEAD') + git('status', '--porcelain') };
}
const push = (...args) => { const r = spawnSync('node', [join(root, 'tools/push-release.mjs'), ...args], { encoding: 'utf8', cwd: tmpdir() }); return { status: r.status, out: r.stdout, err: r.stderr }; };

test('push-release commits the files of the zip as its version, signed off, and pushes', () => {
  const { dir, git } = repository();
  write(dir, { 'mine.txt': 'mine\n', '.gitignore': '' });
  git('add', '.gitignore'); git('commit', '-q', '-m', 'ignore');
  const zip = releaseZip('1.1.0', { 'a.txt': 'second\n', 'b/[c] d.txt': 'new\n' });
  const r = push(zip, dir);
  assert.equal(r.status, 0, r.err);
  assert.equal(git('log', '-1', '--format=%B').trim(), 'Serita 1.1.0\n\nSigned-off-by: Test <test@example.org>');
  assert.equal(git('rev-parse', 'HEAD'), git('rev-parse', 'origin/main'));
  assert.deepEqual(git('show', '--name-status', '--format=', '-z', 'HEAD').split('\0').filter(Boolean), ['M', 'a.txt', 'A', 'b/[c] d.txt', 'M', 'package.json']);
  assert.equal(git('status', '--porcelain'), '?? mine.txt\n');
  assert.match(r.out, /Not in the release, and kept[^\n]*\n {2}\.gitignore\n {2}old\.txt/);
  assert.match(push(zip, dir).out, /Nothing to commit: the repository has Serita 1\.1\.0 already/);
  assert.equal(git('rev-list', '--count', 'HEAD').trim(), '3');
});

test('push-release --dry-run shows the commands and the files, and changes nothing', () => {
  const { dir, state } = repository();
  const before = state();
  const r = push('--dry-run', releaseZip('1.1.0', { 'a.txt': 'second\n', 'b.txt': 'new\n' }), dir);
  assert.equal(r.status, 0, r.err);
  assert.match(r.out, /Serita 1\.0\.0 -> 1\.1\.0/); assert.match(r.out, /New \(1\)\n {2}b\.txt/); assert.match(r.out, /Changed \(2\)\n {2}a\.txt\n {2}package\.json/);
  assert.match(r.out, /Would run:\n {2}unzip -qo .*\n {2}git -C '.*my repo' add .*\n {2}git -C '.*my repo' commit -s -m 'Serita 1\.1\.0'\n {2}git -C '.*my repo' push\n$/);
  assert.equal(state(), before); assert.equal(readFileSync(join(dir, 'a.txt'), 'utf8'), 'one\n'); assert.ok(!existsSync(join(dir, 'b.txt')));
});

test('push-release --delete removes what the release does not have, and no file git does not know', () => {
  const { dir, git } = repository();
  write(dir, { 'mine.txt': 'mine\n' });
  const zip = releaseZip('1.1.0', { 'a.txt': 'one\n' });
  assert.match(push('--dry-run', '--delete', zip, dir).out, /Removed \(1\)\n {2}old\.txt[\s\S]* rm -q /);
  assert.equal(push('--delete', zip, dir).status, 0);
  assert.equal(git('ls-files'), 'a.txt\npackage.json\n'); assert.ok(!existsSync(join(dir, 'old.txt'))); assert.ok(existsSync(join(dir, 'mine.txt')));
});

test('push-release stops before it changes anything', () => {
  const good = releaseZip('1.1.0', { 'a.txt': 'second\n', 'new.txt': 'new\n' });
  const cases = [
    [/changes that are not committed:\n {2}.*a\.txt/, good, (d) => write(d, { 'a.txt': 'edited\n' })],
    [/1 file of yours that git does not have would be overwritten:\n {2}new\.txt/, good, (d) => write(d, { 'new.txt': 'mine\n' })],
    [/holds version 1\.1\.0/, releaseZip('1.1.0', {}, 'serita-v1.2.0.zip')],
    [/is not a Serita release/, releaseZip('1.1.0', { 'package.json': pkg('1.1.0', 'other') })],
    [/looks like a key or a password: x\/serita\.jks/, releaseZip('1.1.0', { 'x/serita.jks': 'k' })],
    [/a file of git itself: \.git\//, releaseZip('1.1.0', { '.git/config': 'x' })],
    [/is not a file/, '/no/such.zip'],
  ];
  for (const [message, zip, prepare] of cases) {
    const { dir, state } = repository(); prepare?.(dir);
    const before = state(); const r = push(zip, dir);
    assert.equal(r.status, 1); assert.match(r.err, message); assert.doesNotMatch(r.err, /\n\s+at /); assert.equal(state(), before);
  }
  assert.match(push(good, mkdtempSync(join(tmpdir(), 'plain-'))).err, /is not a git directory/);
  assert.match(push(good, repository({ 'package.json': pkg('1.0.0', 'other') }).dir).err, /the repository of other, not of Serita/);
  assert.match(push(good, repository({ 'notes.txt': 'x' }).dir).err, /is not a repository of Serita/);
  assert.match(push('--force', good).err, /--force is not an option\nUsage:/);
  assert.match(push().err, /^Usage:/);
});

test('push-release does not write through a link, or take one from the zip', () => {
  const { top, dir, git, state } = repository();
  mkdirSync(join(top, 'elsewhere')); symlinkSync(join(top, 'elsewhere'), join(dir, 'b')); git('add', 'b'); git('commit', '-q', '-m', 'link');
  const before = state();
  assert.match(push(releaseZip('1.1.0', { 'b/c.txt': 'x' }), dir).err, /b is a link in/);
  assert.equal(state(), before); assert.ok(!existsSync(join(top, 'elsewhere/c.txt')));
  const z = mkdtempSync(join(tmpdir(), 'serita-zip-')); write(z, { 'package.json': pkg('1.1.0') }); symlinkSync('/etc/hosts', join(z, 'l'));
  execFileSync('zip', ['-qry', 'r.zip', 'package.json', 'l'], { cwd: z });
  assert.match(push(join(z, 'r.zip'), dir).err, /The zip holds a link: l/);
});

test('push-release says how to go on when the push fails', () => {
  const { top, dir, git } = repository();
  renameSync(join(top, 'origin.git'), join(top, 'gone.git'));
  const r = push(releaseZip('1.1.0', { 'a.txt': 'second\n' }), dir);
  assert.equal(r.status, 1); assert.match(r.err, /The commit is made, and not pushed\..*git -C '.*my repo' push/);
  assert.match(git('log', '-1', '--format=%s'), /^Serita 1\.1\.0/);
});
