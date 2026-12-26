// org-sort-entries: sorts the entries below the heading at the cursor (or the entries of a region) by title, number, time, priority, TODO state and so on
// (checked against Emacs 30.1 results in conformance round 0.1.215). Written from the Org manual and those results; no Emacs or Org source was read.

import { splitLines } from './parse.js';
import { analyze } from './outline.js';
import { propertiesOf } from './properties.js';
import { codeOf, priorityRange } from './priority.js';

const STAMP = /([<[])(\d{4})-(\d\d)-(\d\d)(?:\s+[^\s\d>\]-][^\s>\]]*)?(?:\s+(\d\d?):(\d\d))?[^>\]]*[>\]]/g;
const secs = (m) => Date.UTC(+m[2], +m[3] - 1, +m[4], +(m[5] ?? 0), +(m[6] ?? 0)) / 1000;
const nowSecs = (now) => Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes()) / 1000;
const stamps = (text) => [...text.matchAll(STAMP)];
const join = (lines) => lines.map((l) => l.text + l.eol).join('');
const KINDS = 'anotcpsdkr';

/**
 * Sorts entries. `type` is a letter: a alphabetical, n numeric (the number the title starts with), t time (the first active time stamp, else the first inactive one),
 * c creation (the first inactive time stamp), s SCHEDULED, d DEADLINE, p priority, o TODO order, k clocking time, r the value of `property`; a capital letter reverses. Entries that have no time count as `now`;
 * equal entries keep their order. `withCase` makes alphabetical sorting case-sensitive. With `range` ({ from, to } lines) the entries of that region at the level of its first heading
 * are sorted, otherwise the children of the heading the cursor is in.
 * @returns {{ text: string, line: number, messages: string[] }|{ error: string }}
 */
export function sortEntries(text, line, type, { property = null, withCase = false, now = new Date(), range = null } = {}) {
  const kind = type.toLowerCase();
  if (type.length !== 1 || !KINDS.includes(kind)) return { error: `Invalid sorting type: ${type}` };
  const a = analyze(text);
  const lines = splitLines(text);
  let entries; let head = null;
  if (range) {
    const first = a.heads.find((x) => x.line >= range.from && x.line < range.to);
    if (!first) { // nothing to sort: the cursor goes on to the next heading (conformance 0.1.262 t00760 to t00775)
      const next = a.heads.find((x) => x.line >= range.to);
      return next ? { text, line: next.line, messages: ['Sorting entries...done'] } : { error: 'Region contains no headline' };
    }
    entries = a.heads.filter((x) => x.level === first.level && x.line >= first.line && x.line < range.to);
  } else {
    head = [...a.heads].reverse().find((x) => x.line <= line);
    entries = head ? head.children : a.heads.filter((x) => !x.parent); // above the first heading, the top-level entries of the file (conformance 0.1.258 sort-*)
    if (!entries.length) return { error: 'Nothing to sort', line: head?.line };
  }
  if (!entries.length) return { error: 'Nothing to sort' };
  const open = a.todo.open; const done = a.todo.done;
  const now0 = nowSecs(now);
  const keyOf = (h) => {
    const own = lines.slice(h.line, h.bodyEnd).map((l) => l.text).join('\n');
    const planning = (k) => { const m = new RegExp(`${k}:\\s*([<[][^>\\]]*[>\\]])`).exec(own); const s = m && stamps(m[1])[0]; return s ? secs(s) : now0; };
    switch (kind) {
      case 'a': return h.title;
      case 'r': return propertiesOf(text, h.line).find(([k]) => k.toUpperCase() === String(property).toUpperCase())?.[1] ?? '';
      case 'n': { const m = /^\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/.exec(h.title); return m ? Number(m[1]) : 0; }
      case 't': { const all = stamps(own); const s = all.find((x) => x[1] === '<') ?? all[0]; return s ? secs(s) : now0; }
      case 'c': { const s = stamps(own).find((x) => x[1] === '['); return s ? secs(s) : now0; }
      case 's': return planning('SCHEDULED');
      case 'd': return planning('DEADLINE');
      case 'p': { const m = /\[#([A-Z]|\d+)\]/.exec(lines[h.line].text); return m ? codeOf(m[1]) : priorityRange().def; } // a priority cookie counts wherever it stands in the headline
      case 'o': return h.todo === null ? open.length : open.includes(h.todo) ? open.indexOf(h.todo) : open.length + 1 + done.indexOf(h.todo);
      default: { let m = 0; for (const x of own.matchAll(/=>\s+(\d+):(\d\d)/g)) m += +x[1] * 60 + +x[2]; return m; }
    }
  };
  const collator = new Intl.Collator('en', { sensitivity: withCase ? 'variant' : 'accent' });
  const cmp = (x, y) => (kind === 'a' || kind === 'r' ? collator.compare(x.key, y.key) : x.key < y.key ? -1 : x.key > y.key ? 1 : 0);
  const rows = entries.map((h) => ({ key: keyOf(h), block: lines.slice(h.line, h.end) }));
  rows.sort((x, y) => (type === kind ? cmp(x, y) : cmp(y, x)));
  const from = entries[0].line; const to = entries.at(-1).end;
  const blocks = rows.map((r) => r.block);
  if (to === lines.length && lines[lines.length - 1].eol === '') { // the last entry gets a line ending when it moves up
    for (const b of blocks) if (b.at(-1).eol === '') b[b.length - 1] = { ...b[b.length - 1], eol: '\n' };
  }
  const out = [...lines.slice(0, from), ...blocks.flat(), ...lines.slice(to)];
  return { text: join(out), line: head ? head.line : from, messages: ['Sorting entries...', 'Sorting entries...done'] };
}
