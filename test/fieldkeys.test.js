import test from 'node:test';
import assert from 'node:assert/strict';
import { createFieldKeys } from '../app/ui/fieldkeys.js';

/** A field that behaves as an input does for the keys the handler leaves alone. */
function field(value) {
  const kills = [];
  const said = [];
  const handle = createFieldKeys({ killRing: { kill: (s, o) => { if (o?.append && kills.length) kills[0] = o.before ? s + kills[0] : kills[0] + s; else kills.unshift(s); }, get: (n) => kills[n], size: () => kills.length }, enabled: () => true, say: (t) => said.push(t), beep: () => {} });
  const input = { value, dataset: {}, selectionStart: value.length, selectionEnd: value.length, setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; }, dispatchEvent() {} };
  const press = (k) => {
    const m = /^(C-)?(M-)?(.+)$/.exec(k);
    const key = { SPC: ' ', DEL: 'Backspace', RET: 'Enter', TAB: 'Tab' }[m[3]] ?? m[3];
    const e = { key, ctrlKey: !!m[1], altKey: !!m[2], metaKey: false, shiftKey: false };
    if (handle(e, input)) return true;
    if (!e.ctrlKey && !e.altKey && [...key].length === 1) { const p = input.selectionStart; input.value = input.value.slice(0, p) + key + input.value.slice(p); input.setSelectionRange(p + 1, p + 1); }
    return false;
  };
  return { input, said, press: (keys) => keys.split(' ').map(press), handle };
}

test('undo, counts and C-q in a field do what Emacs does (conformance 0.1.251 mb-*)', () => {
  for (const [keys, want] of [['C-u 3 C-b C-k', 'one two th'], ['C-u C-b C-d', 'one two tree'], ['M-DEL C-/', 'one two three'], ['z z M-DEL C-/ C-/', 'one two three'], ['C-q C-a', 'one two three\u0001'], ['C-q 1 0 1', 'one two threeA'], ['C-u 5 z', 'one two threezzzzz']]) {
    const f = field('one two three');
    f.press(keys);
    assert.equal(f.input.value, want, keys);
  }
});

test('undoing stops at the start, and a key after it lets the undoing be undone', () => {
  const f = field('one two');
  f.press('M-DEL C-/ C-/');
  assert.equal(f.input.value, 'one two');
  assert.equal(f.said.at(-1), 'No further undo information');
  f.press('C-a C-/');
  assert.equal(f.input.value, 'one ');
});

test('octal digits end at RET, which is then not an answer', () => {
  const f = field('');
  f.press('C-q 1 0');
  assert.equal(f.handle.waiting(f.input), true);
  assert.deepEqual(f.press('RET'), [true]);
  assert.equal(f.input.value, '\b');
  assert.equal(f.handle.waiting(f.input), false);
});
