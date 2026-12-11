import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selftest } from '../shells/selftest.js';
import { createMockShell } from './native-mock.js';

test('native: the self-test that runs on the phone passes against the mock shell', async () => {
  const shell = createMockShell();
  shell.willPickFolder('Test', {});
  const lines = [];
  const failed = await selftest(shell.bridge.call, (l) => lines.push(l));
  assert.equal(failed, 0, lines.filter((l) => l.startsWith('FAIL')).join('\n'));
  assert.equal(lines.at(-1), 'all ok');
  assert.equal(shell.log.notifications.size, 0);
});

test('native: the self-test reports a cancelled folder and a reminder that is not allowed', async () => {
  const shell = createMockShell({ capabilities: { notify: { available: false, reason: 'alarms are not allowed' } } });
  const lines = [];
  const failed = await selftest(shell.bridge.call, (l) => lines.push(l));
  assert.equal(failed, 1);
  assert.ok(lines.some((l) => l === 'skipped reminder: alarms are not allowed'));
  assert.ok(lines.some((l) => l.startsWith('FAIL folder granted')));
});
