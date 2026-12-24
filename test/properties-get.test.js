// Property lookup, matches and the drawer before the first heading against Emacs 30.1 (conformance 0.1.244 pr-*).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyze } from '../core/outline.js';
import { propertyInheritanceFrom, propertyValue, valuesFor } from '../core/property-get.js';
import { matcher } from '../core/sparse.js';
import { deleteProperty, insertPropertyDrawer, setProperty } from '../core/properties.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/properties-244.json', import.meta.url), 'utf8'));
const a = analyze(fx.text);
const withInheritance = (text, fn) => { propertyInheritanceFrom(() => text); try { fn(); } finally { propertyInheritanceFrom(() => ''); } };

for (const setting of ['nil', 't', '"^P"', 'Q K']) {
  test(`org-entry-get with org-use-property-inheritance ${setting}`, () => withInheritance(setting, () => {
    for (const [s, head, name, ...want] of fx.get) if (s === setting) {
      const h = head === null ? null : a.heads.find((x) => x.title === head);
      assert.deepEqual([false, true, 'selective'].map((how) => propertyValue(fx.text, h, name, how)), want, `${name} at ${head}`);
    }
  }));
  test(`property matches with org-use-property-inheritance ${setting}`, () => withInheritance(setting, () => {
    for (const [s, match, want] of fx.match) if (s === setting) { const fits = matcher(match, a); assert.deepEqual(a.heads.filter((h) => fits(h, fx.text, 'zz')).map((h) => h.title), want, match); }
  }));
}

test('the drawer before the first heading is set, emptied and made where Emacs does', () => {
  for (const [text, set, removed, drawer] of fx.file) {
    const at = text.startsWith('* ') ? 0 : null;
    assert.equal(setProperty(text, at, 'NEW', 'v').text, set);
    assert.equal(deleteProperty(set, at, 'NEW').text, removed);
    assert.equal(insertPropertyDrawer(removed, at).text, drawer);
  }
});

test('NAME_ALL is found in the drawer above, the file drawer and a #+PROPERTY: line; :ETC is not a value', () => {
  const two = a.heads.find((h) => h.title === 'two').line;
  assert.deepEqual(valuesFor(fx.text, two, 'Color'), ['red', 'green', 'blue']);
  assert.deepEqual(valuesFor(fx.text, two, 'Y'), ['1', '2', '3']);
  assert.deepEqual(valuesFor(fx.text, two, 'Z'), ['a', 'b', 'c d']);
  assert.deepEqual(valuesFor('* h\n:PROPERTIES:\n:C_ALL: a b :ETC\n:END:\n', 0, 'C'), ['a', 'b']);
});
