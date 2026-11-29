// The keyboard callback of followViewport: told once when the on-screen keyboard opens and once when it is put away.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { followViewport } from '../app/ui/viewport.js';

function fakeWindow() {
  const listeners = {};
  const vv = { height: 800, offsetTop: 0, addEventListener: (n, f) => { (listeners[n] ??= []).push(f); }, removeEventListener() {} };
  const style = {};
  const win = { innerHeight: 800, scrollX: 0, scrollY: 0, visualViewport: vv, addEventListener() {}, removeEventListener() {}, scrollTo() {}, document: { documentElement: { style: { setProperty: (k, v) => { style[k] = v; } }, classList: { toggle() {} } } } };
  return { win, vv, resize: () => listeners.resize.forEach((f) => f()) };
}

test('viewport: the keyboard callback is called when the keyboard opens and when it closes, not for other resizes', () => {
  const { win, vv, resize } = fakeWindow();
  const seen = [];
  followViewport(win, (open) => seen.push(open));
  vv.height = 500; resize();
  vv.height = 480; resize();
  vv.height = 800; resize();
  vv.height = 790; resize();
  assert.deepEqual(seen, [true, false]);
});
