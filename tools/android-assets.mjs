// Copies the web app (the files sw.js caches, plus selftest) into the Android project's assets, so the shell serves it offline.
// Usage: node tools/android-assets.mjs
import { readFileSync, mkdirSync, copyFileSync, rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

const sw = readFileSync('sw.js', 'utf8');
const list = /const FILES = \[([\s\S]*?)\];/.exec(sw)[1];
const files = [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((f) => f !== './');
const out = 'shells/android/app/src/main/assets/www';
rmSync(out, { recursive: true, force: true });
let n = 0;
for (const f of [...files, 'shells/selftest.js', 'shells/selftest.html']) {
  if (!existsSync(f)) { console.error(`missing: ${f}`); process.exitCode = 1; continue; }
  const to = join(out, f.replace(/^shells\//, ''));
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(f, to);
  n++;
}
console.log(`${n} files copied to ${out}`);
