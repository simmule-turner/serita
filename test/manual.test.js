import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { INFO_KEYS, check, createReader, parseManual, segments } from '../core/info.js';
import { buildManuals, render } from '../tools/build-manual.mjs';
import { MANUALS } from '../core/manuals.js';
import { PALETTE, KEY_ONLY, emacsName } from '../app/ui/palette.js';
import { TEXT_KEYS } from '../app/ui/keys.js';
import { AGENDA_ROWS } from '../core/agenda-rows.js';
import { EXPORT_ROWS } from '../core/export-rows.js';
import { EDIT_ROWS } from '../core/edit-rows.js';
import { loadInit } from '../core/init.js';

const built = buildManuals();
const keysManual = built.manuals.find((m) => m.file === 'keys');

test('manual: the build finds no problem and core/manuals.js is current', () => {
  assert.deepEqual(built.problems, []);
  assert.equal(fs.readFileSync(new URL('../core/manuals.js', import.meta.url), 'utf8'), render(built.manuals));
  assert.equal(MANUALS.length, 5);
});

test('manual: every command of the palette and every key is described', () => {
  const terms = new Set(built.manuals.flatMap((m) => m.index.filter((i) => i.kind === 'findex').map((i) => i.term)));
  for (const e of PALETTE) assert.ok(terms.has(e.name), `${e.name} has no entry`);
  for (const name of Object.values(KEY_ONLY)) assert.ok(terms.has(name), `${name} has no entry`);
  const keyTerms = new Set(keysManual.index.filter((i) => i.kind === 'kindex').map((i) => i.term));
  for (const [chord, command] of Object.entries(TEXT_KEYS)) { assert.ok(emacsName(command), `${chord} runs ${command}, which has no Emacs name`); assert.ok(keyTerms.has(chord), `${chord} is not in the key index`); }
  const reader = new Set(built.manuals.find((m) => m.file === 'info').index.filter((i) => i.kind === 'kindex').map((i) => i.term));
  for (const k of Object.keys(INFO_KEYS)) assert.ok(reader.has(k), `Info key ${k} is not described`);
});

test('manual: the key list has every chord with its command', () => {
  const list = keysManual.nodes.find((n) => n.name === 'Key list');
  const { rows, head } = list.blocks.find((b) => b.type === 'table');
  const text = rows.map((r) => r.map((c) => c.map((s) => s.text).join('')).join('|'));
  assert.equal(head, 1);
  assert.equal(rows.length - 1, Object.keys(TEXT_KEYS).length);
  assert.ok(text.includes('C-c C-t|org-todo'));
});

test('manual: tables, tables in a list item, and lines of Org in an example', () => {
  const n = parseManual('#+TITLE: T\n* A\n| <l> | |\n| Key | Does |\n|-----+------|\n| ~a~ | *b* [[x]] |\n\n1. fill in:\n   | F | T |\n\n#+begin_example\n,#+begin_src x\n,* h\n#+end_example\n', 'm').nodes[1];
  assert.deepEqual(n.blocks[0], { type: 'table', head: 1, rows: [[[{ t: 'text', text: 'Key' }], [{ t: 'text', text: 'Does' }]], [[{ t: 'code', text: 'a' }], [{ t: 'text', text: '*b* [[x]]' }]]] });
  assert.equal(n.blocks[1].items[0].segs[0].text, 'fill in:');
  assert.equal(n.blocks[1].items[0].blocks[0].type, 'table');
  assert.equal(n.blocks[2].text, '#+begin_src x\n* h');
});

test('manual: an entry of the variables manual has its default and place in Settings on lines of their own, and its init line as an example', () => {
  const n = MANUALS.find((m) => m.file === 'variables').nodes.find((x) => x.name === 'appt-message-warning-time');
  assert.deepEqual(n.blocks.map((b) => b.type), ['p', 'list', 'p', 'pre']);
  assert.deepEqual(n.blocks[1].items.map((i) => i.term[0].text), ['Default', 'Settings']);
  assert.equal(n.blocks[3].text, '(setq appt-message-warning-time 20)');
});

test('manual: a node has Next, Prev, Up and a menu', () => {
  const m = parseManual('#+TITLE: T\nintro\n* A\nfirst. second\n** A1\nx\n* B\ny\n', 'm');
  const node = (n) => m.nodes.find((x) => x.name === n);
  assert.deepEqual([node('A').prev, node('A').next, node('A').up], [null, 'B', 'Top']);
  assert.deepEqual([node('B').prev, node('B').next], ['A', null]);
  assert.deepEqual(node('Top').menu.map((x) => x.name), ['A', 'B']);
  assert.equal(node('Top').menu[0].desc, 'first');
  assert.deepEqual(node('A').menu.map((x) => x.name), ['A1']);
  assert.throws(() => parseManual('* A\n* A\n', 'm'), /two nodes/);
});

test('manual: links in code are text; links lead to nodes, commands, examples and pages', () => {
  const s = segments('see [[*Tables]] and ~[[file:a.png]]~ and [[help:org-cycle][cycle]], [[elisp:(org-agenda-list)]], [[file:examples/tables.org][tables]], [[https://orgmode.org][site]], [[info:keys#Key list]]');
  const links = s.filter((x) => x.t === 'link');
  assert.deepEqual(links.map((l) => l.to), [{ node: 'Tables' }, { help: 'org-cycle' }, { run: 'org-agenda-list' }, { open: 'tables' }, { url: 'https://orgmode.org' }, { file: 'keys', node: 'Key list' }]);
  assert.equal(s.find((x) => x.t === 'code').text, '[[file:a.png]]');
});

test('manual: the check reports a broken cross-reference, a bad command and a missing entry', () => {
  const m = parseManual('#+TITLE: T\n* A\n[[*Nowhere]] [[#zz]] [[help:nothing]] [[elisp:(bogus)]] [[info:other#Top]] [[mailto:x]]\n', 'm');
  const problems = check([m], { commands: ['org-todo'], needs: ['org-todo'] });
  assert.equal(problems.length, 7);
  assert.ok(problems.some((p) => /no node "Nowhere"/.test(p)) && problems.some((p) => /id "zz"/.test(p)) && problems.some((p) => /"bogus" is not a command/.test(p)) && problems.some((p) => /undocumented: org-todo/.test(p)));
});

test('manual: the reader moves like Info', () => {
  const r = createReader(MANUALS);
  assert.deepEqual(r.at, { file: 'serita', node: 'Top' });
  assert.ok(r.menu('files'));
  assert.equal(r.at.node, 'Files');
  assert.ok(r.next()); assert.equal(r.at.node, 'Views');
  assert.ok(r.prev()); assert.ok(r.up()); assert.equal(r.at.node, 'Top');
  assert.equal(r.prev(), false);
  assert.ok(r.goto('serita', 'Tables')); assert.ok(r.forward()); assert.equal(r.at.node, 'Table formulas');
  assert.ok(r.backward()); assert.equal(r.at.node, 'Tables');
  assert.ok(r.back()); assert.ok(r.forwardInHistory());
  assert.ok(r.top()); assert.equal(r.at.node, 'Top');
  assert.equal(r.goto('serita', 'No such node'), false);
});

test('manual: the index finds a command, a key and a concept; the comma goes on', () => {
  const r = createReader(MANUALS);
  assert.ok(r.lookup('org-table-align'));
  assert.deepEqual(r.at, { file: 'keys', node: 'Tables' });
  assert.ok(r.lookup('C-c C-t')); assert.equal(r.at.node, 'Dates, states and priorities');
  assert.ok(r.lookup('history')); assert.deepEqual(r.at, { file: 'info', node: 'History and bookmarks' });
  assert.equal(r.lookup('no such topic'), false);
  assert.ok(r.indexTerms().includes('Info-next'));
  assert.ok(r.follow({ help: 'org-cycle' }) && r.at.file === 'keys');
  assert.deepEqual(r.follow({ run: 'org-agenda-list' }), { run: 'org-agenda-list' });
});

test('manual: search uses Emacs regexps, wraps and ignores case without capitals', () => {
  const r = createReader(MANUALS);
  r.goto('keys', 'Top');
  const hit = r.search('vsum\\|sunrise');
  assert.ok(hit && r.at.file === 'keys');
  assert.ok(r.search('sunrise'));
  assert.equal(r.search('SUNRISE'), null); // a capital letter makes the search match case
  assert.equal(r.search('zzzqqqxxx'), null);
  assert.ok(r.matches('sunrise').length > 0);
  const all = r.searchAll('sunrise');
  assert.ok(all.length >= 1 && all.every((x) => x.count > 0) && all.some((x) => x.node === 'Agenda and calendar'));
});

test('manual: every Emacs setting has an entry that its Help button finds', () => {
  const src = fs.readFileSync(new URL('../app/main.js', import.meta.url), 'utf8');
  const obj = (name) => { const a = src.indexOf(`const ${name} = {`); let d = 0, i = src.indexOf('{', a); const s = i; for (; i < src.length; i++) { if (src[i] === '{') d++; else if (src[i] === '}' && --d === 0) break; } return new Function(`return (${src.slice(s, i + 1)})`)(); };
  const NAMES = obj('NAMES');
  const LOCK = obj('LOCK');
  const rows = [...src.matchAll(/^  \['([^']+)', '([^']+)', '([^']+)', \(\) =>/gm)].map((m) => ({ key: m[2], label: m[3] }));
  assert.ok(rows.length > 30, String(rows.length));
  const r = createReader(MANUALS);
  const miss = [];
  for (const row of rows) {
    const terms = [...(NAMES[row.key] ?? LOCK[row.key] ?? '').split(/\s+/).filter(Boolean), row.label];
    let hit = false;
    for (const t of terms) { if (r.lookup(t)) { hit = true; break; } r.goto('serita', 'Top', { record: false }); if (r.search(t.replace(/[\\.*+?[^$]/g, '\\$&'))) { hit = true; break; } }
    if (!hit) miss.push(`${row.label} (${row.key})`);
  }
  assert.deepEqual(miss, []);
});

test('manual: no text shows a stray ~ marker (code that Org would not mark stays as written)', () => {
  const stray = [];
  const walk = (o) => { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object' && o.type !== 'table') { /* a table shows what to type as it is written */ if (o.t === 'text' && /~/.test(o.text)) stray.push(o.text.slice(0, 60)); Object.values(o).forEach(walk); } };
  walk(MANUALS);
  assert.deepEqual(stray, []);
});

test('manual: every setting has an example, and each example is Lisp the init file takes', async () => {
  const text = fs.readFileSync(new URL('../manual/variables.org', import.meta.url), 'utf8');
  const entries = new Map(text.split(/^\*\* /m).slice(1).map((e) => [e.slice(0, e.indexOf('\n')), e]));
  for (const r of [...AGENDA_ROWS, ...EXPORT_ROWS, ...EDIT_ROWS]) assert.match(entries.get(r[2]) ?? '', /In the init file: ~\((?:setq|add-to-list)|~\(setq /, r[2]);
  for (const [name, entry] of entries) {
    for (const m of entry.matchAll(/In the init file: ~(\(setq .*\))~\./g)) {
      const got = await loadInit({ file: 'x.el', read: async () => m[1], trusted: async () => true });
      assert.deepEqual(got.report.filter((x) => x.kind !== 'untrusted'), [], `${name}: ${m[1]}`);
    }
  }
});
