// Puts the web app on a plain web server (nginx, for example): copies its files into SITE/serita and writes SITE/index.html, a list of the apps in SITE.
// Usage: node tools/make-site.mjs SITE      (SITE: the folder the web server serves; run it again for every new version)
// Every folder of SITE with an index.html is in the list, with the name, icon and description of its manifest. An index.html that this script did not write is left alone.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MARK = '<!-- written by tools/make-site.mjs of Serita -->';
const root = fileURLToPath(new URL('..', import.meta.url));
const stop = (text) => { console.error(`Stopped: ${text}`); process.exit(1); };
const read = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : '');
const escape = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const plain = (s) => s.replace(/&(lt|gt|quot|#39|amp);/g, (_, n) => ({ lt: '<', gt: '>', quot: '"', '#39': "'", amp: '&' })[n]);
const versionOf = (dir) => /VERSION = '([^']+)'/.exec(read(join(dir, 'app/version.js')))?.[1];

/** Copies the files the app caches, and the service worker, to a new folder that then takes the place of the old one: nobody gets half of a version. */
function copyApp(site) {
  const list = /const FILES = \[([\s\S]*?)\];/.exec(readFileSync(join(root, 'sw.js'), 'utf8'))[1];
  const files = new Set(['index.html', 'sw.js', ...[...list.matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((f) => f !== './')]);
  const to = join(site, 'serita'); const fresh = join(site, '.serita-new'); const old = join(site, '.serita-old');
  const before = versionOf(to);
  if (existsSync(to) && before === undefined) stop(`${to} is there and is not Serita; move it away first`);
  for (const d of [fresh, old]) rmSync(d, { recursive: true, force: true });
  for (const f of files) {
    mkdirSync(dirname(join(fresh, f)), { recursive: true });
    copyFileSync(join(root, f), join(fresh, f));
  }
  if (before !== undefined) renameSync(to, old);
  renameSync(fresh, to);
  rmSync(old, { recursive: true, force: true });
  console.log(`Serita ${versionOf(to)}${before !== undefined ? ` (was ${before})` : ''}: ${files.size} files in ${to}`);
}

/** What the list says of an app folder, from its manifest, else its title. */
function about(site, dir) {
  const page = read(join(site, dir, 'index.html'));
  const link = /<link[^>]*rel=["']?manifest["']?[^>]*>/i.exec(page)?.[0] ?? '';
  const file = /href=["']?([^"'\s>]+)/i.exec(link)?.[1] ?? 'manifest.json';
  let m = {};
  if (!file.startsWith('data:')) try { m = JSON.parse(read(join(site, dir, file))); } catch { /* no manifest: the title names it */ }
  const icon = (m.icons ?? []).map((i) => i.src).find((src) => src && existsSync(join(site, dir, dirname(file), src)));
  return { dir, name: m.name || plain(/<title>([^<]*)/i.exec(page)?.[1] ?? '').trim() || dir, text: m.description ?? '', icon: icon ? `${dir}/${join(dirname(file), icon)}` : null };
}

function writeIndex(site) {
  const path = join(site, 'index.html');
  const apps = readdirSync(site).filter((d) => !d.startsWith('.') && statSync(join(site, d)).isDirectory() && existsSync(join(site, d, 'index.html')))
    .map((d) => about(site, d)).sort((a, b) => a.name.localeCompare(b.name));
  const rows = apps.map((a) => `  <li><a href="${escape(encodeURIComponent(a.dir))}/">${a.icon ? `<img src="${escape(encodeURI(a.icon))}" alt="">` : '<span class="none"></span>'}<span><b>${escape(a.name)}</b>${a.text ? `<small>${escape(a.text)}</small>` : ''}</span></a></li>`);
  if (existsSync(path) && !read(path).includes(MARK)) {
    console.log(`${path} is your own page, so it was left alone. A link for it:\n  <a href="serita/">Serita</a>`);
    return;
  }
  writeFileSync(path, `<!doctype html>
${MARK}
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>Apps</title>
<style>
body { margin: 0 auto; max-width: 560px; padding: 24px 16px; font: 17px/1.4 system-ui, sans-serif; }
h1 { font-size: 24px; margin: 0 0 12px; }
ul { list-style: none; margin: 0; padding: 0; }
li + li { border-top: 1px solid #8884; }
a { display: flex; align-items: center; gap: 14px; padding: 12px 4px; color: inherit; text-decoration: none; }
a:active { background: #8882; }
img, .none { flex: none; width: 44px; height: 44px; border-radius: 10px; }
.none { background: #8884; }
b, small { display: block; }
small { opacity: 0.75; font-size: 14px; }
</style>
</head>
<body>
<h1>Apps</h1>
<ul>
${rows.join('\n')}
</ul>
</body>
</html>
`);
  console.log(`${path}: ${apps.map((a) => a.name).join(', ')}`);
}

const [target, ...rest] = process.argv.slice(2);
if (!target || target.startsWith('-') || rest.length) { console.error('Usage: node tools/make-site.mjs SITE'); process.exit(2); }
const site = resolve(target);
if (!existsSync(site) || !statSync(site).isDirectory()) stop(`${site} is not a folder`);
if (existsSync(join(site, 'app/version.js'))) stop(`${site} is a copy of Serita itself; give the folder the web server serves`);
copyApp(site);
writeIndex(site);
