import { test } from 'node:test';
import assert from 'node:assert/strict';

test('org-checkbox-hierarchical-statistics: nil makes a cookie count every checkbox below its item', async () => {
  const { updateCheckboxCounts, checkboxHierarchyFrom } = await import('../core/outline-edit.js');
  const text = '- [ ] Top [/]\n  - [X] a\n  - [ ] b\n    - [X] c\n    - [X] d\n';
  try {
    assert.equal(updateCheckboxCounts(text).split('\n')[0], '- [ ] Top [1/2]');
    checkboxHierarchyFrom(() => false);
    assert.equal(updateCheckboxCounts(text).split('\n')[0], '- [ ] Top [3/4]');
  } finally { checkboxHierarchyFrom(() => true); }
});
