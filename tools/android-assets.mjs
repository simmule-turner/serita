// Copies the web app (the files sw.js caches) and a shell's own pages into the shell, which serves them offline.
// Usage: node tools/android-assets.mjs      for Android, with the self-test; tools/ios-assets.mjs does it for iOS
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync, existsSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Fills the folder `out` anew with the app and the files of `pages`, which come to lie beside index.html. Returns the web version. */
export function copyApp(out, pages) {
  const list = /const FILES = \[([\s\S]*?)\];/.exec(readFileSync('sw.js', 'utf8'))[1];
  const files = [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((f) => f !== './');
  rmSync(out, { recursive: true, force: true });
  let n = 0;
  for (const [from, name] of [...files.map((f) => [f, f]), ...pages.map((f) => [f, basename(f)])]) {
    if (!existsSync(from)) { console.error(`missing: ${from}`); process.exitCode = 1; continue; }
    const to = join(out, name);
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(from, to);
    n++;
  }
  const webVersion = /VERSION = '([^']+)'/.exec(readFileSync('app/version.js', 'utf8'))[1];
  console.log(`${n} files copied to ${out}; web version ${webVersion}`);
  return webVersion;
}

if (process.argv[1] && fileURLToPath(import.meta.url).endsWith(basename(process.argv[1]))) {
  // The shell's version name is "<web version>+shell.<shell version>" (see shells/android/app/build.gradle.kts); the web version is read from here.
  writeFileSync('shells/android/app/web-version.txt', `${copyApp('shells/android/app/src/main/assets/www', ['shells/selftest.js', 'shells/selftest.html'])}\n`);
}
