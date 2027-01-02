// The keyboard callback of followViewport: told once when the on-screen keyboard opens and once when it is put away.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { followViewport, keyboardSize } from '../app/ui/viewport.js';

function fakeWindow() {
  const listeners = {};
  const vv = { height: 800, width: 400, offsetTop: 0, addEventListener: (n, f) => { (listeners[n] ??= []).push(f); }, removeEventListener() {} };
  const style = {};
  const win = { performance, innerHeight: 800, scrollX: 0, scrollY: 0, visualViewport: vv, addEventListener() {}, removeEventListener() {}, scrollTo() {}, document: { body: { scrollTop: 0, style: {}, classList: { toggle() {} } }, activeElement: { tagName: 'BODY' }, addEventListener() {}, removeEventListener() {}, documentElement: { style: { setProperty: (k, v) => { style[k] = v; } }, classList: { toggle() {} } } } };
  return { win, vv, focus: (on) => { win.document.activeElement = { tagName: on ? 'TEXTAREA' : 'BODY' }; }, resize: () => listeners.resize.forEach((f) => f()) };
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

test('viewport: on an installed iPhone app the window shrinks with the keyboard, which is told by the field in focus', () => {
  const { win, vv, focus, resize } = fakeWindow();
  const seen = [];
  followViewport(win, (open) => seen.push(open));
  focus(true);
  win.innerHeight = 500; vv.height = 500; resize();
  win.innerHeight = 480; vv.height = 480; resize();
  focus(false);
  win.innerHeight = 800; vv.height = 800; resize();
  assert.deepEqual(seen, [true, false]);
});

test('viewport: a window that shrinks with no field in focus is not a keyboard', () => {
  const { win, vv, resize } = fakeWindow();
  const seen = [];
  followViewport(win, (open) => seen.push(open));
  win.innerHeight = 500; vv.height = 500; resize();
  assert.deepEqual(seen, []);
});

test('viewport: a body the browser scrolled to bring a field into view goes back to its top', () => {
  const { win, resize } = fakeWindow();
  followViewport(win);
  win.document.body.scrollTop = 53; resize();
  assert.equal(win.document.body.scrollTop, 0);
});

test('viewport: the size of the keyboard is kept by the width of the screen', () => {
  const kept = new Map(); const size = keyboardSize({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) });
  assert.equal(size.at(393), 0);
  size.keep(393, 384); size.keep(852, 210);
  assert.deepEqual([size.at(393), size.at(852), size.at(400)], [384, 210, 0]);
});
