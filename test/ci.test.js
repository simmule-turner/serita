// GitHub runs every browser test: the parts of test/browser/all.mjs cover the folder, and the workflow asks for all of them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { browserTests, shareOut } from './browser/all.mjs';

test('ci: the workflow runs each part of the browser tests, and each file in the folder is one of them', () => {
  const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const parts = /part: \[([\d, ]+)\]/.exec(ci)[1].split(',').map(Number);
  const of = Number(/--part \$\{\{ matrix\.part \}\}\/(\d+)/.exec(ci)[1]);
  assert.deepEqual(parts, Array.from({ length: of }, (_, i) => i + 1));
  const files = readdirSync(new URL('./browser/', import.meta.url)).filter((f) => f.endsWith('.mjs') && !['harness.mjs', 'all.mjs'].includes(f)).map((f) => f.slice(0, -4)).sort();
  assert.deepEqual(browserTests(), files);
});
test('ci: the parts together hold every test once', () => {
  const names = browserTests(); const parts = shareOut(names, 6);
  assert.deepEqual(parts.flat().sort(), names);
  assert.ok(parts.every((p) => p.length > 0));
});
