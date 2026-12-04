// The saved Light and Dark colors: which values are kept and the style they make.
import test from 'node:test';
import assert from 'node:assert/strict';

// colors.js reads the document only in defaultColor, which the browser test covers.
const { COLORS, isHex, savedColors, colorStyle } = await import('../app/ui/colors.js');

test('the colors are listed by label', () => {
  const labels = COLORS.map((c) => c[1]);
  assert.deepEqual(labels, [...labels].sort((a, b) => a.localeCompare(b)));
  assert.equal(new Set(COLORS.map((c) => c[0])).size, COLORS.length);
});

test('a saved set keeps known variables with a six-digit hex value', () => {
  assert.deepEqual(savedColors('{"--bg":"#ABCDEF","--fg":"red","--nope":"#000000","--line":"#123"}'), { '--bg': '#abcdef' });
  assert.deepEqual(savedColors(''), {});
  assert.deepEqual(savedColors('not json'), {});
  assert.ok(isHex('#00ff7f') && !isHex('00ff7f') && !isHex('#00ff7'));
});

test('the style puts the light set on :root and the dark set under data-theme dark', () => {
  assert.equal(colorStyle({ '--bg': '#ffffff' }, { '--bg': '#000000', '--fg': '#eeeeee' }), ':root { --bg: #ffffff; }\n:root[data-theme="dark"] { --bg: #000000; --fg: #eeeeee; }\n');
  assert.equal(colorStyle({}, {}), '');
});
