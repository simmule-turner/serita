// Reading every table of a large file in turn (what the Document view does) must not split the whole file for each table.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tableView } from '../core/table.js';

test('reading 4,000 tables of a 40,000-line file takes seconds, not minutes', () => {
  const lines = [];
  const at = [];
  for (let i = 0; i < 4000; i++) {
    for (let j = 0; j < 6; j++) lines.push(`Text ${i}.${j}`);
    at.push(lines.length);
    lines.push('| a | b |', '|---+---|', '| 1 | 2 |', '');
  }
  const text = `${lines.join('\n')}\n`;
  assert.equal(lines.length, 40000);
  const t0 = performance.now();
  for (const line of at) assert.equal(tableView(text, line).rows.length, 3);
  assert.ok(performance.now() - t0 < 3000, `took ${Math.round(performance.now() - t0)} ms`);
});
