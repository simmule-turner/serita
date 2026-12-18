// The clock table under every parameter against what Emacs 30.1 (Org 9.7.11) made in conformance round 0.1.219 (the caption's time and the temporary file name are masked).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { updateBlock } from '../core/clocktable.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/clocktable-oracle-219.json', import.meta.url), 'utf8'));
const mask = (t) => t.replace(/oracle[A-Za-z0-9]{6}/g, 'oracleXXXXXX').replace(/Clock summary at \[[^\]]*\]/g, 'Clock summary at [NOW]');

test('clock tables agree with Emacs', () => {
  const bad = [];
  for (const [params, now, expected] of fx.cases) {
    const text = `${fx.doc}\n#+BEGIN: clocktable ${params}\n#+END:\n`;
    const line = text.split('\n').findIndex((l) => l.startsWith('#+BEGIN:'));
    let got;
    try { got = mask(updateBlock(text, line, { fileName: '/tmp/oracleXXXXXX.org', now: new Date(now), durationFormat: 'h:mm' }).text.split('\n').slice(line).join('\n')); } catch (e) { got = e.message; }
    if (got !== expected) bad.push(params);
  }
  assert.deepEqual(bad, []);
  assert.ok(fx.cases.length >= 50);
});
