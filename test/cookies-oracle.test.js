// Serita against the Emacs answers of conformance round 0.1.210: every cookie command on every line of a document under eight COOKIE_DATA settings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as E from '../core/outline-edit.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/cookies-oracle.json', import.meta.url), 'utf8'));
const run = (cmd, text, line) => {
  if (cmd === 'stats') return E.updateStatisticsAt(text, line);
  if (cmd === 'ccc') {
    // the probe's search pattern could not match a [%] cookie, so Emacs ran C-c C-c at the start of the line there (conformance 0.1.228)
    const m = /\[\d*\/\d*\]/.exec(text.split('\n')[line]);
    return m ? (E.updateCookieAt(text, line, m.index + 1, { click: true })?.text ?? text) : (E.toggleCheckbox(text, line)?.text ?? text);
  }
  if (cmd === 'toggle') return E.toggleCheckbox(text, line)?.text ?? text;
  if (cmd === 'reset') return E.resetCheckboxes(text, line);
  if (cmd === 'done') return E.cycleTodo(text, line, 1, -77, 'DONE').text;
  if (cmd === 'statsall') return E.updateStatistics(text);
  if (cmd === 'statsall-at') return E.updateStatistics(text, { line });
  if (cmd === 'countall-at') return E.updateCheckboxCounts(text, { flags: E.dataAt(text, line) });
  if (cmd === 'countall') return E.updateCheckboxCounts(text, { flags: [] });
  throw new Error(cmd);
};

test('cookie commands give the answers of Emacs 30.1 on every line (conformance 0.1.210)', () => {
  E.todoStatisticsFrom(() => ({ hierarchical: true, provide: 't', column: -77 }));
  const bad = [];
  for (const [cfg, cmd, line, expected] of fx.cases) {
    const text = fx.docs[cfg];
    const got = run(cmd, text, line);
    if (got !== (expected ?? text)) bad.push(`${cfg} ${cmd} ${line}`);
  }
  assert.deepEqual(bad, []);
  assert.equal(fx.cases.length, 936);
});
