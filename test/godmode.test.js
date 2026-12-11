import test from 'node:test';
import assert from 'node:assert/strict';
import { createGod, nextKeys } from '../core/godmode.js';
import { createKeymap, TEXT_KEYS } from '../app/ui/keys.js';

// God-mode is Serita's own input method, so these cases are the rules of the manual, not replays of Emacs.
// Each case types keys and the chords that come out; the keymap says what runs.
function type(keys) {
  const g = createGod(); g.set(true);
  const km = createKeymap(TEXT_KEYS);
  const out = [];
  for (const k of keys) {
    const shift = typeof k === 'object'; const key = shift ? k.key : k;
    const pend = km.pending();
    const r = g.key(key, { shift, pending: pend !== '', accepts: (c) => nextKeys(TEXT_KEYS, pend).some((e) => e.chord === c) });
    if (r.kind !== 'chord') { out.push(r.kind === 'meta' ? r.text : r.kind); continue; }
    const before = km.pending();
    const p = km.press(r.chord);
    out.push([before, r.chord].filter(Boolean).join(' ') + (p.kind === 'run' ? ` → ${p.command}` : ''));
    if (km.pending() === '') g.done();
  }
  return out;
}
const last = (keys) => type(keys).at(-1);

test('a plain key is Control', () => { assert.equal(last(['t']), 'C-t → transpose-chars'); });
test('g is Meta for the next key', () => { assert.deepEqual(type(['g', 'x']), ['M-', 'M-x → execute-command']); assert.equal(last(['g', 'ArrowUp']), 'M-<up> → move-up'); });
test('G is Control and Meta', () => { assert.equal(last(['G', 'n']), 'C-M-n → forward-list'); });
test('c t is C-c C-t', () => { assert.equal(last(['c', 't']), 'C-c C-t → todo'); assert.equal(last(['c', 'c']), 'C-c C-c → toggle-checkbox'); });
test('punctuation after a prefix stays as typed', () => { assert.equal(last(['c', ',']), 'C-c , → priority'); assert.equal(last(['c', '.']), 'C-c . → timestamp'); assert.equal(last(['c', '/', 't']), 'C-c / t → sparse-tree-todo'); });
test('a bare / is C-/', () => { assert.equal(last(['/']), 'C-/ → undo'); });
test('f arms / as redo', () => { assert.equal(last(['f', '/']), 'C-? → redo'); assert.equal(last(['f', 's', '/']), 'C-/ → undo'); });
test('SPC switches literal mode', () => {
  assert.equal(last(['c', ' ', 'a', 'a']), 'C-c a a → agenda');
  assert.equal(last(['x', ' ', 'n', 's']), 'C-x n s → narrow-to-subtree');
  assert.equal(last(['h', ' ', 'm']), 'C-h m → describe-mode');
});
test('literal mode ends with the sequence', () => { assert.equal(last(['x', ' ', 'n', 's', 't']), 'C-t → transpose-chars'); });
test('c SPC g is C-c g, not C-c C-g', () => { assert.deepEqual(type(['c', ' ', 'g']).slice(1), ['literal', 'C-c g']); });
test('arrows, Tab and Return are never controlled', () => {
  assert.equal(type(['ArrowDown'])[0], '<down>');
  assert.equal(type(['Tab'])[0], 'TAB → cycle');
  assert.equal(type([{ key: 'Tab', shift: true }])[0], '<backtab> → cycle-global');
  assert.equal(type(['Enter'])[0], 'RET → table-next-row');
  assert.equal(type(['g', 'Enter']).at(-1), 'M-RET → insert-heading-here');
});
test('Escape cancels a sequence, then leaves', () => {
  const g = createGod(); g.set(true);
  assert.equal(g.key('Escape', { pending: true }).kind, 'cancel');
  assert.equal(g.state().on, true);
  assert.equal(g.key('Escape').kind, 'off');
  assert.equal(g.state().on, false);
});
test('exercise chords', () => {
  assert.equal(last(['c', 'x', 'i']), 'C-c C-x C-i → clock-in');
  assert.equal(last(['c', 'x', 'j']), 'C-c C-x C-j → clock-goto');
  assert.equal(last(['c', 'p']), 'C-c C-p → previous-visible-heading');
  assert.equal(last(['x', 's']), 'C-x C-s → save-buffer');
});
test('next keys list what can follow', () => {
  const n = nextKeys(TEXT_KEYS, 'C-c');
  assert.ok(n.find((e) => e.chord === 'C-t' && e.command === 'todo'));
  assert.ok(n.find((e) => e.chord === 'C-x' && e.more));
  assert.ok(nextKeys(TEXT_KEYS, 'C-c C-x').find((e) => e.chord === 'C-j' && e.command === 'clock-goto'));
});
