// Every example is listed in the service worker's files, so the app can open each one as a sample, also offline and in the Android app.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('sw.js lists every file in examples/', () => {
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const files = fs.readdirSync(new URL('../examples/', import.meta.url), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => `${e.parentPath.replace(/^.*\/examples\/?/, '')}${e.parentPath.endsWith('/examples') ? '' : '/'}${e.name}`.replace(/^\//, ''));
  const missing = files.filter((f) => !sw.includes(`'examples/${f}'`));
  assert.deepEqual(missing, []);
});
