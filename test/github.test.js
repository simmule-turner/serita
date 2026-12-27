import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGithubProvider, GithubError } from '../app/storage/github.js';
import { createLocalProvider } from '../app/storage/local.js';
import { createMemoryKv } from '../app/storage/kv-memory.js';
import { createBrowserInterface } from '../app/interface/browser.js';
import { CapabilityUnavailable } from '../app/interface/contract.js';
import { runContract } from './contract.js';
import { createFakeGithub } from './fake-github.js';

const make = (fakeOpts, providerOpts = {}) => {
  const fake = createFakeGithub(fakeOpts);
  const p = createGithubProvider({ owner: 'me', repo: 'org', branch: 'main', getToken: async () => 'tok', fetch: fake.fetch, ...providerOpts });
  return { fake, p };
};

test('github: missing file reads as null; create then read round trips unicode', async () => {
  const { p } = make();
  assert.equal(await p.read('home.org'), null);
  const text = '* 📔 Journal – naïve\n' + 'x'.repeat(200) + '\n';
  const w = await p.write('home.org', text);
  assert.equal(w.ok, true);
  const r = await p.read('home.org');
  assert.equal(r.text, text);
  assert.equal(r.version, w.version);
});

for (const staleStatus of [409, 422, 404]) {
  test(`github: a stale save is a conflict however the server reports it (${staleStatus})`, async () => {
    const { p, fake } = make({ staleStatus });
    const a = await p.write('a.org', 'one');
    fake.setRaw('a.org', 'theirs');
    const r = await p.write('a.org', 'mine', { baseVersion: a.version });
    assert.equal(r.ok, false);
    assert.equal(r.conflict.theirs, 'theirs');
    assert.equal(fake.files.get('a.org').text, 'theirs');
  });
}

for (const missingWithShaStatus of [404, 409, 422]) {
  test(`github: a file deleted remotely is a conflict with nothing on their side (${missingWithShaStatus})`, async () => {
    const { p, fake } = make({ missingWithShaStatus });
    const a = await p.write('a.org', 'one');
    fake.files.delete('a.org');
    const r = await p.write('a.org', 'mine', { baseVersion: a.version });
    assert.deepEqual(r, { ok: false, conflict: { theirs: null, theirsVersion: null } });
  });
}

test('github: creating over an existing file is a conflict', async () => {
  const { p } = make();
  await p.write('a.org', 'one');
  assert.equal((await p.write('a.org', 'two')).ok, false);
});

test('github: a failure that is not a conflict is thrown, not reported as one', async () => {
  const { p } = make();
  const a = await p.write('a.org', 'one');
  const bad = createGithubProvider({ owner: 'me', repo: 'org', branch: 'main', getToken: async () => 'tok',
    fetch: async (url, init) => (init?.method === 'PUT'
      ? { status: 422, json: async () => ({ message: 'Validation Failed' }) }
      : { status: 200, json: async () => ({ type: 'file', encoding: 'base64', content: btoa('one'), sha: a.version }) }) });
  await assert.rejects(bad.write('a.org', 'x', { baseVersion: a.version }), (e) => e instanceof GithubError && e.status === 422);
});

test('github: one commit per save, with a readable message', async () => {
  const { p, fake } = make();
  const a = await p.write('notes/a.org', 'one');
  await p.write('notes/a.org', 'two', { baseVersion: a.version });
  const puts = fake.calls.filter((c) => c.method === 'PUT');
  assert.equal(puts.length, 2);
  assert.deepEqual(puts.map((c) => c.body.message), ['Create notes/a.org', 'Update notes/a.org']);
  assert.ok(puts.every((c) => c.body.branch === 'main'));
});

test('github: paths are encoded segment by segment', async () => {
  const { p, fake } = make();
  await p.write('my notes/📔 j.org', 'x');
  assert.ok(fake.calls[0].path.endsWith('/contents/my%20notes/%F0%9F%93%94%20j.org'));
  assert.equal((await p.read('my notes/📔 j.org')).text, 'x');
});

test('github: requests carry the token and the documented headers', async () => {
  const { p, fake } = make();
  await p.read('a.org');
  const h = fake.calls[0].headers;
  assert.equal(h.Authorization, 'Bearer tok');
  assert.equal(h.Accept, 'application/vnd.github+json');
  assert.equal(h['X-GitHub-Api-Version'], '2026-03-10');
  assert.match(fake.calls[0].search, /ref=main/);
});

test('github: no token means unavailable; a rejected token is an error with its status', async () => {
  const { p } = make({}, { getToken: async () => null });
  await assert.rejects(p.read('a.org'), CapabilityUnavailable);
  const wrong = make({ token: 'other' }).p;
  await assert.rejects(wrong.read('a.org'), (e) => e instanceof GithubError && e.status === 401);
});

test('github: list returns files only, filtered and sorted; a truncated tree is an error', async () => {
  const { p } = make();
  for (const n of ['b/2.org', 'a.org', 'b/1.org']) await p.write(n, '');
  assert.deepEqual(await p.list('b/'), ['b/1.org', 'b/2.org']);
  assert.deepEqual(await p.list(), ['a.org', 'b/1.org', 'b/2.org']);
  const t = make({ truncated: true });
  await t.p.write('a.org', '');
  await assert.rejects(t.p.list(), /too large/);
});

test('github: remove deletes, ignores a missing file, and retries once after a race', async () => {
  const { p, fake } = make();
  await p.write('a.org', 'one');
  await p.remove('a.org');
  assert.equal(fake.files.has('a.org'), false);
  await p.remove('a.org');

  const raced = make();
  await raced.p.write('b.org', 'one');
  const realFetch = raced.fake.fetch;
  let bumped = false;
  const p2 = createGithubProvider({ owner: 'me', repo: 'org', branch: 'main', getToken: async () => 'tok',
    fetch: async (url, init) => {
      if (init?.method === 'DELETE' && !bumped) { bumped = true; raced.fake.setRaw('b.org', 'changed'); }
      return realFetch(url, init);
    } });
  await p2.remove('b.org');
  assert.equal(raced.fake.files.has('b.org'), false);
});

const big = (n) => `${'* Heading with some text in it\n'.repeat(Math.ceil((n * 1024 * 1024) / 30))}ünï\n`; // n MB of text, a multi-byte line at the end

for (const largeAs of ['none', 'too_large']) {
  test(`github: a file over 1 MB is read and written back (the contents API answers ${largeAs})`, async () => {
    const { p, fake } = make({ largeAs });
    const text = big(3);
    assert.ok(text.length > 3 * 1024 * 1024);
    fake.setRaw('big.org', text);
    const r = await p.read('big.org');
    assert.equal(r.text.length, text.length);
    assert.equal(r.text.endsWith('ünï\n'), true);
    assert.equal(r.version, fake.files.get('big.org').sha);
    assert.ok(fake.calls.some((c) => /git\/blobs\//.test(c.path)), 'the text came from the blob');
    const w = await p.write('big.org', `${text}* One more\n`, { baseVersion: r.version });
    assert.equal(w.ok, true);
    assert.equal((await p.read('big.org')).text.endsWith('* One more\n'), true);
    const stale = await p.write('big.org', 'x', { baseVersion: r.version });
    assert.equal(stale.ok, false);
    assert.equal(stale.conflict.theirs.endsWith('* One more\n'), true);
  });
}

test('github: a file of 1 MB or less is read in one request', async () => {
  const { p, fake } = make();
  fake.setRaw('a.org', '* a\n');
  await p.read('a.org');
  assert.equal(fake.calls.length, 1);
});

test('github: an empty repository reads, lists and has no history, and the first write fills it', async () => {
  const { p, fake } = make({ empty: true });
  assert.equal(await p.read('a.org'), null);
  assert.deepEqual(await p.list(), []);
  assert.deepEqual(await p.entries(''), []);
  assert.deepEqual(await p.commits('a.org'), []);
  assert.equal(await p.commitOf('main'), null);
  assert.equal(await p.commitOf('abcdef1'), null);
  assert.equal((await p.write('a.org', '* a\n')).ok, true);
  assert.deepEqual(await p.list(), ['a.org']);
  assert.equal((await p.read('a.org')).text, '* a\n');
  assert.equal(fake.history.length, 1);
});

test('github: a branch name with slashes works for reading, writing, listing, history and refs', async () => {
  const { p, fake } = make({ branch: 'feature/x/y' }, { branch: 'feature/x/y' });
  assert.equal((await p.write('a.org', '* a\n')).ok, true);
  const r = await p.read('a.org');
  assert.equal(r.text, '* a\n');
  assert.deepEqual(await p.list(), ['a.org']);
  assert.equal((await p.commits('a.org')).length, 1);
  assert.equal(await p.commitOf('feature/x/y'), fake.history[0].sha);
  assert.equal(await p.commitOf('no/such'), null);
  assert.equal((await p.write('a.org', '* b\n', { baseVersion: r.version })).ok, true);
  assert.ok(fake.calls.every((c) => !/git\/trees\/feature/.test(c.path)), 'the tree is asked for by commit, not by a name with slashes');
  assert.ok(fake.calls.filter((c) => c.method === 'PUT').every((c) => c.body.branch === 'feature/x/y'));
  assert.match(fake.calls.find((c) => /git\/ref/.test(c.path)).path, /\/git\/ref\/heads\/feature\/x\/y$/);
});

test('github: a branch that does not exist is said so', async () => {
  const { fake } = make();
  fake.setRaw('a.org', '');
  const q = createGithubProvider({ owner: 'me', repo: 'org', branch: 'gone', getToken: async () => 'tok', fetch: fake.fetch });
  await assert.rejects(q.list(), (e) => e instanceof GithubError && e.status === 404 && /branch gone was not found/.test(e.message));
});

runContract('github via the browser interface', () => {
  const { p } = make();
  return createBrowserInterface({
    providers: { local: createLocalProvider(createMemoryKv()), github: p },
    env: { navigator: { clipboard: (() => { let c = ''; return { writeText: async (t) => { c = t; }, readText: async () => c }; })() } },
  });
});

test('github: history reads a file at a commit, lists the commits of a path and finds the commit of a ref', async () => {
  const { p, fake } = make();
  const a = await p.write('a.org', 'one\n');
  await p.write('b.org', 'other\n');
  await p.write('a.org', 'two\n', { baseVersion: a.version });
  const [c1, c2] = [fake.history[0].sha, fake.history[2].sha];
  assert.deepEqual((await p.commits('a.org')).map((c) => c.sha), [c2, c1]);
  assert.equal((await p.commits('a.org'))[0].subject, 'Update a.org');
  assert.ok(fake.calls.some((c) => c.path.endsWith('/commits') && c.search.includes('path=a.org') && c.search.includes('sha=main')));
  assert.equal((await p.readAt('a.org', c1)).text, 'one\n');
  assert.equal((await p.readAt('a.org', fake.history[1].sha)).text, 'one\n');
  assert.equal(await p.readAt('b.org', c1), null);
  fake.tags.set('v1', c1);
  assert.equal((await p.readAt('a.org', 'v1')).text, 'one\n');
  assert.equal(await p.commitOf('main'), c2);
  assert.equal(await p.commitOf('v1'), c1);
  assert.equal(await p.commitOf('nosuch'), null);
});

test('github: commits carry their dates and pages, and a commit says how many lines it changed in a file', async () => {
  const { p, fake } = make();
  const a = await p.write('a.org', 'one\ntwo\n');
  await p.write('a.org', 'one\nthree\nfour\n', { baseVersion: a.version });
  const log = await p.commits('a.org');
  assert.match(log[0].date, /^2026-11-02T/);
  assert.deepEqual(await p.changes(log[0].sha, 'a.org'), { added: 2, removed: 1 });
  assert.equal(await p.changes(log[0].sha, 'other.org'), null);
  assert.deepEqual((await p.commits('a.org', { limit: 1, page: 2 })).map((c) => c.sha), [log[1].sha]);
  assert.ok(fake.calls.some((c) => c.search.includes('per_page=1') && c.search.includes('page=2')));
});

test('github: the debug log gets a line for each request and for the large-file steps, and never the token', async () => {
  const lines = [];
  const { p, fake } = make({}, { log: (t) => lines.push(t) });
  fake.setRaw('big.org', 'x'.repeat(2 * 1024 * 1024));
  await p.read('big.org');
  const all = lines.join('\n');
  assert.match(all, /GET \/contents\/big\.org -> 200 type=file encoding=none size=\d+ content=0/);
  assert.match(all, /GET \/git\/blobs\/\w+ -> 200/);
  assert.match(all, /blob big\.org 2097152 bytes/);
  assert.ok(!all.includes('tok'), 'the token is not logged');
});

test('github: a blob that comes short is an error, never a file that looks complete', async () => {
  const { p, fake } = make({ blobShort: true });
  fake.setRaw('big.org', big(2));
  await assert.rejects(p.read('big.org'), (e) => e instanceof GithubError && /came short: 955 of \d+ bytes/.test(e.message));
});

test('github: a repository with no commit whose branch answers 404 is empty, and Save as creates its first file', async () => {
  const gh = createFakeGithub({ empty: true, emptyRef: 404 });
  const p = createGithubProvider({ owner: 'o', repo: 'r', branch: 'main', getToken: async () => 'tok', fetch: gh.fetch });
  assert.deepEqual(await p.entries(), []);
  assert.equal(await p.read('a.org'), null);
  assert.equal((await p.write('a.org', '* A\n')).ok, true);
  assert.deepEqual(await p.list(), ['a.org']);
});

test('github: a repository the token cannot see is said so, not called a missing branch', async () => {
  const gh = createFakeGithub({ hidden: true });
  const p = createGithubProvider({ owner: 'o', repo: 'r', branch: 'main', getToken: async () => 'tok', fetch: gh.fetch });
  await assert.rejects(p.entries(), /the repository o\/r was not found/);
});

test('github: a save to a repository the token was not given says what to check, and the log has GitHub\'s words', async () => {
  const lines = [];
  const fetch = async () => ({ status: 404, json: async () => ({ message: 'Not Found' }) });
  const p = createGithubProvider({ owner: 'o', repo: 'r', branch: 'main', getToken: async () => 'tok', fetch, log: (t) => lines.push(t) });
  const hint = (e) => e instanceof GithubError && e.status === 404 && /the repository o\/r was not found\. Check its name, and on GitHub that the token's Repository access includes it/.test(e.message);
  await assert.rejects(p.write('a.org', 'x'), hint);
  await assert.rejects(p.write('a.org', 'x', { baseVersion: 'v' }), hint);
  await assert.rejects(p.writeBytes('a.png', new Blob(['x'])), hint);
  await assert.rejects(p.entries(), hint);
  assert.ok(lines.every((l) => l.endsWith('message="Not Found"')), lines[0]);
});

test('github: a token that may only read is told which permission it needs', async () => {
  const fetch = async () => ({ status: 403, json: async () => ({ message: 'Resource not accessible by personal access token' }) });
  const p = createGithubProvider({ owner: 'o', repo: 'r', branch: 'main', getToken: async () => 'tok', fetch });
  await assert.rejects(p.write('a.org', 'x'), (e) => e.status === 403 && /Contents permission the access Read and write/.test(e.message));
});

test('github: an existing repository with no such branch keeps GitHub\'s own message', async () => {
  const fetch = async (url) => (/\/repos\/o\/r$/.test(url) ? { status: 200, json: async () => ({}) } : { status: 404, json: async () => ({ message: 'Branch gone not found' }) });
  const p = createGithubProvider({ owner: 'o', repo: 'r', branch: 'gone', getToken: async () => 'tok', fetch });
  await assert.rejects(p.write('a.org', 'x'), /Branch gone not found/);
});
