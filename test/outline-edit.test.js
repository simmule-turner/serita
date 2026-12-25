import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cycleTodo, setTags, setPriority, KEEP_TAGS } from '../core/outline-edit.js';

test('org-checkbox-hierarchical-statistics: nil makes a cookie count every checkbox below its item', async () => {
  const { updateCheckboxCounts, checkboxHierarchyFrom } = await import('../core/outline-edit.js');
  const text = '- [ ] Top [/]\n  - [X] a\n  - [ ] b\n    - [X] c\n    - [X] d\n';
  try {
    assert.equal(updateCheckboxCounts(text).split('\n')[0], '- [ ] Top [1/2]');
    checkboxHierarchyFrom(() => false);
    assert.equal(updateCheckboxCounts(text).split('\n')[0], '- [ ] Top [3/4]');
  } finally { checkboxHierarchyFrom(() => true); }
});

test('with org-auto-align-tags nil the tags stay where they are, and new ones follow one space (conformance 0.1.251 at-*)', () => {
  const T = '* Head    :x:\n';
  assert.equal(cycleTodo(T, 0, 1, KEEP_TAGS).text, '* TODO Head    :x:\n');
  assert.equal(setTags('* Head\n', 0, ['a', 'b'], KEEP_TAGS).text, '* Head :a:b:\n');
  assert.equal(setTags(T, 0, ['x', 'y'], KEEP_TAGS).text, '* Head    :x:y:\n');
  assert.equal(setPriority(T, 0, 'A', KEEP_TAGS).text, '* [#A] Head    :x:\n');
});
