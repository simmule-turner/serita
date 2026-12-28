// A small fake of the GitHub contents and trees endpoints, built from GitHub's published
// documentation. It is a test aid, not a copy of GitHub: where the documentation is silent
// (which status a stale sha gets) the options below let tests try each possibility.

// `branch` is the branch the repository has, `empty` makes it a repository with no commit (the Git database endpoints answer 409, the contents endpoint 404 and a first
// write creates the branch; `emptyRef` 404 is what GitHub was seen to answer for a reference then), `hidden` one the token cannot see, and `largeAs` is what the contents endpoint does for a file over 1 MB ('none' answers 200 with encoding none, 'too_large' answers 403).
export function createFakeGithub({ staleStatus = 409, missingWithShaStatus = 404, token = 'tok', truncated = false, branch = 'main', empty = false, largeAs = 'none', blobShort = false, emptyRef = 409, hidden = false } = {}) {
  const files = new Map(); // path -> { text, sha }
  const history = []; // commits, oldest first: { sha, path, text, subject }
  const commit = (path, text, subject) => history.push({ sha: (history.length + 1).toString(16).padStart(40, '0'), path, text, subject, date: new Date(Date.UTC(2026, 10, 1 + history.length, 12)).toISOString() });
  const tags = new Map(); // tag -> commit sha
  const textAt = (path, sha) => { for (let i = history.findLastIndex((c) => c.sha === sha); i >= 0; i--) if (history[i].path === path) return history[i].text; return null; };
  const calls = [];
  const made = new Map(); // trees and commits made through the Git database
  let between = null; // runs once, just before the branch moves: another commit coming in
  let n = 0;
  const reply = (status, json, raw) => ({ status, json: async () => json, headers: { get: () => null }, blob: async () => new Blob([raw ?? '']) });
  const MB = 1024 * 1024;
  const b64 = (t) => Buffer.from(t, 'utf8').toString('base64').replace(/(.{60})/g, '$1\n');

  const fetch = async (url, init = {}) => {
    const u = new URL(url);
    const method = init.method ?? 'GET';
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ method, path: u.pathname, search: u.search, body, headers: init.headers });
    if (init.headers?.Authorization !== `Bearer ${token}`) return reply(401, { message: 'Bad credentials' });

    const m = /^\/repos\/([^/]+)\/([^/]+)(?:\/(branches|contents|git\/trees|git\/commits|git\/refs|git\/ref|git\/tags|git\/blobs|commits)(?:\/(.*))?)?$/.exec(u.pathname);
    if (!m) return reply(404, { message: 'Not Found' });
    if (hidden) return reply(404, { message: 'Not Found' });
    if (!m[3]) return reply(200, { name: m[2] });
    if (m[3] === 'branches') return reply(200, empty && !history.length ? [] : [{ name: branch }]);
    if (m[3] === 'git/blobs') {
      const f = [...files.values()].find((x) => x.sha === decodeURIComponent(m[4]));
      if (!f) return reply(404, { message: 'Not Found' });
      const bytes = Buffer.from(f.text, 'utf8');
      return reply(200, { sha: f.sha, size: bytes.length, encoding: 'base64', content: (blobShort ? bytes.subarray(0, 955) : bytes).toString('base64').replace(/(.{60})/g, '$1\n') });
    }
    if (m[3] === 'git/ref') {
      const [kind, ...name] = decodeURIComponent(m[4]).split('/');
      if (empty && !history.length) return emptyRef === 404 ? reply(404, { message: 'Not Found' }) : reply(409, { message: 'Git Repository is empty.' });
      if (kind === 'heads' && name.join('/') === branch) return reply(200, { object: { type: 'commit', sha: history.at(-1).sha } });
      if (kind === 'tags' && tags.has(name.join('/'))) return reply(200, { object: { type: 'commit', sha: tags.get(name.join('/')) } });
      return reply(404, { message: 'Not Found' });
    }
    if (empty && !history.length && (m[3] === 'commits' || m[3] === 'git/trees')) return reply(409, { message: 'Git Repository is empty.' });
    if (m[3] === 'commits') {
      if (m[4] === undefined) {
        const only = u.searchParams.get('path');
        return reply(200, history.filter((c) => !only || c.path === only).reverse().slice((Number(u.searchParams.get('page') ?? 1) - 1) * Number(u.searchParams.get('per_page') ?? 30)).slice(0, Number(u.searchParams.get('per_page') ?? 30)).map((c) => ({ sha: c.sha, commit: { message: c.subject, committer: { date: c.date } } })));
      }
      const ref = decodeURIComponent(m[4]);
      const sha = ref === branch ? history.at(-1)?.sha : tags.get(ref) ?? history.find((c) => c.sha === ref)?.sha;
      if (!sha) return reply(422, { message: 'No commit found for the ref' });
      const at = history.findIndex((c) => c.sha === sha);
      const before = history.slice(0, at).findLast((c) => c.path === history[at].path)?.text ?? '';
      const lines = (t) => t.split('\n').filter((x) => x !== '');
      const had = lines(before);
      const added = lines(history[at].text).filter((x) => !had.includes(x)).length;
      const removed = had.filter((x) => !lines(history[at].text).includes(x)).length;
      return reply(200, { sha, files: [{ filename: history[at].path, additions: added, deletions: removed }] });
    }
    const rest = decodeURIComponent(m[4]);

    if (m[3] === 'git/commits' && method === 'GET') return reply(200, { sha: rest, tree: { sha: `tree-of-${rest}` } });
    if (m[3] === 'git/trees' && method === 'POST') {
      for (const e of body.tree) if (e.sha === null && !files.has(e.path)) return reply(422, { message: 'GitRPC::BadObjectState' });
      made.set(`tree${++n}`, body); return reply(201, { sha: `tree${n}` });
    }
    if (m[3] === 'git/commits' && method === 'POST') { made.set(`commit${++n}`, body); return reply(201, { sha: `commit${n}` }); }
    if (m[3] === 'git/refs' && method === 'PATCH') {
      const c = made.get(body.sha);
      between?.();
      if (c.parents[0] !== history.at(-1).sha) return reply(422, { message: 'Update is not a fast forward' });
      const bySha = new Map([...files.values()].map((f) => [f.sha, f.text]));
      const named = made.get(c.tree).tree;
      for (const e of named) if (e.sha === null) files.delete(e.path);
      for (const e of named) if (e.sha !== null) { files.set(e.path, { text: bySha.get(e.sha), sha: e.sha }); commit(e.path, bySha.get(e.sha), c.message); }
      return reply(200, { object: { sha: body.sha } });
    }
    if (m[3] === 'git/trees') {
      return reply(200, {
        truncated,
        tree: [...files].map(([path, f]) => ({ path, mode: '100644', type: 'blob', sha: f.sha, size: Buffer.byteLength(f.text) })).concat([{ path: 'some-dir', type: 'tree', sha: 'x' }]),
      });
    }

    const cur = files.get(rest);
    const at = u.searchParams.get('ref');
    if (method === 'GET' && at && at !== branch) {
      const sha = tags.get(at) ?? history.find((c) => c.sha === at)?.sha;
      if (!sha) return reply(404, { message: 'No commit found for the specified ref' });
      const old = textAt(rest, sha);
      return old === null ? reply(404, { message: 'Not Found' }) : reply(200, { type: 'file', encoding: 'base64', size: old.length, path: rest, sha: `at-${sha.slice(-4)}`, content: b64(old) });
    }
    if (method === 'GET' && cur && cur.text.length > MB) {
      const accept = init.headers?.Accept ?? '';
      if (/raw/.test(accept)) return reply(200, null, cur.text);
      if (/object/.test(accept)) return reply(200, { type: 'file', encoding: 'none', size: Buffer.byteLength(cur.text), path: rest, sha: cur.sha, content: '' });
      return largeAs === 'too_large' ? reply(403, { message: 'This API returns blobs up to 1 MB in size. The requested blob is too large to fetch via the API.', errors: [{ resource: 'Blob', field: 'data', code: 'too_large' }] })
        : reply(200, { type: 'file', encoding: 'none', size: Buffer.byteLength(cur.text), path: rest, sha: cur.sha, content: '' });
    }
    if (method === 'GET') {
      return cur ? reply(200, { type: 'file', encoding: 'base64', size: cur.text.length, path: rest, sha: cur.sha, content: b64(cur.text) })
        : reply(404, { message: 'Not Found' });
    }
    if (method === 'PUT') {
      const text = Buffer.from(body.content, 'base64').toString('utf8');
      if (cur) {
        if (body.sha === undefined) return reply(422, { message: '"sha" wasn\'t supplied.' });
        if (body.sha !== cur.sha) return reply(staleStatus, { message: 'does not match' });
        files.set(rest, { text, sha: `sha${++n}` }); commit(rest, text, body.message);
        return reply(200, { content: { path: rest, sha: files.get(rest).sha }, commit: { message: body.message } });
      }
      if (body.sha !== undefined) return reply(missingWithShaStatus, { message: 'Not Found' });
      files.set(rest, { text, sha: `sha${++n}` }); commit(rest, text, body.message);
      return reply(201, { content: { path: rest, sha: files.get(rest).sha }, commit: { message: body.message } });
    }
    if (method === 'DELETE') {
      if (!cur) return reply(404, { message: 'Not Found' });
      if (body.sha !== cur.sha) return reply(staleStatus, { message: 'does not match' });
      files.delete(rest);
      return reply(200, { content: null, commit: { message: body.message } });
    }
    return reply(405, { message: 'Method Not Allowed' });
  };

  return { interrupt: (fn) => { between = () => { between = null; fn(); }; }, fetch, files, calls, history, tags, setRaw: (path, text) => { files.set(path, { text, sha: `sha${++n}` }); commit(path, text, 'raw'); } };
}
