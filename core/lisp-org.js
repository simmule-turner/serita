// The Org functions that Lisp can use on the buffer it runs in: moving between headings, asking about an entry, changing it, and org-map-entries.
// Written from the Org and Emacs manuals and from results recorded from Emacs 30.1 (conformance 0.1.248 and 0.1.250); no Emacs or Org source was read.

import { analyze } from './outline.js';
import { matcher } from './sparse.js';
import { tagsOf } from './inherit.js';
import { propertiesOf, setProperty, deleteProperty } from './properties.js';
import { fileCategory } from './setupfile.js';
import { changeTodoState } from './todo-state.js';
import { changeLevel, insertHeadingAfter, moveSubtree, setPriority, setTags, setTitle, DEFAULT_TAGS_COLUMN } from './outline-edit.js';
import { priorityRange, codeOf, cookieOf, inRange, stepCode } from './priority.js';
import { formatStamp, parseDate, removePlanning, setPlanning } from './timestamp.js';
import { cutSubtree } from './subtree.js';
import { toggleComment } from './headmotion.js';
import { toggleArchiveTag } from './refile.js';
import { sortEntries } from './sort-entries.js';
import { blockedBy } from './dependencies.js';

const PLANNING = /^[ \t]*(?:SCHEDULED|DEADLINE|CLOSED):/;
const DRAWER = /^[ \t]*:[-\w]+:[ \t]*$/;
const END = /^[ \t]*:END:[ \t]*$/i;
const esc = (s) => s.replace(/[.*+?^$[\]\\]/g, '\\$&'); // in an Emacs regexp
const stop = (message) => { const e = new Error(message); e.cond = 'error'; e.data = [message]; throw e; };

/** The timestamp of a planning keyword as it is written under the heading at `line`, or null. */
const planStamp = (text, line, keyword) => { const l = text.split('\n', line + 2)[line + 1] ?? ''; return PLANNING.test(l) ? new RegExp(`${keyword}:[ \\t]*([<[][^>\\]]*[>\\]])`).exec(l)?.[1] ?? null : null; };

/** The line each position of a text is on, and the position each line starts at (both 1-based positions); kept for the last text. */
let index = { text: null };
function linesOf(text) {
  if (index.text === text) return index;
  const lines = text.split('\n');
  const starts = [1];
  for (const l of lines) starts.push(starts[starts.length - 1] + l.length + 1);
  index = { text, lines, starts, last: text.length + 1 };
  return index;
}

/**
 * @param {object} h what the interpreter gives: text(), pt(), go(pt), replace(text), edit(from, to, text), call(fn, args), run(form), isFn(x), truthy, fail(cond, ...data), message(text), now(), narrowed(), name(), get(name), set(name, value)
 */
export function orgLib(h) {
  const { truthy, fail } = h;
  const sy = (sym) => ({ sym });
  const str = (x) => (typeof x === 'string' ? x : fail('wrong-type-argument', sy('stringp'), x));
  const all = () => analyze(h.text());
  const at = (line) => { const ix = linesOf(h.text()); return Math.min(ix.starts[line] ?? ix.last, ix.last); };
  const lineAt = (p) => { const { starts } = linesOf(h.text()); let a = 0; let b = starts.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (starts[m] <= p) a = m; else b = m - 1; } return Math.min(a, linesOf(h.text()).lines.length - 1); };
  const lineText = (line) => linesOf(h.text()).lines[line] ?? '';
  const [low, high] = [() => h.narrowed()?.[0] ?? 1, () => h.narrowed()?.[1] ?? h.text().length + 1];
  /** The headings between the ends of the part that shows. */
  const heads = () => (h.narrowed() ? all().heads.filter((x) => at(x.line) >= low() && at(x.line) < high()) : all().heads);
  /** The heading at or above point (or a position), or null. */
  const here = (p = h.pt()) => { const L = lineAt(p); let r = null; for (const x of all().heads) { if (x.line <= L) r = x; else break; } return r; };
  const onHead = (p = h.pt()) => { const x = here(p); return x !== null && x.line === lineAt(p); };
  const place = (pom) => (typeof pom === 'number' ? pom : pom === null || pom === undefined ? h.pt() : typeof pom === 'bigint' ? Number(pom) : fail('wrong-type-argument', sy('integer-or-marker-p'), pom));
  const lost = () => stop(`Before first headline at position ${h.pt()} in buffer ${h.name()}`);
  const need = () => here() ?? lost();
  const move = (p, value = null) => { h.go(Math.min(Math.max(p, low()), high())); return value; };
  const siblings = (x) => (x.parent ? x.parent.children : all().heads.filter((y) => !y.parent));
  const beside = (x, dir) => { const s = siblings(x); return s[s.indexOf(x) + dir] ?? null; };
  const column = () => DEFAULT_TAGS_COLUMN;
  /** Applies a change to the entry at point; point keeps its place in the text. */
  const change = (f) => { const x = need(); const r = f(h.text(), x.line, x); if (r) h.replace(r.text ?? r); return x; };

  const category = (x) => { for (let y = x; y; y = y.parent) { const p = propertiesOf(h.text(), y.line).find(([k]) => k.toUpperCase() === 'CATEGORY'); if (p) return p[1]; } return fileCategory(h.text()) ?? (h.name() ?? '').replace(/^.*\//, '').replace(/\.org$/, ''); };
  const scored = (p) => { const r = priorityRange(); return 1000 * (r.lowest - (p ? codeOf(p) : r.def)); };
  const planned = (keyword) => (pom = null) => { const x = here(place(pom)); return x ? planStamp(h.text(), x.line, keyword) ?? null : null; };
  const seconds = (stamp) => { const m = /(\d{4})-(\d\d)-(\d\d)(?:[^\d>\]]*(\d{1,2}):(\d\d))?/.exec(stamp ?? ''); return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0)) / 1000 : null; };
  const own = (x) => { const { lines } = linesOf(h.text()); return lines.slice(x.line + 1, x.bodyEnd); };
  const firstStamp = (x, re) => { for (const l of own(x)) { if (PLANNING.test(l)) continue; const m = re.exec(l); if (m) return m[0]; } return null; };
  const tagText = (list) => (list.length ? `:${list.join(':')}:` : null);

  /** The value of a property Org makes up itself, or undefined when the name is not one of them. */
  function special(x, name) {
    switch (name) {
      case 'TODO': return x.todo ?? null;
      case 'PRIORITY': return x.priority ?? cookieOf(priorityRange().def);
      case 'ITEM': return `${x.comment ? 'COMMENT ' : ''}${x.title}`;
      case 'TAGS': return tagText(x.tags);
      case 'ALLTAGS': return tagText(tagsOf(x));
      case 'CATEGORY': return category(x);
      case 'FILE': return h.get('buffer-file-name') ?? null;
      case 'BLOCKED': return blockedBy(h.text(), x.line, { todo: truthy(h.get('org-enforce-todo-dependencies') ?? null) }) === null ? '' : 't';
      case 'SCHEDULED': case 'DEADLINE': case 'CLOSED': return planStamp(h.text(), x.line, name) ?? null;
      case 'TIMESTAMP': return firstStamp(x, /<\d{4}-\d\d-\d\d[^>\n]*>(?:--<[^>\n]*>)?/);
      case 'TIMESTAMP_IA': return firstStamp(x, /\[\d{4}-\d\d-\d\d[^\]\n]*\](?:--\[[^\]\n]*\])?/);
      default: return undefined;
    }
  }

  const F = {
    // ---- where point is ----
    'org-at-heading-p': () => (onHead() ? true : null),
    'org-before-first-heading-p': () => (here() === null ? true : null),
    'org-outline-level': () => here()?.level ?? 0,
    'org-reduced-level': (n) => n,
    'org-get-heading': (noTags = null, noTodo = null, noPriority = null, noComment = null) => {
      const x = here();
      if (!x) return null;
      return [truthy(noTodo) ? null : x.todo, truthy(noPriority) || !x.priority ? null : `[#${x.priority}]`, truthy(noComment) || !x.comment ? null : 'COMMENT', x.title, truthy(noTags) ? null : tagText(x.tags)].filter((v) => v !== null && v !== undefined && v !== '').join(' ');
    },
    'org-heading-components': () => { const x = need(); return [x.level, x.level, x.todo ?? null, x.priority ? codeOf(x.priority) : null, special(x, 'ITEM'), tagText(x.tags)]; },
    'org-get-outline-path': (self = null) => { const x = here(); const out = []; for (let y = truthy(self) ? x : x?.parent; y; y = y.parent) out.unshift(y.title); return out.length ? out : null; },
    'org-get-category': (pos = null) => { const x = here(place(pos)); return x ? category(x) : fileCategory(h.text()) ?? category(null); },
    'org-get-scheduled-time': (pom) => seconds(planned('SCHEDULED')(pom)), 'org-get-deadline-time': (pom) => seconds(planned('DEADLINE')(pom)),
    'org-get-repeat': (stamp = null) => { const find = (t) => /[<[]\d{4}-\d\d-\d\d[^>\]\n]*?([.+]?\+\d+[hdwmy](?:\/\d+[hdwmy])?)/.exec(t ?? '')?.[1] ?? null; if (typeof stamp === 'string') return find(stamp); const x = here(); if (!x) return null; for (const l of own(x)) { const r = /^[ \t]*(?:CLOCK:|- )/.test(l) ? null : find(l); if (r) return r; } return null; },
    'org-in-commented-heading-p': (noInherit = null) => { for (let x = here(); x; x = truthy(noInherit) ? null : x.parent) if (x.comment) return true; return null; },
    'org-in-archived-heading-p': (noInherit = null) => { for (let x = here(); x; x = truthy(noInherit) ? null : x.parent) if (x.tags.includes('ARCHIVE')) return true; return null; },
    'org-entry-get-with-inheritance': (property, literalNil = null) => h.call(sy('org-entry-get'), [null, property, true, literalNil]),
    'org-time-stamp-format': (withTime = null, inactive = null) => { const f = `%Y-%m-%d %a${truthy(withTime) ? ' %H:%M' : ''}`; return truthy(inactive) ? `[${f}]` : `<${f}>`; },
    'org-entry-blocked-p': () => { const x = here(); return x && x.todo && !all().todo.done.includes(x.todo) && blockedBy(h.text(), x.line, { todo: truthy(h.get('org-enforce-todo-dependencies') ?? null) }) !== null ? true : null; },
    'org-is-habit-p': (pom = null) => { const x = here(place(pom)); return x && propertiesOf(h.text(), x.line).some(([k, v]) => k.toUpperCase() === 'STYLE' && v === 'habit') ? true : null; },
    'org-get-priority': (s) => { const m = /\[#([A-Z0-9]+)\]/.exec(str(s)); return scored(m && inRange(m[1]) ? m[1] : null); },
    'org-id-get': (pom = null) => { const x = here(place(pom)); return x ? propertiesOf(h.text(), x.line).find(([k]) => k.toUpperCase() === 'ID')?.[1] ?? null : null; },
    'outline-has-subheading-p': () => (need().children.length ? true : null),
    'org-element-at-point': () => { if (!onHead()) stop('org-element-at-point is only known at a heading'); const x = here(); return [sy('headline'), [':title', x.title, ':raw-value', x.title, ':level', x.level, ':todo-keyword', x.todo ?? null, ':todo-type', x.todo ? sy(all().todo.done.includes(x.todo) ? 'done' : 'todo') : null, ':priority', x.priority ? codeOf(x.priority) : null, ':tags', x.tags.length ? [...x.tags] : null, ':commentedp', x.comment ? true : null, ':archivedp', x.tags.includes('ARCHIVE') ? true : null, ':begin', at(x.line), ':end', at(x.end)].map((v, i) => (i % 2 ? v : sy(v)))]; },
    'org-element-property': (p, el) => { const l = Array.isArray(el) ? el[1] ?? [] : []; for (let i = 0; i < l.length; i += 2) if (l[i]?.sym === p?.sym) return l[i + 1]; return null; },
    'org-element-type': (el) => (Array.isArray(el) && el[0]?.sym ? el[0] : typeof el === 'string' ? sy('plain-text') : null),

    // ---- moving ----
    'org-back-to-heading': () => { const p = at(need().line); return move(p, p); },
    'outline-back-to-heading': () => { const x = here(); if (!x) stop('Before first heading'); const p = at(x.line); return onHead() ? move(p, true) : move(p, p); },
    'org-entry-end-position': () => { const x = here(); return x ? at(x.bodyEnd) : at(all().heads[0]?.line ?? Infinity); },
    'org-entry-beginning-position': () => at(need().line),
    'org-end-of-subtree': (invisible = null, toHeading = null) => {
      const x = here();
      let p = x ? at(x.end) : high();
      const t = h.text();
      if (!truthy(toHeading)) for (let i = 0; i < 2 && p > 1 && t[p - 2] === '\n'; i++) p--;
      return move(p, p);
    },
    'outline-end-of-subtree': () => { const x = here(); if (!x) stop('Before first heading'); const p = at(x.end); return move(p <= h.text().length ? p - 1 : p); },
    'org-end-of-meta-data': (full = null) => {
      const x = need();
      let l = x.line + 1;
      if (PLANNING.test(lineText(l)) && l < x.bodyEnd) l++;
      const drawer = () => { if (l >= x.bodyEnd || !DRAWER.test(lineText(l))) return false; let e = l + 1; while (e < x.bodyEnd && !END.test(lineText(e))) e++; if (e >= x.bodyEnd) return false; l = e + 1; return true; };
      if (/^[ \t]*:PROPERTIES:[ \t]*$/i.test(lineText(l))) drawer();
      if (!truthy(full)) return move(at(l));
      while (l < x.bodyEnd && (lineText(l).trim() === '' || /^[ \t]*CLOCK:/.test(lineText(l)) || drawer())) if (lineText(l).trim() === '' || /^[ \t]*CLOCK:/.test(lineText(l))) l++;
      return move(at(l), l < x.bodyEnd && at(l) <= h.text().length ? true : null);
    },
    'outline-next-heading': () => { const n = heads().find((x) => at(x.line) > h.pt()); return n ? move(at(n.line), at(n.line)) : move(high()); },
    'outline-previous-heading': () => { const n = heads().filter((x) => at(x.line) < h.pt()).pop(); return n ? move(at(n.line), at(n.line)) : move(low()); },
    'org-next-visible-heading': (n = 1) => { for (let i = 0; i < Math.abs(n); i++) if (F[n > 0 ? 'outline-next-heading' : 'outline-previous-heading']() === null) return h.pt(); return 0; },
    'org-forward-heading-same-level': (n = null) => sameLevel(n ?? 1), 'org-backward-heading-same-level': (n = null) => sameLevel(-(n ?? 1)),
    'org-get-next-sibling': () => { const x = here(); if (!x) return move(high()); const n = beside(x, 1); return n ? move(at(n.line), at(n.line)) : move(at(x.end)); },
    'org-get-previous-sibling': () => {
      const x = here();
      if (!x) return move(low());
      if (h.pt() > at(x.line)) return move(at(x.line), at(x.line)); // from the text of an entry the entry itself is the one before
      const n = beside(x, -1);
      return n ? move(at(n.line), at(n.line)) : move(x.parent ? at(x.parent.line) : low());
    },
    'org-goto-sibling': (previous = null) => { const x = here(); const n = x ? beside(x, truthy(previous) ? -1 : 1) : null; return n ? move(at(n.line), true) : null; },
    'org-goto-first-child': () => { const x = here(); const n = x ? x.children[0] : all().heads[0]; return n ? move(at(n.line), true) : null; },
    'org-up-heading-safe': () => { const x = here(); if (!x) return null; return x.parent ? move(at(x.parent.line), x.parent.level) : move(at(x.line)); },
    'org-up-heading-or-point-min': () => { const x = here(); if (!x) return null; return x.parent ? move(at(x.parent.line), x.parent.level) : move(low(), low()); },
    'outline-up-heading': (n = 1) => {
      let x = here();
      if (!x) stop('Before first heading');
      move(at(x.line));
      for (let i = 0; i < n; i++) { if (!x.parent) stop('Already at top level of the outline'); x = x.parent; move(at(x.line)); }
      return true;
    },
    'outline-end-of-heading': () => move(at(lineAt(h.pt()) + 1) - (lineAt(h.pt()) + 1 < linesOf(h.text()).lines.length ? 1 : 0)),
    'org-beginning-of-line': () => move(at(lineAt(h.pt())), true),

    // ---- changing the entry at point ----
    'org-todo': (arg = null) => {
      const x = need();
      const { todo } = all();
      const words = [...todo.open, ...todo.done];
      let target;
      if (arg === null) target = undefined;
      else if (arg?.sym === 'none' || arg === '') target = null;
      else if (arg?.sym === 'done') target = todo.done[0];
      else if (arg?.sym === 'nextset' || arg?.sym === 'previousset' || Array.isArray(arg)) return stop('org-todo takes a keyword, done, none or nothing here');
      else if (typeof arg === 'number') target = words[arg - 1] ?? null;
      else if (words.includes(arg)) target = arg;
      else return stop(`State ‘${typeof arg === 'string' ? arg : arg?.sym}’ not valid in this file`);
      const option = (name, dflt) => { const v = h.get(name); return v === undefined ? dflt : v === null ? 'off' : v?.sym === 'note' ? 'time' : 'time'; };
      const r = changeTodoState(h.text(), x.line, 1, { a: null, target, tagsColumn: column(), logDone: option('org-log-done', 'off'), logRepeat: option('org-log-repeat', 'time'), drawer: () => null, now: h.now(), headings: {}, lenient: true });
      h.replace(r.text);
      const now = all().heads.find((y) => y.line === x.line)?.todo ?? '';
      if (r.said?.length) for (const m of r.said) h.message(m);
      else h.message(target !== undefined && (x.todo ?? null) === target ? `TODO state was already ${now}` : `TODO state changed to ${now}`);
      return null;
    },
    'org-entry-put': (pom, property, value) => {
      const back = h.pt();
      const name = str(property).toUpperCase();
      const x = here(place(pom)) ?? lost();
      if (name === 'TODO') { if (typeof pom === 'number') h.go(pom); try { return F['org-todo'](value ?? sy('none')); } finally { if (typeof pom === 'number' && pom !== back) h.go(back); } }
      if (name === 'PRIORITY') { h.replace(setPriority(h.text(), x.line, value === null || value === '' ? null : str(value)).text); h.message(value ? `Priority of current item set to ${value}` : 'Priority removed'); return null; }
      if (name === 'SCHEDULED' || name === 'DEADLINE') return planning(name, value === null || value === '' ? [4] : null, value);
      h.replace(setProperty(h.text(), x.line, str(property), str(value)).text);
      return null;
    },
    'org-delete-property': (property) => { const x = need(); if (propertiesOf(h.text(), x.line).some(([k]) => k.toUpperCase() === str(property).toUpperCase())) h.replace(deleteProperty(h.text(), x.line, property).text); h.message(`Property "${property}" deleted`); return null; },
    'org-set-tags': (tags) => { const list = tags === null ? [] : typeof tags === 'string' ? tags.split(':').filter(Boolean) : Array.isArray(tags) ? tags.map(str) : fail('error', `Invalid tag specification: ${tags?.sym ?? tags}`); if (!onHead()) stop('org-set-tags has to be at a heading'); change((t, l) => setTags(t, l, list, column())); return null; },
    'org-toggle-tag': (tag, how = null) => {
      const x = need();
      const on = how?.sym === 'on' ? true : how?.sym === 'off' ? false : !x.tags.includes(str(tag));
      const list = on ? (x.tags.includes(tag) ? x.tags : [...x.tags, tag]) : x.tags.filter((t) => t !== tag);
      h.replace(setTags(h.text(), x.line, list, column()).text);
      return on ? true : null;
    },
    'org-priority': (arg = null) => {
      const x = need();
      let to;
      if (arg === null || arg?.sym === 'set') return stop('org-priority takes a priority, up, down or remove here');
      if (arg?.sym === 'up' || arg?.sym === 'down') to = stepCode(x.priority, arg.sym === 'up' ? -1 : 1);
      else if (arg?.sym === 'remove' || arg === 32) { if (!x.priority) stop('No priority cookie found in line'); to = null; } else {
        to = cookieOf(Number(arg)).toUpperCase();
        const r = priorityRange();
        if (!inRange(to)) stop(`Priority must be between ‘${cookieOf(r.highest)}’ and ‘${cookieOf(r.lowest)}’`);
      }
      h.replace(setPriority(h.text(), x.line, to, column()).text);
      h.message(to === null ? 'Priority removed' : `Priority of current item set to ${to}`);
      return null;
    },
    'org-schedule': (arg = null, time = null) => planning('SCHEDULED', arg, time), 'org-deadline': (arg = null, time = null) => planning('DEADLINE', arg, time),
    'org-add-planning-info': (what, time = null, ...remove) => {
      const x = need();
      for (const k of remove) { const word = k?.sym?.toUpperCase(); if (word && planStamp(h.text(), x.line, word)) h.replace(removePlanning(h.text(), x.line, word).text); }
      const word = what?.sym;
      if (word === 'closed') h.replace(setPlanning(h.text(), x.line, 'CLOSED', formatStamp(h.now(), { time: true, active: false })).text);
      else if (word === 'scheduled' || word === 'deadline') planning(word.toUpperCase(), null, time);
      return null;
    },
    'org-remove-timestamp-with-keyword': (keyword) => { const k = str(keyword).replace(/:$/, ''); change((t, l) => (planStamp(t, l, k) ? removePlanning(t, l, k) : null)); return null; },
    'org-promote': () => level(-1, false), 'org-demote': () => level(1, false), 'org-promote-subtree': () => level(-1, true), 'org-demote-subtree': () => level(1, true),
    'org-toggle-comment': () => { change((t, l, x) => toggleComment(t, l, x.todo)); return null; },
    'org-toggle-archive-tag': () => { let m; change((t, l) => { const r = toggleArchiveTag(t, l, column()); m = r.message; return r; }); h.message(m); return null; },
    'org-edit-headline': (title = '') => { change((t, l) => setTitle(t, l, str(title), column())); return null; },
    'org-cut-subtree': () => { const x = need(); const p = at(x.line); const r = cutSubtree(h.text(), x.line); h.edit(p, p + r.killed.length, ''); h.go(Math.min(p, h.text().length + 1)); h.message(`Cut: Subtree(s) with ${r.killed.length} characters`); return null; },
    'org-insert-heading-after-current': () => { const x = need(); const r = insertHeadingAfter(h.text(), x.line, ''); h.replace(r.text); const e = at(r.line) + lineText(r.line).length; return move(e); },
    'org-move-subtree-down': (n = 1) => shift(1, n), 'org-move-subtree-up': (n = 1) => shift(-1, n),
    'org-sort-entries': (withCase = null, type = null) => {
      if (type === null) return stop('org-sort-entries needs the way to sort, such as ?a');
      const x = need();
      if (!x.children.length) { move(at(x.line)); return stop('Nothing to sort'); }
      const r = sortEntries(h.text(), x.line, String.fromCodePoint(Number(type)), { withCase: truthy(withCase), now: h.now() });
      if (r.error) return stop(r.error);
      h.replace(r.text);
      h.message('Sorting entries...'); h.message('Sorting entries...done');
      return null;
    },
    'org-map-tree': (fn) => { const x = need(); const p = at(x.line); h.go(p); overHeads(x.level, fn); h.go(p); return null; },
    'org-map-region': (fn, from, to) => { keep(() => { let end = place(to); let p = place(from); for (;;) { const n = all().heads.find((x) => at(x.line) >= p); if (!n || at(n.line) >= end) return; const len = h.text().length; h.go(at(n.line)); const q = h.pt(); h.call(fn, []); end += h.text().length - len; p = Math.max(q, at(lineAt(q) + 1)); } }); return null; },

    // ---- every entry ----
    'org-agenda-files': () => agendaNames(),
    'org-map-entries': (fn, match = null, scope = null, ...skip) => mapEntries(fn, match, scope, skip),
  };
  Object.assign(F, { 'org-on-heading-p': F['org-at-heading-p'], 'outline-on-heading-p': F['org-at-heading-p'], 'org-get-last-sibling': F['org-get-previous-sibling'], 'outline-get-last-sibling': F['org-get-previous-sibling'], 'outline-get-next-sibling': F['org-get-next-sibling'], 'org-set-property': (p, v) => F['org-entry-put'](null, p, v), 'org-cut-special': F['org-cut-subtree'] });

  /** Runs `f` and puts point back, moved with the text. */
  function keep(f) { return h.keep(f); }
  function sameLevel(n) {
    const x = here();
    if (!x) { const f = n > 0 ? heads()[0] : null; const p = f ? at(f.line) : n > 0 ? high() : low(); return move(p, p); }
    let y = x;
    for (let i = 0; i < Math.abs(n); i++) y = beside(y, Math.sign(n)) ?? y;
    return move(at(y.line), 0);
  }
  function level(delta, subtree) {
    try { change((t, l) => changeLevel(t, l, delta, subtree)); } catch (e) { if (/^Cannot promote to level 0/.test(e.message)) stop('Cannot promote to level 0.  UNDO to recover if necessary'); throw e; }
    return null;
  }
  function shift(dir, n) {
    const x = need();
    move(at(x.line));
    for (let i = 0; i < Math.abs(n ?? 1); i++) {
      if (!beside(here(), Math.sign(n ?? 1) * dir)) stop('Cannot move past superior level or buffer limit');
      const r = moveSubtree(h.text(), here().line, Math.sign(n ?? 1) * dir);
      h.replace(r.text); move(at(r.line));
    }
    return 0;
  }
  function planning(keyword, arg, time) {
    const x = need();
    const old = planStamp(h.text(), x.line, keyword);
    const scheduled = keyword === 'SCHEDULED';
    if (Array.isArray(arg)) {
      if (!old) { h.message(scheduled ? 'Entry was not scheduled' : 'Entry had no deadline to remove'); return null; }
      h.replace(removePlanning(h.text(), x.line, keyword).text);
      h.message(scheduled ? 'Entry is no longer scheduled.' : 'Entry no longer has a deadline.');
      return null;
    }
    if (time === null) return stop(`org-${scheduled ? 'schedule' : 'deadline'} needs the date here`);
    const today = h.now();
    const d = typeof time === 'string' ? parseDate(time.replace(/^[<[]|[>\]]$/g, '').replace(/^(\d{4}-\d\d-\d\d) [^-+\s\d]+/, '$1').replace(/ [.+]?\+\d+[hdwmy](?:\/\d+[hdwmy])?| -\d+[hdwmy]/g, ''), today, today) : { date: new Date(Number(time) * 1000), time: true };
    const date = d.date ?? d;
    const own = typeof time === 'string' ? /[.+]?\+\d+[hdwmy](?:\/\d+[hdwmy])?/.exec(time)?.[0] : null;
    const repeat = own ?? F['org-get-repeat'](old ?? '');
    const stamp = formatStamp(date, { time: Boolean(d.time ?? d.hasTime), until: d.until ?? null, repeater: repeat ? ` ${repeat}` : '' });
    let t = h.text();
    if (planStamp(t, x.line, 'CLOSED')) t = removePlanning(t, x.line, 'CLOSED').text;
    h.replace(first(setPlanning(t, x.line, keyword, stamp).text, x.line, keyword));
    h.message(`${scheduled ? 'Scheduled to' : 'Deadline on'} ${stamp}`);
    return null;
  }
  /** Emacs writes the keyword it sets first on the planning line. */
  function first(text, line, keyword) {
    const lines = text.split('\n');
    const parts = [...lines[line + 1].matchAll(/(SCHEDULED|DEADLINE|CLOSED):[ \t]*[<[][^>\]]*[>\]](?:--[<[][^>\]]*[>\]])?/g)].map((m) => m[0]);
    lines[line + 1] = `${/^[ \t]*/.exec(lines[line + 1])[0]}${[...parts.filter((p) => p.startsWith(keyword)), ...parts.filter((p) => !p.startsWith(keyword))].join(' ')}`;
    return lines.join('\n');
  }
  function overHeads(top, fn) {
    let p = h.pt();
    for (let k = 0; ; k++) {
      h.go(p); h.call(fn, []);
      const from = at(lineAt(p) + 1);
      const n = all().heads.find((x) => at(x.line) >= from);
      if (!n || n.level <= top) return;
      p = at(n.line);
    }
  }

  /** The agenda files: what Lisp set org-agenda-files to, or the list of the settings. */
  const agendaNames = () => (h.get('org-agenda-files') ?? []).map((n) => h.fileNamed(n));

  function mapEntries(fn, match, scope, skip) {
    if (match !== null && match !== true && typeof match !== 'string') return stop(`Invalid match tag: ${h.show(match)}`);
    if (match === '') return stop('Invalid match tag: ""');
    const named = scope?.sym ?? null;
    const whole = named === 'file';
    if (named === 'tree') { if (!here()) lost(); } else if (['region', 'region-start-level'].includes(named)) return null; // no region is active here
    else if (named && !['file', 'agenda', 'agenda-with-archives', 'file-with-archives'].includes(named)) return fail('wrong-type-argument', sy('listp'), scope);
    else if (scope !== null && !whole) {
      const files = h.files();
      if (!files) return stop(`org-map-entries: the scope ${h.show(scope)} opens other files, which only source blocks, exports, hooks and skip functions can do`);
      const own = [h.ownFile()]; // null is a buffer without a file
      let names = named === 'file-with-archives' ? (own[0] === null ? own : files.withArchives(own)) : Array.isArray(scope) ? scope.map((n) => h.fileNamed(n)) : agendaNames();
      if (named === 'agenda-with-archives') names = files.withArchives(names);
      if (files && names !== own) files.need(names.filter((n) => n !== own[0])); // all that are missing, in one go
      return names.flatMap((n) => h.visit(n, () => mapEntries(fn, match, null, skip)) ?? []).reduce((l, x) => [...(l ?? []), x], null);
    }
    if (whole) return h.visit(h.ownFile(), () => mapEntries(fn, match, null, skip));
    const archived = skip.some((s) => s?.sym === 'archive'); const commented = skip.some((s) => s?.sym === 'comment');
    const others = skip.filter((s) => s?.sym !== 'archive' && s?.sym !== 'comment').map((s) => (h.isFn(s) ? () => h.call(s, []) : Array.isArray(s) ? () => h.run(s) : null)).filter(Boolean);
    const callable = h.isFn(fn);
    const out = [];
    const fits = match === null || match === true ? () => true : (x) => matcher(match, all())(x, h.text(), category(x));
    const [oldTags, oldFrom] = [h.get('org-scanner-tags') ?? null, h.get('org-map-continue-from') ?? null];
    keep(() => {
      let end = named === 'tree' ? h.mark(at(here().end)) : null;
      let p = named === 'tree' ? at(here().line) : low();
      try {
        for (;;) {
          h.tick();
          const x = heads().find((y) => at(y.line) >= p);
          if (!x || (end && at(x.line) >= end.p)) return;
          const from = at(x.line);
          const next = () => { h.go(Math.min(from, h.text().length + 1)); return at(lineAt(from) + 1); };
          h.go(from);
          const over = (archived && F['org-in-archived-heading-p']()) || (commented && F['org-in-commented-heading-p']()) ? at(x.end) : others.reduce((r, f) => { if (r !== null) return r; h.go(from); const v = f(); h.go(from); return v === null || v === undefined || v === false ? null : v; }, null);
          if (over !== null) { if (typeof over !== 'number') fail('wrong-type-argument', sy('integer-or-marker-p'), over); p = Math.max(over, next()); if (over < from) return; continue; }
          if (fits(x)) {
            h.set('org-scanner-tags', tagsOf(x)); h.set('org-map-continue-from', null);
            out.push(callable ? h.call(fn, []) : h.run(fn));
            const go = h.get('org-map-continue-from') ?? null;
            p = go === null ? next() : place(go);
          } else p = next();
        }
      } finally { h.set('org-scanner-tags', oldTags); h.set('org-map-continue-from', oldFrom); if (end) h.unmark(end); }
    });
    return out.length ? out : null;
  }

  /** The variables Org sets for a buffer: patterns for headings and the buffer's keywords. */
  const vars = () => {
    const { todo } = all();
    const words = [...todo.open, ...todo.done];
    const r = priorityRange();
    return {
      'org-outline-regexp': '\\*+ ', 'org-outline-regexp-bol': '^\\*+ ', 'outline-regexp': '\\*+ ', 'org-heading-regexp': '^\\(\\*+\\)\\(?: +\\(.*?\\)\\)?[ \t]*$',
      'org-todo-keywords-1': words, 'org-done-keywords': todo.done, 'org-not-done-keywords': todo.open, 'org-todo-regexp': `\\(${words.map(esc).join('\\|')}\\)`,
      'org-complex-heading-regexp': `^\\(\\*+\\)\\(?: +\\(${words.map(esc).join('\\|')}\\)\\)?\\(?: +\\(\\[#.\\]\\)\\)?\\(?: +\\(.*?\\)\\)??\\(?:[ \t]+\\(:[[:alnum:]_@#%:]+:\\)\\)?[ \t]*$`,
      'org-priority-highest': r.highest, 'org-priority-lowest': r.lowest, 'org-priority-default': r.def, 'org-scanner-tags': null, 'org-map-continue-from': null, 'org-trust-scanner-tags': null,
    };
  };
  return { functions: F, vars, special };
}
