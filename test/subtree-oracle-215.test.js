// Serita against the Emacs 30.1 answers of conformance round 0.1.215: cut, copy, paste, yank, archive, archive to sibling, the ARCHIVE tag, sorting entries, cloning with a time shift and the heading
// insertion commands on every line of four documents, under the settings of org-blank-before-new-entry, org-insert-heading-respect-content and the archive options.
// A case is [document, command, setting, line, cursor, destination line, buffer after, archive file after, killed text].
// Cases where Emacs depends on its own clock (a date tree) or on a repeating task being marked done are not in the file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as E from '../core/outline-edit.js';
import * as S from '../core/subtree.js';
import * as F from '../core/refile.js';
import { sortEntries } from '../core/sort-entries.js';
import { cloneSubtree, parseShift } from '../core/clone.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/subtree-oracle-215.json', import.meta.url), 'utf8'));
const lines = (t) => t.split('\n');
const norm = (t) => (t == null ? t : t.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, 'UUID').replace(/:ARCHIVE_TIME: \d{4}-\d\d-\d\d \w{3} \d\d:\d\d/g, ':ARCHIVE_TIME: T'));
const findLine = (t, s) => lines(t).indexOf(s);

const run = (text, cmd, set, line, col, dest) => {
  const ls = lines(text);
  if (cmd === 'cut' || cmd === 'cut2') { const r = S.cutSubtree(text, line, cmd === 'cut' ? 1 : 2); return { text: r.text, kill: r.killed }; }
  if (cmd === 'copy' || cmd === 'copy2') { const r = S.subtreeAt(text, line, cmd === 'copy' ? 1 : 2); return { text, kill: r.text }; }
  if (/^(cutpaste|copypaste|copyyank|cutyank)/.test(cmd)) {
    const k = S.cutSubtree(text, line, 1);
    const t2 = cmd.startsWith('copy') ? text : k.text;
    const dl = findLine(t2, ls[dest]);
    if (cmd.endsWith('yank')) { const l2 = lines(t2); l2.splice(dl, 0, ...k.killed.replace(/\n$/, '').split('\n')); return { text: l2.join('\n') }; } // org-yank inserts the text as it is
    return { text: S.pasteSubtree(t2, dl, 0, k.killed, cmd === 'cutpaste4' ? { after: true } : cmd === 'cutpaste2' ? { level: 2 } : {}).text };
  }
  if (cmd === 'archive' || cmd === 'sibling' || cmd === 'tag') {
    const NOW = new Date(2026, 10, 26, 9, 30);
    if (cmd === 'tag') return { text: F.toggleArchiveTag(text, line, -77).text, archive: null };
    if (cmd === 'sibling') return { text: F.archiveToSibling(text, line, { now: NOW, column: -77 }).text, archive: null };
    const o = { fileName: 'a.org', category: 'a', now: NOW, archiveText: null, column: -77, location: set === 'samefile' || set === 'reversed' ? '::* Archived' : '%s_archive::' };
    if (set === 'reversed') o.reverse = true;
    if (set === 'markdone') o.markDone = true;
    if (set === 'ctx') o.contextInfo = ['time', 'category'];
    if (set === 'itags') o.inheritTags = true;
    const r = F.archiveSubtree(text, line, o);
    return { text: r.text, archive: r.archive ? r.archive.text : null };
  }
  if (/^clone\d/.test(cmd)) {
    const n = Number(cmd.slice(5));
    let id = 0;
    return { text: cloneSubtree(text, line, n, parseShift({ 1: '+1d', 2: '+1w', 3: '+1m' }[n]), { newId: () => `ID${id++}` }).text.replace(/ID\d+/g, 'UUID') };
  }
  if (cmd.startsWith('sort')) {
    const k = cmd.replace(/^sort(buf)?/, '');
    const r = sortEntries(text, line, k === 'ac' ? 'a' : k === 'tl' ? 't' : k, { withCase: k === 'ac', now: new Date(2026, 10, 26, 9, 30), range: cmd.startsWith('sortbuf') ? { from: 0, to: ls.length } : null });
    return { text: r.error ? `(err "${r.error}")` : r.text };
  }
  const len = ls[line].length;
  const c = col === 'bol' ? 0 : col === 'mid' ? Math.min(text === fx.docs.PL ? 3 : 4, len) : len;
  const o = { blank: set === 'blankt' ? 't' : set === 'blanknil' ? 'nil' : 'auto', respect: set === 'respect' || cmd === 'resp' || cmd === 'todoresp', arg: /16$/.test(cmd) ? 16 : cmd === 'c4' ? 4 : 0 };
  if (cmd.startsWith('todo')) o.todo = E.newTodoKeyword(text, line);
  return { text: E.insertHeading(text, line, c, o).text };
};

test('subtree, archive and heading insertion commands give the answers of Emacs 30.1 (conformance 0.1.215)', () => {
  E.todoStatisticsFrom(() => ({ hierarchical: true, provide: 't', column: -77 }));
  const bad = [];
  for (const [doc, cmd, set, line, col, dest, text, archive, kill] of fx.cases) {
    const r = run(fx.docs[doc], cmd, set, line, col, dest);
    // the 0.1.215 answers for an archive in the same file came from a buffer with no file and carry the "Archived entries" note; Emacs 30.1 adds none (conformance 0.1.225)
    const want = (set === 'samefile' || set === 'reversed') && cmd === 'archive' ? text.replace('\nArchived entries from file a.org\n\n', '') : text;
    // the 0.1.215 harness opened new archive files in Org mode, so they had no mode line; Emacs adds one to a file not named *.org (conformance 0.1.237)
    const same = norm(r.text) === want && (cmd !== 'archive' && cmd !== 'sibling' || norm(r.archive?.replace(/^#    -\*- mode: org -\*-\n\n/, '') ?? null) === (archive ?? null)) && (r.kill === undefined || r.kill === kill);
    if (!same) bad.push(`${doc} ${cmd} ${set} ${line} ${col}`);
  }
  assert.deepEqual(bad, []);
  assert.ok(fx.cases.length > 1200);
});
