import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { SLIDE_SCRIPT } from '../core/export-slides.js';

const policy = /http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(readFileSync(new URL('../index.html', import.meta.url), 'utf8'))?.[1] ?? '';
const directive = (name) => policy.split(';').map((d) => d.trim()).find((d) => d.startsWith(`${name} `)) ?? '';

test('the page carries a Content-Security-Policy that allows scripts only from its own files', () => {
  assert.notEqual(policy, '');
  assert.match(directive('default-src'), /^default-src 'self'$/);
  assert.doesNotMatch(directive('script-src'), /unsafe-inline|unsafe-eval|https?:|\*/);
  assert.match(directive('object-src'), /'none'/);
  assert.match(directive('base-uri'), /'none'/);
});

test('the one inline script a slide preview runs is listed by its hash, and it is the script the export writes', () => {
  const hash = createHash('sha256').update(`\n${SLIDE_SCRIPT}\n`).digest('base64');
  assert.ok(directive('script-src').includes(`'sha256-${hash}'`), `script-src lacks sha256-${hash}`);
});
