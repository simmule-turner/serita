// Answers of Emacs 30.1 / Org 9.7.11 from conformance round 0.1.238 (archive and capture).
import test from 'node:test';
import assert from 'node:assert/strict';
import { archiveSubtree } from '../core/refile.js';
import { parseTemplates, expand, place } from '../core/capture.js';
import { resolveAttachments } from '../core/export-common.js';

const NOW = new Date(Date.UTC(2026, 10, 27, 9, 30));
const DOC = '* Parent\n** TODO Task\n   body\n';

test('archive properties follow the order of org-archive-save-context-info (0.1.238)', () => {
  const r = archiveSubtree(DOC, 1, { fileName: 'x.org', category: 'x', location: '%s_archive::', now: NOW, contextInfo: ['todo', 'category'], archiveText: null });
  const out = r.archive.text;
  assert.ok(out.indexOf(':ARCHIVE_TODO:') > 0 && out.indexOf(':ARCHIVE_TODO:') < out.indexOf(':ARCHIVE_CATEGORY:'), out);
});

test('a :tree-type day capture template builds a day tree (0.1.238)', () => {
  const code = '(setq org-capture-templates \'(("k" "K" entry (file+datetree "j.org") "* %i%?" :tree-type day)))';
  const t = parseTemplates(code, { now: NOW })[0];
  const e = expand(t.template, { answers: [], now: NOW });
  const out = place('', t, `${e.text.slice(0, e.caret)}Hello${e.text.slice(e.caret)}`, { date: NOW }).text;
  assert.match(out, /\* 2026\n\*\* 2026-11 November\n\*\*\* 2026-11-27 Friday\n\*\*\*\* Hello/);
});

test('an attachment link in an export names the heading\'s own :DIR: (0.1.238)', () => {
  const text = '* A\n:PROPERTIES:\n:DIR: data/a\n:END:\n[[attachment:x.pdf]]\n** Child\n[[attachment:y.pdf]]\n';
  const out = resolveAttachments(text);
  assert.match(out, /\[\[file:data\/a\/x\.pdf/);
  assert.match(out, /\[\[file:y\.pdf/);
});

test('equinox and solstice minutes agree with Emacs across 2000 to 2060 (0.1.238)', async () => {
  const { season } = await import('../core/solar.js');
  const utc = (y, w) => season(y, w).toISOString().slice(0, 16);
  // the UTC answers of the oracle, in New York's EST/EDT turned back to UTC
  assert.equal(utc(2037, 0), '2037-03-20T06:48');
  assert.equal(utc(2010, 1), '2010-06-21T11:28');
  assert.equal(utc(2021, 0), '2021-03-20T09:37');
});

test('a list of keywords for org-icalendar-include-todo needs quoted strings (0.1.238)', async () => {
  const { exportIcs } = await import('../core/export-ics.js');
  const text = '* TODO File\nDEADLINE: <2026-12-31 Thu>\n';
  assert.ok(exportIcs(text, { now: NOW, includeTodo: '\'("TODO")' }).includes('BEGIN:VTODO'));
  assert.ok(!exportIcs(text, { now: NOW, includeTodo: '\'(TODO)' }).includes('BEGIN:VTODO'));
});

test('iCalendar bodies follow the Emacs UTF-8 text: dashes, links inline, no footnotes, comments end paragraphs (0.1.239, 0.1.240)', async () => {
  const { exportIcs } = await import('../core/export-ics.js');
  const body = (t) => /DESCRIPTION:(.*)/.exec(exportIcs(`* Ev\n<2026-12-04 Fri 10:00>\n${t}\n`, { now: NOW, name: 'x', timezone: 'UTC' }).replace(/\r?\n /g, ''))?.[1];
  assert.match(body('A -- b --- c ... d'), /A \u2013 b \u2014 c \u2026 d/);
  assert.match(body('See [[https://x.org][site]].'), /\[site\] \(<https:\/\/x\.org>\)/);
  assert.match(body('Note[fn:1].\n\n[fn:1] Text.'), /Note\./);
  assert.match(body('# a comment\ntext'), /\\n\\ntext/);
  assert.match(body('Go [[*Ev][up]].'), /\[up\] \(See/);
  assert.match(exportIcs('* TODO W\nSCHEDULED: <2026-12-04 Fri +1w>\n', { now: NOW, name: 'x', includeTodo: true }), /RRULE:FREQ=WEEKLY/);
});
