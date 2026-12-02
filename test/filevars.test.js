// File-local variables: the first line and the Local Variables block, for buffer-read-only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileReadOnly, fileVariables } from '../core/filevars.js';

test('filevars: the first line sets buffer-read-only', () => {
  assert.equal(fileReadOnly('# -*- buffer-read-only: t; -*-\n* A\n'), true);
  assert.equal(fileReadOnly('# -*- mode: org; buffer-read-only: t -*-\n'), true);
  assert.equal(fileReadOnly('# -*- buffer-read-only: nil -*-\n'), false);
  assert.equal(fileReadOnly('#!/bin/sh\n# -*- buffer-read-only: t -*-\n'), true);
});

test('filevars: only the first line counts, not a later -*- line', () => {
  assert.equal(fileReadOnly('* A\n# -*- buffer-read-only: t -*-\n'), false);
});

test('filevars: a Local Variables block at the end sets it, and wins over the first line', () => {
  assert.equal(fileReadOnly('* A\ntext\n# Local Variables:\n# buffer-read-only: t\n# End:\n'), true);
  assert.equal(fileReadOnly('# -*- buffer-read-only: t -*-\n* A\n# Local Variables:\n# buffer-read-only: nil\n# End:\n'), false);
  assert.deepEqual(fileVariables('* A\n'), {});
});

test('filevars: a block whose lines lack the prefix ends', () => {
  assert.equal(fileReadOnly('# Local Variables:\nbuffer-read-only: t\n'), false);
});
