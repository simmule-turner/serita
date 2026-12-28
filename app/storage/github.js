// GitHub storage provider, over the repository contents API.
// One commit per save. The version of a file is its blob sha. The token comes from the
// platform's secure store through getToken and is never kept here.
//
// The API documentation does not say which status code a stale or missing sha produces, so any
// 404, 409 or 422 on a write is settled by reading the file again and comparing versions.

import { decodeBytes, encodeText } from '../../core/coding.js';
import { CapabilityUnavailable, NetworkUnavailable } from '../interface/contract.js';
import { fetchWithin } from './timeout.js';
import { insidePath } from '../../core/names.js';

const API_VERSION = '2026-03-10';

export class GithubError extends Error {
  /** @param {number} status @param {string} message */
  constructor(status, message) {
    super(`GitHub ${status}: ${message}`);
    this.name = 'GithubError';
    this.status = status;
  }
}

const toBase64 = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const bytesToBase64 = async (blob) => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromBase64 = (b64) => Uint8Array.from(atob(b64.replace(/\s/g, '')), (c) => c.charCodeAt(0));
const encodePath = (path) => insidePath(path).split('/').map(encodeURIComponent).join('/');
const defaultMessage = (path, kind) => `${kind === 'create' ? 'Create' : kind === 'delete' ? 'Delete' : 'Update'} ${path}`;
const renameMessage = (from, to) => `Rename ${from} to ${to}`;

/**
 * @param {{
 *   owner: string, repo: string, branch: string,
 *   getToken: () => Promise<string | null | undefined>,
 *   fetch?: typeof fetch, baseUrl?: string,
 *   message?: (path: string, kind: 'create' | 'update' | 'delete') => string,
 *   log?: (text: string) => void, a line for the debug log (never the token)
 * }} opts
 * @returns {import('./local.js').Provider}
 */
export function createGithubProvider({
  owner, repo, branch, getToken,
  fetch = fetchWithin(),
  baseUrl = 'https://api.github.com',
  message = defaultMessage,
  log = () => {},
}) {
  const repoUrl = `${baseUrl}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const contentsUrl = (path) => `${repoUrl}/contents/${encodePath(path)}`;

  async function call(method, url, body, extra = {}) {
    const token = await getToken();
    if (!token) throw new CapabilityUnavailable('storage', 'the github provider has no access token');
    let res;
    try {
      res = await fetch(url, {
        method,
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'X-GitHub-Api-Version': API_VERSION,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
          ...extra,
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (e) { log(`${method} ${new URL(url).pathname.replace(/^.*\/repos\/[^/]+\/[^/]+/, '')} failed to send: ${e?.name}: ${e?.message}`); throw new NetworkUnavailable(e); }
    let json = null;
    try { json = await res.json(); } catch { /* no body */ }
    log(`${method} ${new URL(url).pathname.replace(/^.*\/repos\/[^/]+\/[^/]+/, '')} ${extra.Accept ? `accept=${extra.Accept} ` : ''}-> ${res.status}${json && !Array.isArray(json) ? ` type=${json.type} encoding=${json.encoding} size=${json.size} content=${typeof json.content === 'string' ? json.content.length : '-'}` : ''}${res.status >= 400 && json?.message ? ` message=${JSON.stringify(json.message)}` : ''}`);
    return { status: res.status, json, etag: res.headers?.get?.('ETag') ?? undefined };
  }
  // GitHub answers 403 with these words when the token has the repository but not the permission.
  const fail = (r) => new GithubError(r.status, r.status === 403 && /not accessible by personal access token/i.test(r.json?.message ?? '')
    ? `the token lacks the permission for this in ${owner}/${repo}. On GitHub, give its Contents permission the access Read and write` : r.json?.message ?? 'request failed');
  /** A private repository the token was not given answers as one that does not exist. */
  const noRepository = () => new GithubError(404, `the repository ${owner}/${repo} was not found. Check its name, and on GitHub that the token's Repository access includes it`);

  /** `etag` is the ETag of a copy already held: the server answers 304 when it is still current, and `{ notModified: true }` comes back. */
  async function getFile(path, { etag, ref = branch } = {}) {
    const r = await call('GET', `${contentsUrl(path)}?ref=${encodeURIComponent(ref)}`, undefined, etag ? { 'If-None-Match': etag } : {});
    if (r.status === 304) return { notModified: true };
    if (r.status === 404) return null;
    // From 1 to 100 MB the contents API sends no text (encoding none, or 403 too_large): the file's sha and size say which blob to read, and the Git Data API gives
    // the blob as base64 up to 100 MB. The size is checked, so a short answer is an error and never a file that looks complete.
    const tooLarge = r.status === 403 && r.json?.errors?.some?.((e) => e.code === 'too_large');
    if (r.status !== 200 && !tooLarge) throw fail(r);
    if (!tooLarge && (Array.isArray(r.json) || r.json.type !== 'file')) throw new GithubError(0, `${path} is not a file`);
    if (tooLarge || r.json.encoding !== 'base64') {
      let o = r;
      if (tooLarge) {
        o = await call('GET', `${contentsUrl(path)}?ref=${encodeURIComponent(ref)}`, undefined, { Accept: 'application/vnd.github.object+json' });
        if (o.status === 404) return null;
        if (o.status !== 200) throw fail(o);
        if (Array.isArray(o.json?.entries) || o.json?.type !== 'file') throw new GithubError(0, `${path} is not a file`);
      }
      const b = await call('GET', `${repoUrl}/git/blobs/${encodeURIComponent(o.json.sha)}`);
      if (b.status !== 200) throw fail(b);
      if (b.json.encoding !== 'base64') throw new GithubError(0, `${path} came as ${b.json.encoding}, not base64`);
      const bytes = fromBase64(b.json.content);
      if (bytes.length !== o.json.size) throw new GithubError(0, `${path} came short: ${bytes.length} of ${o.json.size} bytes`);
      log(`blob ${path} ${bytes.length} bytes`);
      return { ...decodeBytes(bytes), version: o.json.sha };
    }
    return { ...decodeBytes(fromBase64(r.json.content)), version: r.json.sha, ...(r.etag ? { etag: r.etag } : {}) };
  }

  /** The bytes of a file as a Blob (any size the API serves raw), or null when it does not exist. A provider without byte reads has no such call. */
  async function getBytes(path, ref = branch) {
    const token = await getToken();
    if (!token) throw new CapabilityUnavailable('storage', 'the github provider has no access token');
    let res;
    try {
      res = await fetch(`${contentsUrl(path)}?ref=${encodeURIComponent(ref)}`, {
        headers: { Accept: 'application/vnd.github.raw+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': API_VERSION },
      });
    } catch (e) { log(`raw ${path} failed to send: ${e?.name}: ${e?.message}`); throw new NetworkUnavailable(e); }
    log(`raw ${path} -> ${res.status} redirected=${res.redirected} type=${res.type}`);
    if (res.status === 404) return null;
    if (res.status !== 200) throw new GithubError(res.status, 'request failed');
    let blob;
    try { blob = await res.blob(); } catch (e) { log(`raw ${path} body failed: ${e?.name}: ${e?.message}`); throw new NetworkUnavailable(e); }
    log(`raw ${path} body ${blob.size} bytes`);
    return blob;
  }

  const conflict = (cur) => ({ ok: false, conflict: { theirs: cur?.text ?? null, theirsVersion: cur?.version ?? null } });
  /** Whether the repository answers; an error that says the token cannot see it is thrown. */
  const repoExists = async () => { const { status } = await call('GET', repoUrl); if (status === 404) throw noRepository(); return status === 200; };

  /** The commits of the branch that touched `path`, newest first, a page of `limit` at a time: [{ sha, subject, date }]. */
  async function commits(path, { limit = 30, page = 1 } = {}) {
    const r = await call('GET', `${repoUrl}/commits?sha=${encodeURIComponent(branch)}&path=${encodeURIComponent(path)}&per_page=${limit}&page=${page}`);
    if (r.status === 409) return []; // an empty repository has no commits
    if (r.status !== 200) throw fail(r);
    return r.json.map((c) => ({ sha: c.sha, subject: String(c.commit?.message ?? '').split('\n')[0], date: c.commit?.committer?.date ?? c.commit?.author?.date ?? null }));
  }

  /** The lines a commit added to and removed from `path`: { added, removed }, or null when it did not touch it. */
  async function changes(sha, path) {
    const r = await call('GET', `${repoUrl}/commits/${encodeURIComponent(sha)}`);
    if (r.status !== 200) throw fail(r);
    const f = (r.json.files ?? []).find((x) => x.filename === path);
    return f ? { added: f.additions, removed: f.deletions } : null;
  }

  /**
   * The commit a branch or tag names, as its full id: null when there is none, undefined when the repository is empty. A branch name may hold slashes (feature/x), so a name is looked up as the
   * reference heads/NAME or tags/NAME, whose path the API reads whole; an annotated tag is followed to its commit.
   */
  async function refCommit(name, kinds = ['heads', 'tags']) {
    for (const kind of kinds) {
      const r = await call('GET', `${repoUrl}/git/ref/${kind}/${encodePath(name)}`);
      if (r.status === 404) continue;
      if (r.status === 409) return undefined; // an empty repository has no references
      if (r.status !== 200) throw fail(r);
      let o = r.json.object;
      if (o.type === 'tag') {
        const t = await call('GET', `${repoUrl}/git/tags/${o.sha}`);
        if (t.status !== 200) throw fail(t);
        o = t.json.object;
      }
      return o.sha;
    }
    return null;
  }

  /** Whether the repository has no branch at all: a new one with no commit. GitHub answers 404 as well as 409 when a reference of an empty repository is asked for, so its branches tell. */
  async function isEmpty() {
    const r = await call('GET', `${repoUrl}/branches?per_page=1`);
    if (r.status === 409) return true;
    if (r.status === 404) throw noRepository();
    if (r.status !== 200) throw fail(r);
    return r.json.length === 0;
  }

  /** The commit a branch, tag or commit id names, as its full id; null when there is none. */
  async function commitOf(ref) {
    if (!/^[0-9a-f]{7,40}$/i.test(ref)) return (await refCommit(ref)) ?? null;
    const r = await call('GET', `${repoUrl}/commits/${encodeURIComponent(ref)}`);
    if (r.status === 404 || r.status === 409 || r.status === 422) return null;
    if (r.status !== 200) throw fail(r);
    return r.json.sha;
  }

  const provider = {
    read: getFile,
    /** The file as it was at a branch, tag or commit; null when it did not exist then. */
    readAt: (path, ref) => getFile(path, { ref }),
    commits,
    changes,
    commitOf,
    readBytes: getBytes,

    async write(path, text, { baseVersion, coding } = {}) {
      const creating = baseVersion === undefined;
      const r = await call('PUT', contentsUrl(path), {
        message: message(path, creating ? 'create' : 'update'),
        content: toBase64(encodeText(text, coding)),
        branch,
        ...(creating ? {} : { sha: baseVersion }),
      });
      if (r.status === 200 || r.status === 201) return { ok: true, version: r.json.content.sha };
      if (r.status === 404 || r.status === 409 || r.status === 422) {
        const cur = await getFile(path);
        if (cur && cur.version !== baseVersion) return conflict(cur);
        if (!cur && (await repoExists()) && !creating) return conflict(null);
      }
      throw fail(r);
    },

    /** Creates a file from bytes. An existing file is never replaced: { ok: false, exists: true }. */
    async writeBytes(path, blob) {
      const r = await call('PUT', contentsUrl(path), { message: message(path, 'create'), content: await bytesToBase64(blob), branch });
      if (r.status === 200 || r.status === 201) return { ok: true };
      if (r.status === 409 || r.status === 422) {
        const head = await call('GET', `${contentsUrl(path)}?ref=${encodeURIComponent(branch)}`);
        if (head.status === 200) return { ok: false, exists: true };
      }
      if (r.status === 404) await repoExists();
      throw fail(r);
    },

    async entries(pathPrefix = '') {
      const head = await refCommit(branch, ['heads']);
      if (head === undefined) return []; // an empty repository lists nothing
      if (head === null) { if (await isEmpty()) return []; throw new GithubError(404, `the branch ${branch} was not found`); }
      const r = await call('GET', `${repoUrl}/git/trees/${head}?recursive=1`);
      if (r.status === 409) return [];
      if (r.status !== 200) throw fail(r);
      if (r.json.truncated) throw new GithubError(0, 'the repository is too large to list in one request');
      return r.json.tree
        .filter((e) => e.type === 'blob' && e.path.startsWith(pathPrefix))
        .map((e) => ({ path: e.path, size: typeof e.size === 'number' ? e.size : null }))
        .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    },

    async list(pathPrefix = '') {
      return (await provider.entries(pathPrefix)).map((e) => e.path);
    },

    /**
     * Renames a file in one commit, so its history can follow it: a tree with the same blob under the new name and nothing under the old one, a commit of that tree, and the
     * branch moved to the commit. The branch is never forced; when someone else's commit came in between, it is all done again once on top of that.
     */
    async move(from, to, { replace = false } = {}) {
      const [source, target] = [insidePath(from), insidePath(to)];
      const ask = async (method, path, body) => { const r = await call(method, `${repoUrl}/git/${path}`, body); if (r.status !== 200 && r.status !== 201) throw Object.assign(fail(r), { answer: r.status }); return r.json; };
      for (let attempt = 0; ; attempt++) {
        const head = await refCommit(branch, ['heads']);
        if (!head) { if (head === null && !(await isEmpty())) throw new GithubError(404, `the branch ${branch} was not found`); return { ok: false, reason: 'missing' }; }
        const { tree: { sha: base } } = await ask('GET', `commits/${head}`);
        const all = await ask('GET', `trees/${base}?recursive=1`);
        if (all.truncated) throw new GithubError(0, 'the repository is too large to list in one request');
        const file = all.tree.find((e) => e.path === source && e.type === 'blob');
        if (!file) return { ok: false, reason: 'missing' };
        const there = all.tree.find((e) => e.path === target);
        if (there && there.type !== 'blob') throw new GithubError(0, `${to} is a folder`);
        if (there && !replace) return { ok: false, reason: 'exists' };
        const entry = { mode: file.mode, type: 'blob' };
        const tree = await ask('POST', 'trees', { base_tree: base, tree: [{ path: target, ...entry, sha: file.sha }, { path: source, ...entry, sha: null }] });
        const made = await ask('POST', 'commits', { message: renameMessage(source, target), tree: tree.sha, parents: [head] });
        try { await ask('PATCH', `refs/heads/${encodePath(branch)}`, { sha: made.sha, force: false }); } catch (e) {
          if ((e.answer === 409 || e.answer === 422) && attempt === 0 && (await refCommit(branch, ['heads'])) !== head) continue;
          throw e;
        }
        return { ok: true, was: file.sha, version: file.sha };
      }
    },

    async remove(path) {
      for (let attempt = 0; attempt < 2; attempt++) {
        const cur = await getFile(path);
        if (!cur) return;
        const r = await call('DELETE', contentsUrl(path), { message: message(path, 'delete'), sha: cur.version, branch });
        if (r.status === 200) return;
        if (!(r.status === 404 || r.status === 409 || r.status === 422) || attempt === 1) throw fail(r);
      }
    },
  };
  return provider;
}
