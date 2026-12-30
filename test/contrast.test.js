// The text colors of both themes have a contrast of 4.5:1 or more on every background they stand on (WCAG 2.1, 1.4.3).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { contrast, pairs } from '../tools/contrast.mjs';

test('contrast: the ratio of known colors', () => {
  assert.equal(contrast('#000', '#ffffff'), 21);
  assert.equal(contrast('#777777', '#ffffff').toFixed(2), '4.48');
});

// The --fl- and --ev- colors are Emacs's own, as asked for: a few light ones are paler. Settings, Appearance, Colors changes them.
test('contrast: no text color of a theme is under 4.5:1, but for those of Emacs', () => {
  const all = pairs(readFileSync(new URL('../app.css', import.meta.url), 'utf8'));
  assert.ok(all.length > 90);
  assert.deepEqual(all.filter((p) => p[3] < 4.5 && !/^--(?:fl|ev)-/.test(p[1])), []);
});
