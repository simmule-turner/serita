// Custom agenda commands (org-agenda-custom-commands): several agenda, TODO, tags and search blocks in one view.
// Written from the Org manual and results recorded from Emacs 30.1 (conformance 0.1.223, 435 probes); no Emacs or Org source was read.

import { readForms, isSym } from './lisp-read.js';
import { agenda, todoList, tagsView, searchView, entryText } from './agenda.js';

const TYPES = new Set(['agenda', 'alltodo', 'todo', 'tags', 'tags-todo', 'search']);
/** Settings a block may carry; any other would be dropped without a word, so it is an error. */
const SETTINGS = new Set(['org-agenda-overriding-header', 'org-agenda-block-separator', 'org-agenda-compact-blocks', 'org-agenda-span', 'org-agenda-start-day', 'org-agenda-use-time-grid']);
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

function settingsOf(list, where) {
  const out = new Map();
  for (const item of list ?? []) {
    if (!Array.isArray(item) || !isSym(item[0])) throw new Error(`${where}: a setting is a list of a variable and a value`);
    if (!SETTINGS.has(item[0].sym)) throw new Error(`${where}: ${item[0].sym} is not supported in a custom agenda command`);
    out.set(item[0].sym, valueOf(item[1]));
  }
  return out;
}

const blockOf = (form, where) => {
  if (!Array.isArray(form) || !isSym(form[0]) || !TYPES.has(form[0].sym)) throw new Error(`${where}: ${isSym(form?.[0]) ? form[0].sym : 'a block'} is not a block type this agenda has (agenda, alltodo, todo, tags, tags-todo, search)`);
  return { type: form[0].sym, arg: typeof form[1] === 'string' ? form[1] : '', settings: settingsOf(form[2], where) };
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
function startOf(value, today) {
  if (value === null || value === undefined) return null;
  const rel = /^([+-]?\d+)([dwmy]?)$/.exec(value);
  if (/^today$/i.test(value)) return today;
  const unit = { '': 1, d: 1, w: 7 };
  if (rel && (rel[2] === '' || rel[2] === 'd' || rel[2] === 'w')) return new Date(today.getTime() + Number(rel[1]) * unit[rel[2]] * 86400000);
  const abs = /^(\d{4})-(\d\d)-(\d\d)$/.exec(value);
  if (abs) return new Date(Date.UTC(Number(abs[1]), Number(abs[2]) - 1, Number(abs[3])));
  throw new Error(`Cannot read the start day ${value}`);
}

const mondayOf = (d) => new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86400000);

/**
 * One command as text and as blocks. `env`: { files, today, now, agendaOpts (the options every view takes), compact, separator, header }.
 * @returns {{ text: string, blocks: { header: string | null, kind: string, view: object }[] }}
 */
export function runCommand(command, env) {
  const out = [];
  let text = '';
  command.blocks.forEach((b, i) => {
    const own = (name) => (b.settings.has(name) ? b.settings.get(name) : command.settings.get(name));
    const s = (name) => (b.settings.has(name) ? b.settings.get(name) : command.settings.has(name) ? command.settings.get(name) : env[{ 'org-agenda-block-separator': 'separator', 'org-agenda-compact-blocks': 'compact', 'org-agenda-overriding-header': 'header' }[name]]);
    const compact = s('org-agenda-compact-blocks') === true;
    const override = s('org-agenda-overriding-header');
    const o = env.agendaOpts ?? {};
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
      const start = given ?? (weekly ? mondayOf(env.today) : env.today);
      const grid = own('org-agenda-use-time-grid') === undefined ? o.timeGrid : own('org-agenda-use-time-grid') !== null;
      view = agenda(env.files, { ...o, start, span, today: env.today, now: env.now, timeGrid: grid });
      const lines = view.text.split('\n');
      head = lines[0];
      body = lines.slice(1).join('\n');
    } else {
      if (b.type === 'tags' || b.type === 'tags-todo') {
        if (b.arg === '') throw new Error('Invalid match tag');
        view = tagsView(env.files, { ...o, match: b.arg, todoOnly: b.type === 'tags-todo' });
      } else if (b.type === 'search') { if (b.arg === '') throw new Error('Search words are empty'); view = searchView(env.files, { ...o, words: b.arg }); }
      else view = todoList(env.files, { ...o, keyword: b.type === 'alltodo' || b.arg === '' ? null : b.arg });
      const kind = b.type === 'todo' || b.type === 'alltodo' ? 'todo' : b.type === 'search' ? 'search' : 'tags';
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
    out.push({ header, kind: b.type, view });
  });
  return { text, blocks: out };
}
