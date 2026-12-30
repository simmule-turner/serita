// Builds core/manuals.js from manual/*.org: each manual becomes nodes, a menu per node, cross-references and an index. The build fails on a broken
// cross-reference and on a key or command no manual describes. Run `node tools/build-manual.mjs`; `--check` only compares with the file.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { INFO_KEYS, check, parseManual } from '../core/info.js';
import { KEY_ONLY, PALETTE, emacsName } from '../app/ui/palette.js';
import { TEXT_KEYS } from '../app/ui/keys.js';
import { SETTING_KEYS } from '../app/ui/config.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const MANUALS = [['serita', null], ['keys', 'keys.org'], ['variables', 'variables.org'], ['babel', 'babel.org'], ['info', 'info.org']];

/** The guide is the Use section of README.org: its sections become the nodes, so the manual and the README never say two things. */
function guideText() {
  const lines = fs.readFileSync(path.join(root, 'README.org'), 'utf8').split('\n');
  const use = lines.findIndex((l) => /^\* Use\s*$/.test(l));
  const end = lines.findIndex((l, i) => i > use && /^\* /.test(l));
  const head = lines.slice(0, use).filter((l) => !/^#\+SUBTITLE:/.test(l));
  head[0] = '#+TITLE: Serita Guide';
  return [...head, ...lines.slice(use + 1, end).map((l) => (/^\*\* /.test(l) ? l.slice(1) : l))].join('\n');
}

/** The chords of each documented command name. */
function chordsByName() {
  const by = new Map();
  for (const [chord, command] of Object.entries(TEXT_KEYS)) {
    const name = emacsName(command);
    if (name) by.set(name, [...(by.get(name) ?? []), chord]);
  }
  return by;
}

/** The variables manual: each variable has a node of its own, and its name goes in the index. */
function variableIndex(text) {
  return text.split('\n').flatMap((l) => { const m = /^\*\* ([a-z0-9-]+)\s*$/.exec(l); return m ? [{ kind: 'vindex', term: m[1], node: m[1] }] : []; });
}

const FACT = /(?:^| )(Values|Default|Settings|In the init file): ((?:~[^~]*~|[^.~])*)\.(?= |$)/g;
/** The variables manual on a small screen: what a variable does is a paragraph, its values, default and place in Settings are lines of their own, and the init file's line is an example. */
function variableFacts(text) {
  return text.split('\n').flatMap((l) => {
    if (/^(?:[*#|]|\s*[-+] )/.test(l)) return [l];
    const facts = [...l.matchAll(FACT)];
    if (!facts.length) return [l];
    const code = (f) => f[1] === 'In the init file' && /^~[^~]*~$/.test(f[2]);
    const listed = facts.filter((f) => !code(f));
    return [l.replace(FACT, '').trim(), ...(listed.length ? ['', ...listed.map((f) => `- ${f[1]} :: ${f[2]}`)] : []),
      ...facts.filter(code).flatMap((f) => ['', 'In the init file:', '#+begin_example', f[2].slice(1, -1), '#+end_example'])];
  }).join('\n');
}

/** The keys manual: each `- name :: text` item of a command gets its keys, and the keys and names go in the index; the key list is appended as a node. */
function expandKeys(text) {
  const by = chordsByName();
  const known = new Set([...PALETTE.map((e) => e.name), ...Object.values(KEY_ONLY)]);
  const extra = [];
  let node = 'Top';
  const lines = text.split('\n').map((line) => {
    const h = /^\*+\s+(.*?)\s*$/.exec(line);
    if (h) { node = h[1]; return line; }
    const m = /^- ([\w/+-]+) :: (.*)$/.exec(line);
    if (!m || !known.has(m[1])) return line;
    const keys = by.get(m[1]) ?? [];
    extra.push({ kind: 'findex', term: m[1], node }, ...keys.map((k) => ({ kind: 'kindex', term: k, node })));
    return `- ${m[1]}${keys.length ? ` (${keys.join(', ')})` : ''} :: ${m[2]}`;
  });
  const rows = [...by].flatMap(([name, chords]) => chords.map((c) => [c, name])).sort((a, b) => a[0].localeCompare(b[0]));
  const table = ['| Key | Command |', '|-+-|', ...rows.map(([c, n]) => `| ${c} | ${n} |`)];
  const keyNode = ['* Key list', ':PROPERTIES:', ':DESCRIPTION: Every key of the Emacs view and the command it runs', ':END:', 'The keys, in order, with the command each one runs.', '', ...table, ''];
  return { text: `${lines.join('\n').replace(/\n*$/, '\n')}\n${keyNode.join('\n')}`, extra, rows };
}

/** The Emacs variables the app keeps: the setting keys that are Emacs names, and the variables of each Settings row. The two keys that hold whole init-file texts are the app's own. */
const OWN_KEYS = new Set(['org-agenda-prefix-settings', 'org-refile-settings']);
export function appVariables() {
  const src = fs.readFileSync(path.join(root, 'app/main.js'), 'utf8');
  const obj = (name) => { const a = src.indexOf(`const ${name} = {`); let d = 0, i = src.indexOf('{', a); const s = i; for (; i < src.length; i++) { if (src[i] === '{') d++; else if (src[i] === '}' && --d === 0) break; } return Function(`return (${src.slice(s, i + 1)})`)(); };
  const names = new Set(SETTING_KEYS);
  for (const v of [...Object.values(obj('LOCK')), ...Object.values(obj('NAMES')).flatMap((x) => x.split(/\s+/))]) names.add(v);
  return [...names].filter((v) => /^[a-z0-9]+(-[a-z0-9]+)+$/.test(v) && !OWN_KEYS.has(v)).sort();
}

export function buildManuals() {
  const problems = [];
  const manuals = [];
  for (const [file, src] of MANUALS) {
    let text = src ? fs.readFileSync(path.join(root, 'manual', src), 'utf8') : guideText();
    let extra = [];
    if (file === 'keys') ({ text, extra } = expandKeys(text));
    if (file === 'variables') { extra = variableIndex(text); text = variableFacts(text); }
    const m = parseManual(text, file);
    m.index.push(...extra);
    manuals.push(m);
  }
  const needs = [...new Set([...PALETTE.map((e) => e.name), ...Object.values(KEY_ONLY), ...appVariables()])];
  problems.push(...check(manuals, { commands: PALETTE.map((e) => e.name), needs }));
  // every key of the Emacs view runs a command a manual describes, and every key of the reader is described by the reader's manual
  for (const [chord, command] of Object.entries(TEXT_KEYS)) if (!emacsName(command)) problems.push(`undocumented key: ${chord} (${command})`);
  const infoTerms = new Set(manuals.find((m) => m.file === 'info').index.filter((i) => i.kind === 'kindex').map((i) => i.term));
  for (const key of Object.keys(INFO_KEYS)) if (!infoTerms.has(key)) problems.push(`undocumented key of the reader: ${key}`);
  return { manuals, problems };
}

export const render = (manuals) => `// Generated by tools/build-manual.mjs from manual/*.org; do not edit.\nexport const MANUALS = ${JSON.stringify(manuals)};\n`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { manuals, problems } = buildManuals();
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  const out = path.join(root, 'core', 'manuals.js');
  const text = render(manuals);
  if (process.argv.includes('--check')) { if (!fs.existsSync(out) || fs.readFileSync(out, 'utf8') !== text) { console.error('core/manuals.js is out of date; run node tools/build-manual.mjs'); process.exit(1); } }
  else { fs.writeFileSync(out, text); console.log(`${manuals.length} manuals, ${manuals.reduce((n, m) => n + m.nodes.length, 0)} nodes`); }
}
