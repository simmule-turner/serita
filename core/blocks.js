// Custom agenda commands (org-agenda-custom-commands): several agenda, TODO, tags and search blocks in one view.
// Written from the Org manual and results recorded from Emacs 30.1 (conformance 0.1.223, 435 probes); no Emacs or Org source was read.

import { readForms, isSym } from './lisp-read.js';
import { DEFAULT_RULES, RULES, readRule, weekStart } from './agenda-rules.js';
import { logSpec } from './agenda-log.js';
import { strategyOf } from './agenda-sort.js';
import { formatsOf, DEFAULT_FORMATS } from './prefix.js';
import { gridOf } from './timegrid.js';
import { agenda, todoList, tagsView, searchView, stuckView, entryText, skipFunction } from './agenda.js';

const TYPES = new Set(['agenda', 'alltodo', 'todo', 'tags', 'tags-todo', 'search', 'stuck']);
const isRule = (name) => Object.hasOwn(RULES, name) && !SETTINGS.has(name);
/** How the line of an entry looks and sorts: variable -> its value for the views. */
const LINE = {
  'org-agenda-prefix-format': (v) => formatsOf(v),
  'org-agenda-sorting-strategy': (v) => strategyOf(v),
  'org-agenda-tags-column': (v) => { if (!Number.isInteger(Number(v)) || v === null) throw new Error('Expected a column'); return Number(v); },
  'org-agenda-time-grid': (v) => gridOf(v),
  'org-agenda-current-time-string': (v) => { if (typeof v !== 'string') throw new Error('Expected a string'); return v; },
  'org-agenda-show-current-time-in-grid': (v) => v !== null,
};
const SETTINGS = new Set(['org-agenda-overriding-header', 'org-agenda-block-separator', 'org-agenda-compact-blocks', 'org-agenda-span', 'org-agenda-start-day', 'org-agenda-use-time-grid', 'org-agenda-skip-function']);
const DEFAULT_SEPARATOR = '='.repeat(79);

/** A value of a setting: nil, t, a number, a string, a character (written ?c) or a quoted symbol. */
function valueOf(x) {
  if (x === null || x === true || typeof x === 'number' || typeof x === 'string') return x;
  if (typeof x === 'bigint') return Number(x);
  if (x && typeof x === 'object' && 'quote' in x) return valueOf(x.quote);
  if (Array.isArray(x) && isSym(x[0], 'quote')) return valueOf(x[1]);
  if (isSym(x)) {
    const ch = /^\?(?:\\(.)|(.))$/.exec(x.sym);
    if (ch) return { ch: ({ s: ' ', n: '\n', t: '\t' })[ch[1]] ?? ch[1] ?? ch[2] };
    return { sym: x.sym };
  }
  return x;
}

/** The value of a setting written as text, such as ?= or "-----" or nil. */
export const readValue = (text) => valueOf(readForms(text)[0]);

const unquote = (x) => (x && typeof x === 'object' && 'quote' in x ? x.quote : Array.isArray(x) && isSym(x[0], 'quote') ? x[1] : x);
const SKIPS = { 'org-agenda-skip-entry-if': 'entry', 'org-agenda-skip-subtree-if': 'subtree' };
const CONDITIONS = new Set(['todo', 'nottodo', 'scheduled', 'notscheduled', 'deadline', 'notdeadline', 'timestamp', 'nottimestamp', 'regexp', 'notregexp']);

/** The skip function of a setting: '(org-agenda-skip-entry-if CONDITION...) or '(org-agenda-skip-subtree-if CONDITION...), as { which, conditions }. */
function skipOf(raw, where) {
  const f = unquote(raw);
  const name = Array.isArray(f) && isSym(f[0]) ? f[0].sym : null;
  if (!SKIPS[name]) throw new Error(`${where}: org-agenda-skip-function is supported as '(org-agenda-skip-entry-if ...) or '(org-agenda-skip-subtree-if ...)`);
  const items = f.slice(1).map(unquote);
  const conditions = [];
  for (let i = 0; i < items.length; i++) {
    const kind = isSym(items[i]) ? items[i].sym : null;
    if (!CONDITIONS.has(kind)) throw new Error(`${where}: ${kind ?? 'that'} is not a condition of ${name} this agenda has`);
    if (kind === 'regexp' || kind === 'notregexp') {
      if (typeof items[i + 1] !== 'string') throw new Error(`${where}: ${kind} takes a string`);
      conditions.push({ kind, arg: items[++i] });
    } else if (kind === 'todo' || kind === 'nottodo') {
      const next = items[i + 1];
      if (isSym(next) && ['todo', 'done', 'any'].includes(next.sym)) conditions.push({ kind, arg: items[++i].sym });
      else if (Array.isArray(next) && next.every((w) => typeof w === 'string')) conditions.push({ kind, arg: items[++i] });
      else conditions.push({ kind });
    } else conditions.push({ kind });
  }
  // as Emacs 30.1 reads them, the argument of todo or nottodo counts only when it is the last condition and the only todo or nottodo
  conditions.forEach((c, k) => { if ((c.kind === 'todo' || c.kind === 'nottodo') && (k < conditions.length - 1 || conditions.filter((x) => x.kind === 'todo' || x.kind === 'nottodo').length > 1)) delete c.arg; });
  return { which: SKIPS[name], conditions };
}

/** Emacs 30.1 takes these in the settings of one block and gives them no effect there; in the settings of the whole command they count (conformance round 246). */
const IGNORED = new Set(['org-agenda-start-with-log-mode', 'org-agenda-start-with-clockreport-mode', 'org-agenda-tags-column']);

/** org-agenda-files in a command: the names of the files, with (list "a" "b") read as well. */
function filesOf(v, where) {
  const list = Array.isArray(v) && isSym(v[0], 'list') ? v.slice(1) : v ?? [];
  if (!Array.isArray(list) || !list.every((x) => typeof x === 'string')) throw new Error(`${where}: org-agenda-files is a list of file names`);
  return list;
}

/** Every file that the blocks of a command name in org-agenda-files. */
export const filesNamed = (command) => [...new Set([command, ...command.blocks].flatMap((b) => b.settings.get('org-agenda-files') ?? []))];

function settingsOf(list, where, block = false) {
  const out = new Map();
  for (const item of list ?? []) {
    if (!Array.isArray(item) || !isSym(item[0])) throw new Error(`${where}: a setting is a list of a variable and a value`);
    const name = item[0].sym;
    if (block && IGNORED.has(name)) continue;
    if (name === 'org-agenda-files') { out.set(name, filesOf(unquote(item[1] ?? null), where)); continue; }
    const read = isRule(name) ? (v) => readRule(name, v) : LINE[name];
    if (!read && !SETTINGS.has(name)) throw new Error(`${where}: ${name} is not supported in a custom agenda command`);
    if (!read) { out.set(name, name === 'org-agenda-skip-function' ? skipOf(item[1], where) : valueOf(item[1])); continue; }
    try { out.set(name, read(unquote(item[1] ?? null))); } catch (e) { throw new Error(`${where}: ${name}: ${e.message}`); }
  }
  return out;
}

const blockOf = (form, where) => {
  if (!Array.isArray(form) || !isSym(form[0]) || !TYPES.has(form[0].sym)) throw new Error(`${where}: ${isSym(form?.[0]) ? form[0].sym : 'a block'} is not a block type this agenda has (agenda, alltodo, todo, tags, tags-todo, search, stuck)`);
  return { type: form[0].sym, arg: typeof form[1] === 'string' ? form[1] : '', settings: settingsOf(form[2], where, true) };
};

/**
 * The commands that the text sets `org-agenda-custom-commands` to: { key, description, blocks, settings }.
 * A command is (key description type match settings), one block, or (key description (block ...) settings), several.
 */
export function parseCommands(text) {
  let list = [];
  for (const form of readForms(text)) {
    if (!Array.isArray(form) || !isSym(form[0], 'setq')) continue;
    for (let i = 1; i < form.length; i += 2) {
      if (isSym(form[i], 'org-agenda-custom-commands')) {
        const v = form[i + 1];
        const l = v && typeof v === 'object' && 'quote' in v ? v.quote : Array.isArray(v) && isSym(v[0], 'quote') ? v[1] : v;
        list = Array.isArray(l) ? l : [];
      }
    }
  }
  return list.filter(Array.isArray).map((c) => {
    const [key, description] = c;
    if (typeof key !== 'string') throw new Error('A custom agenda command starts with its key, a string');
    const where = `Command ${key}`;
    if (Array.isArray(c[2]) && !isSym(c[2][0])) return { key, description: description || '', blocks: c[2].map((b) => blockOf(b, where)), settings: settingsOf(c[3], where) };
    if (isSym(c[2])) return { key, description: description || '', blocks: [blockOf([c[2], c[3], c[4]], where)], settings: new Map() };
    throw new Error(`${where}: the third element is a block type or a list of blocks`);
  });
}

const separatorLine = (v) => (v === null ? null : typeof v === 'string' ? v : v?.ch !== undefined ? v.ch.repeat(79) : DEFAULT_SEPARATOR);

/** The start of an agenda block from org-agenda-start-day: nil, "today", "+2d", "-1w" or a date. */
export function startOf(value, today) {
  if (value === null || value === undefined) return null;
  const rel = /^([+-]?\d+)([dwmy]?)$/.exec(value);
  if (/^today$/i.test(value)) return today;
  const unit = { '': 1, d: 1, w: 7 };
  if (rel && (rel[2] === '' || rel[2] === 'd' || rel[2] === 'w')) return new Date(today.getTime() + Number(rel[1]) * unit[rel[2]] * 86400000);
  const abs = /^(\d{4})-(\d\d)-(\d\d)$/.exec(value);
  if (abs) return new Date(Date.UTC(Number(abs[1]), Number(abs[2]) - 1, Number(abs[3])));
  throw new Error(`Cannot read the start day ${value}`);
}

/** The options of one block: those of the agenda, with the variables the command and the block set in place of the person's settings. */
function optionsFor(o, own, env) {
  const set = Object.keys(RULES).filter((n) => isRule(n) && own(n) !== undefined);
  const line = Object.fromEntries(Object.keys(LINE).map((n) => [n, own(n)]));
  if (!set.length && Object.values(line).every((v) => v === undefined)) return o;
  const rules = { ...(o.rules ?? DEFAULT_RULES), ...Object.fromEntries(set.map((n) => [n, own(n)])) };
  const out = { ...o, rules };
  if (set.includes('org-agenda-skip-archived-trees')) out.archived = !rules['org-agenda-skip-archived-trees'];
  if (set.some((n) => /-log-mode/.test(n))) out.log = logSpec(own('org-agenda-start-with-log-mode') === undefined ? env.log ?? null : rules['org-agenda-start-with-log-mode'], rules);
  out.prefix = { formats: DEFAULT_FORMATS, icons: [], ...o.prefix, rules };
  if (line['org-agenda-prefix-format'] !== undefined) out.prefix.formats = { ...out.prefix.formats, ...line['org-agenda-prefix-format'] };
  if (line['org-agenda-tags-column'] !== undefined) out.prefix.tagsColumn = line['org-agenda-tags-column'];
  if (line['org-agenda-sorting-strategy'] !== undefined) out.sorting = { ...o.sorting, ...line['org-agenda-sorting-strategy'] };
  if (line['org-agenda-time-grid'] !== undefined) out.grid = line['org-agenda-time-grid'];
  if (line['org-agenda-current-time-string'] !== undefined) out.nowText = line['org-agenda-current-time-string'];
  if (line['org-agenda-show-current-time-in-grid'] !== undefined) out.nowShown = line['org-agenda-show-current-time-in-grid'];
  return out;
}

/**
 * One command as text and as blocks. `env`: { files, today, now, agendaOpts (the options every view takes), compact, separator, header }.
 * `log` is the value log mode is on with. `extra` are the files only a block's org-agenda-files names; a view's entries count in files followed by extra.
 * `nameOf(name)` is the name a file of the list has in `files` and `extra`;
 * with `restricted` (the agenda is limited to one file) the lists of files do not count.
 * @returns {{ text: string, blocks: { header: string | null, kind: string, view: object, prefix: object, rules: object }[] }}
 */
export function runCommand(command, env) {
  const out = [];
  let text = '';
  const all = [...env.files, ...(env.extra ?? [])];
  command.blocks.forEach((b, i) => {
    const own = (name) => (b.settings.has(name) ? b.settings.get(name) : command.settings.get(name));
    const s = (name) => (b.settings.has(name) ? b.settings.get(name) : command.settings.has(name) ? command.settings.get(name) : env[{ 'org-agenda-block-separator': 'separator', 'org-agenda-compact-blocks': 'compact', 'org-agenda-overriding-header': 'header' }[name]]);
    const names = (env.restricted ? undefined : own('org-agenda-files'))?.map(env.nameOf ?? ((n) => n));
    const files = all.map((f, k) => ((names ? names.includes(f.name) : k < env.files.length) ? f : { ...f, text: '' }));
    const compact = s('org-agenda-compact-blocks') === true;
    const sk = b.settings.has('org-agenda-skip-function') ? b.settings.get('org-agenda-skip-function') : command.settings.get('org-agenda-skip-function');
    const skip = sk ? skipFunction(sk.which, sk.conditions, b.type === 'tags' || b.type === 'tags-todo') : null;
    const override = s('org-agenda-overriding-header');
    const o = optionsFor(env.agendaOpts ?? {}, own, env);
    let view;
    let head;
    let body;
    const prefix = o.prefix;
    if (b.type === 'agenda') {
      const sp = own('org-agenda-span');
      const span = sp === undefined ? (o.span ?? 'week') : typeof sp === 'number' ? sp : { day: 1, week: 'week', fortnight: 14, month: 'month', year: 'year' }[sp?.sym];
      if (span === undefined) throw new Error(`org-agenda-span ${JSON.stringify(sp)} is not a span`);
      const given = startOf(own('org-agenda-start-day'), env.today);
      const weekly = span === 'week' || span === 14;
      const start = given ?? (weekly ? weekStart(env.today, o.rules ?? DEFAULT_RULES) : env.today);
      const grid = own('org-agenda-use-time-grid') === undefined ? o.timeGrid : own('org-agenda-use-time-grid') !== null;
      view = agenda(files, { ...o, start, span, today: env.today, now: env.now, timeGrid: grid, skip });
      const lines = view.text.split('\n');
      head = lines[0];
      body = lines.slice(1).join('\n');
    } else {
      if (b.type === 'stuck') view = stuckView(files, { ...o, spec: env.stuck });
      else if (b.type === 'tags' || b.type === 'tags-todo') {
        if (b.arg === '') throw new Error('Invalid match tag');
        view = tagsView(files, { ...o, match: b.arg, todoOnly: b.type === 'tags-todo', skip });
      } else if (b.type === 'search') { if (b.arg === '') throw new Error('Search words are empty'); view = searchView(files, { ...o, words: b.arg, skip }); }
      else view = todoList(files, { ...o, keyword: b.type === 'alltodo' || b.arg === '' ? null : b.arg, skip });
      const kind = b.type === 'todo' || b.type === 'alltodo' ? 'todo' : b.type === 'search' ? 'search' : 'tags'; // a stuck block is listed as a tags block is
      head = view.title;
      body = view.entries.map((e) => `${entryText(e, kind, prefix)}\n`).join('');
    }
    // the header: an overriding one replaces it, an empty one leaves a blank line (but none in an agenda block), and compact blocks drop the agenda's
    let header = head;
    if (typeof override === 'string') header = override;
    if (b.type === 'agenda' && (compact || override === '')) header = null;
    const first = header === null ? '' : `${header}\n`;
    const sep = compact ? null : separatorLine(s('org-agenda-block-separator'));
    if (i > 0 && sep !== null) text += `\n${sep}\n`;
    const block = `${first}${body}`;
    text += block.endsWith('\n') || block === '' ? block : `${block}\n`;
    const report = b.type === 'agenda' && own('org-agenda-start-with-clockreport-mode') === true;
    out.push({ header, kind: b.type, view, prefix, report, rules: o.rules ?? DEFAULT_RULES });
  });
  return { text, blocks: out };
}
