// The saved Light and Dark colors: which values are kept and the style they make.
import test from 'node:test';
import assert from 'node:assert/strict';

// colors.js reads the document only in defaultColor, which the browser test covers.
const { COLOR_GROUPS, COLOR_NAMES, isHex, savedColors, colorStyle } = await import('../app/ui/colors.js');

test('the colors are in groups, by name in each, and every one is in both themes of app.css', async () => {
  const { readFileSync } = await import('node:fs');
  const [light, dark] = readFileSync(new URL('../app.css', import.meta.url), 'utf8').split('\n');
  for (const g of COLOR_GROUPS) for (const rows of [g.rows, g.more]) assert.deepEqual(rows.map((r) => r.label), rows.map((r) => r.label).sort((a, b) => a.localeCompare(b)), g.title);
  assert.equal(new Set(COLOR_NAMES).size, COLOR_NAMES.length);
  for (const g of COLOR_GROUPS) { const labels = [...g.rows, ...g.more].map((r) => r.label); assert.equal(new Set(labels).size, labels.length, g.title); }
  for (const name of COLOR_NAMES) assert.ok(light.includes(` ${name}:#`) && dark.includes(` ${name}:#`), name);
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
