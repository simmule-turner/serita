// Serves the app to Safari on a simulated iPhone, with tools/ios/tour.js added to its page, and passes on what the tour reports. With a service worker that does nothing, so that every start reads the files as they are.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.org': 'text/plain; charset=utf-8', '.el': 'text/plain; charset=utf-8' };

/** `on` has a function for each report: picture(found), keyboard(found), done() and failed(found). The page waits until it has run. */
export function serve(port, on) {
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    try {
      if (req.method === 'POST' && path.startsWith('/__')) {
        let body = ''; for await (const part of req) body += part;
        await on[path.slice(3)]?.(JSON.parse(body));
        res.writeHead(204).end();
        return;
      }
      if (path.includes('..')) { res.writeHead(404).end(); return; }
      if (path === '/sw.js') { res.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store' }).end('// no cache in the tour\n'); return; }
      if (path === '/empty') { res.writeHead(200, { 'content-type': TYPES['.html'] }).end('<!DOCTYPE html><title>Serita</title><p>Serita'); return; }
      const file = path.endsWith('/') ? `${path}index.html` : path;
      let data = await readFile(join(process.cwd(), file));
      if (file === '/index.html') data = data.toString('utf8').replace('</body>', '<script type="module" src="tools/ios/tour.js"></script></body>');
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(data);
    } catch (e) { res.writeHead(e.code === 'ENOENT' || e.code === 'EISDIR' ? 404 : 500).end(); }
  });
  return new Promise((done) => { server.listen(port, '127.0.0.1', () => done(server)); });
}
