// Refile and archive: where a subtree can go, moving it there, and archiving it (checked against Emacs 30.1 results).
// Written from the Org manual's description and observed Emacs results; no Emacs or Org source was read.

import { splitLines } from './parse.js';
import { analyze } from './outline.js';
import { firstSetting } from './setupfile.js';
import { readForms, isSym } from './lisp-read.js';
import { emacsRegexp } from './regexp.js';
import { propertiesOf, setProperty } from './properties.js';
import { DEFAULT_TAGS_COLUMN, setTags, recountHeadingCookie } from './outline-edit.js';
import { relevel } from './subtree.js';
import { formatStamp } from './timestamp.js';
import { ensureDay } from './datetree.js';

const join = (lines) => lines.map((l) => l.text + l.eol).join('');
const name = (x) => (isSym(x) ? x.sym : null);
const unquote = (x) => (x && x.quote !== undefined ? x.quote : x);

// ---- Settings ---------------------------------------------------------------------------------------------------------------

/** The plist of a target spec, which Emacs writes as a dotted list: (nil :maxlevel . 2). */
function plist(list) {
  const out = {};
  const items = [...list];
  if (list.tail !== undefined) { if (Array.isArray(list.tail)) { const t = plist(list.tail); Object.assign(out, t); } else items.push(list.tail); }
  for (let i = 0; i < items.length; i += 2) out[name(items[i])] = items[i + 1];
  return out;
}

/**
 * The refile settings in the text of an init file: setq of org-refile-targets, org-refile-use-outline-path, org-reverse-note-order, org-refile-use-cache and org-refile-keep.
 * A target is { files: null (the current file) | 'agenda' | string[], maxlevel, level, tag, todo, regexp }.
 */
export function parseRefileSettings(text) {
  const out = { targets: [{ files: null, level: 1 }], outline: false, reverse: false, cache: false, keep: false };
  for (const form of readForms(text)) {
    if (name(form[0]) !== 'setq') throw new Error('Expected setq');
    for (let i = 1; i < form.length; i += 2) {
      const v = name(form[i]); const val = unquote(form[i + 1]);
      if (v === 'org-refile-targets') {
        out.targets = (val ?? []).map((t) => {
          const head = Array.isArray(t) ? t[0] : t;
          const rest = Array.isArray(t) ? Object.assign([...t.slice(1)], { tail: t.tail }) : [];
          const files = head === null ? null : typeof head === 'string' ? [head] : Array.isArray(head) ? head : name(head) === 'org-agenda-files' ? 'agenda' : (() => { throw new Error(`Unsupported file list ${name(head)}`); })();
          const p = plist(rest);
          return { files, maxlevel: p[':maxlevel'], level: p[':level'], tag: p[':tag'], todo: p[':todo'], regexp: p[':regexp'] };
        });
      } else if (v === 'org-refile-use-outline-path') out.outline = val === null ? false : val === true ? true : name(val) === 'file' ? 'file' : (() => { throw new Error('org-refile-use-outline-path is nil, t or file'); })();
      else if (v === 'org-reverse-note-order') out.reverse = val === true;
      else if (v === 'org-refile-use-cache') out.cache = val === true;
      else if (v === 'org-refile-keep') out.keep = val !== null && name(val) !== 'nil';
      else throw new Error(`${v ?? 'That'} is not a refile setting`);
    }
  }
  return out;
}

/**
 * The places a subtree can be refiled to, in Emacs's order.
 * @param {{ name: string, text: string }[]} files every file that may be a target (the current one first)
 * @returns {{ label: string, file: string, line: number, level: number }[]} line is -1 for the top of a file
 */
const shortOf = (n) => n.replace(/^.*[:/]/, ''); // Emacs shows the name without its folder
export function listTargets(files, settings, { current, agenda = [] }) {
  const out = [];
  for (const t of settings.targets) {
    const names = t.files === null ? [current] : t.files === 'agenda' ? agenda : t.files;
    for (const fname of names) {
      const f = files.find((x) => x.name === fname);
      if (!f) continue;
      if (settings.outline === 'file') out.push({ label: shortOf(f.name), file: f.name, line: -1, level: 0 });
      const a = analyze(f.text);
      const lines = splitLines(f.text);
      const re = t.regexp ? emacsRegexp(t.regexp, false) : null;
      const inherited = (h) => { const tags = []; for (let x = h; x; x = x.parent) tags.push(...x.tags); return tags; };
      for (const h of a.heads) {
        if (t.maxlevel !== undefined && h.level > t.maxlevel) continue;
        if (t.level !== undefined && h.level !== t.level) continue;
        if (t.tag !== undefined && !inherited(h).includes(t.tag)) continue;
        if (t.todo !== undefined && h.todo !== t.todo) continue;
        if (re && !(re.lastIndex = 0, re.test(lines[h.line].text))) continue;
        const path = []; for (let x = h; x; x = x.parent) path.unshift(x.title.replace(/\s*\[(?:\d*\/\d*|\d*%)\]/g, '')); // a path has no statistics cookies (conformance 0.1.260)
        const label = settings.outline ? path.join('/') : h.title;
        out.push({ label: settings.outline === 'file' ? `${shortOf(f.name)}/${label}` : label, file: f.name, line: h.line, level: h.level, title: h.title });
      }
    }
  }
  return out;
}

// ---- The target cache (org-refile-use-cache) ---------------------------------------------------------------------------------

export const STALE_TARGET = 'Invalid refile position, please clear the cache with ‘C-0 C-c C-w’ before refiling';

/** Remembers the targets of the last listing for as long as the settings and the current file are the same, until cleared. */
export class RefileCache {
  #key = null;
  #targets = null;
  /** The cached targets, or the result of `build()` (kept when the settings say so). */
  get(settings, current, build) {
    const key = JSON.stringify([settings.targets, settings.outline, current]);
    if (settings.cache && this.#key === key && this.#targets) return this.#targets;
    const targets = build().map((t) => ({ ...t }));
    this.#key = settings.cache ? key : null;
    this.#targets = settings.cache ? targets : null;
    return targets;
  }
  clear() { this.#key = null; this.#targets = null; }
}

/** org-refile-check-position: the heading a target was listed at must still be there with the same title. Throws otherwise. */
export function checkTarget(target, text) {
  if (target.line < 0) return;
  const h = analyze(text).heads.find((x) => x.line === target.line);
  if (!h || (target.title !== undefined && h.title !== target.title)) throw new Error(STALE_TARGET);
}

// ---- Moving subtrees --------------------------------------------------------------------------------------------------------

/** The subtree at `line`: its lines with the headings' levels set so the first is at `level`, and the text without it. */
function cut(text, line, level, column = DEFAULT_TAGS_COLUMN) {
  const a = analyze(text);
  const h = a.heads.find((x) => x.line === line);
  if (!h) throw new Error('Not at a heading');
  const lines = splitLines(text);
  const sub = lines.slice(h.line, h.end).map((l) => ({ ...l }));
  if (sub.length && sub[sub.length - 1].eol === '') sub[sub.length - 1].eol = '\n';
  const moved = relevel(join(sub), level, column);
  return { sub: splitLines(moved), rest: join([...lines.slice(0, h.line), ...lines.slice(h.end)]), head: h, a };
}

function insert(text, target, sub, reverse) {
  const lines = splitLines(text);
  const a = analyze(text);
  let at;
  if (target.line < 0) at = reverse ? (a.heads[0]?.line ?? lines.length) : lines.length;
  else {
    const h = a.heads.find((x) => x.line === target.line);
    if (!h) throw new Error('The target heading is gone');
    at = reverse ? h.bodyEnd : h.end;
  }
  if (at > 0 && at <= lines.length && lines[at - 1].eol === '') lines[at - 1] = { ...lines[at - 1], eol: '\n' };
  lines.splice(at, 0, ...sub);
  return { text: join(lines), at };
}

/**
 * Moves (or copies) the subtree at `line` of `text` under `target`. For another file give its text as `otherText`.
 * @returns {{ text: string, otherText: string|null }} the new texts
 */
export function refile(text, line, target, { otherText = null, reverse = false, copy = false, column = DEFAULT_TAGS_COLUMN } = {}) {
  const { head, a } = (() => { const aa = analyze(text); return { a: aa, head: aa.heads.find((x) => x.line === line) }; })();
  if (!head) throw new Error('Not at a heading');
  const level = target.line < 0 ? 1 : (otherText === null ? a : analyze(otherText)).heads.find((x) => x.line === target.line)?.level + 1;
  if (!copy && otherText === null && target.line >= head.line && target.line < head.end) throw new Error('Cannot refile to position inside the tree or region');
  const { sub: raw, rest } = cut(text, line, level, column);
  const sub = level === head.level && head.tags.length ? splitLines(setTags(join(raw), 0, head.tags, column).text) : raw; // lined up again even at the same level (conformance 0.1.259)
  if (otherText !== null) { const i = insert(otherText, target, sub, reverse); return { text: copy ? text : rest, otherText: i.text, placed: i.at }; }
  if (copy) { const i = insert(text, target, sub, reverse); return { text: i.text, otherText: null, placed: i.at }; }
  const gone = head.end - head.line;
  const i = insert(rest, target.line > head.line ? { ...target, line: target.line - gone } : target, sub, reverse);
  return { text: i.text, otherText: null, placed: i.at };
}

/**
 * A new heading `title` at the end of the target's subtree, one level deeper, with a blank line before it (org-refile-new-child).
 * @returns {{ text: string, line: number }} the new text and the line of the new heading
 */
export function newChild(text, target, title) {
  const a = analyze(text);
  const parent = a.heads.find((x) => x.line === target.line);
  if (!parent) throw new Error('Not at a heading');
  const lines = splitLines(text);
  let at = parent.end;
  if (at > 0 && lines[at - 1].eol === '') lines[at - 1] = { ...lines[at - 1], eol: '\n' };
  if (at > 0 && lines[at - 1].text.trim() !== '') { lines.splice(at, 0, { text: '', eol: '\n' }); at++; }
  lines.splice(at, 0, { text: `${'*'.repeat(parent.level + 1)} ${title}`, eol: '\n' });
  return { text: join(lines), line: at };
}

/** What Emacs says when a refile is done. */
export const refileMessage = (target, file, copy) => `${{ keep: 'Refile (and keep)', copy: 'Copy' }[copy] ?? 'Refile'} to "${target.label}" in file ${file}: done`;

// ---- Archive ----------------------------------------------------------------------------------------------------------------

const MODE_LINE = '#    -*- mode: org -*-\n\n';
const ARCHIVE_HEADER = (file) => `\nArchived entries from file ${file}\n`;

/** The archive location split as org-archive-location is: { file, heading }. "%s" is the file's name; no file means the same file. */
export function parseArchiveLocation(loc, fileName) {
  const i = loc.indexOf('::');
  if (i < 0) throw new Error('The archive location needs ::');
  const file = loc.slice(0, i).replace('%s', fileName);
  if (file === fileName && fileName) return { ...parseArchiveLocation(`::${loc.slice(i + 2)}`, fileName) }; // the buffer's own file name is the same file (conformance 0.1.225)
  let heading = loc.slice(i + 2).trim();
  let datetree = false;
  if (heading.startsWith('datetree/')) { datetree = true; heading = heading.slice(9).trim(); }
  heading = heading.replaceAll('%s', fileName);
  return { file: file === '' ? null : file, heading: heading === '' ? null : heading, datetree };
}

/** The archive location of an entry: its ARCHIVE property, or the nearest parent's, then the #+ARCHIVE: line, then the setting (conformance 0.1.225). */
export function archiveLocationOf(text, line, fallback) {
  const a = analyze(text);
  for (let x = a.heads.find((y) => y.line === line); x; x = x.parent) {
    const p = propertiesOf(text, x.line).find(([n]) => n.toUpperCase() === 'ARCHIVE');
    if (p) { if (p[1].trim() === '') throw new Error('Invalid archive location: ""'); return p[1].trim(); }
  }
  return firstSetting(text, 'ARCHIVE') ?? fallback;
}

/** The heading an archive location names is the line itself, stars and tags included: `** Archive` is not `* Archive` (Emacs 30.1, conformance 0.1.224). */
const headingIs = (lines, h, heading, title) => (/^\*+\s/.test(heading) ? lines[h.line].text.replace(/\s+$/, '') === heading.replace(/\s+$/, '').replace(/^(\*+)\s+/, '$1 ') : h.title === title);

const ensureBlankBefore = (lines, at) => { if (at > 0 && lines[at - 1].text.trim() !== '') { if (lines[at - 1].eol === '') lines[at - 1] = { ...lines[at - 1], eol: '\n' }; lines.splice(at, 0, { text: '', eol: '\n' }); return at + 1; } return at; };

/**
 * C-u C-c C-x C-a: archives, one by one and in document order, every entry below the heading that is not an open (not done) TODO state; the heading itself stays.
 * Run 0.1.178 (Emacs 30.1): DONE children go, children with no keyword go, TODO children stay. Same arguments as archiveSubtree;
 * returns the last result with the number of entries archived, or the text unchanged with count 0.
 */
export async function archiveFinished(text, line, opts) {
  const pick = (t) => { const a = analyze(t); const top = a.heads.find((x) => x.line === line); const open = new Set(a.todo.open); return top ? a.heads.filter((x) => x.line > top.line && x.line < top.end && !a.heads.some((y) => y.line >= x.line && y.line < x.end && y.todo && open.has(y.todo))) : []; };
  let t = text;
  let archiveText = opts.archiveText;
  let archive = null;
  let message = null;
  let count = 0;
  // Emacs asks "Move subtree to archive? (no open TODO items)" for each candidate; a no leaves it and goes on (run 0.1.183)
  for (let skipped = 0; ; ) {
    const next = pick(t)[skipped];
    if (!next) break;
    if (opts.confirm && !(await opts.confirm('Move subtree to archive? (no open TODO items)'))) { skipped++; continue; }
    const r = archiveSubtree(t, next.line, { ...opts, archiveText });
    t = r.text;
    if (r.archive) { archive = r.archive; archiveText = r.archive.text; }
    message = r.message;
    count++;
  }
  return { text: t, archive, message, count };
}

/** The properties org-archive-save-context-info saves, in the order Emacs writes them. */
export const ARCHIVE_CONTEXT = ['time', 'file', 'olpath', 'category', 'todo', 'itags'];

/**
 * Archives the subtree at `line`: the entry goes to the archive location with where it came from recorded in properties.
 * @param {{ fileName: string, category: string, location: string, now: Date, archiveText: string|null }} o archiveText is the text of the archive file, null when it does not exist yet
 * @returns {{ text: string, archive: { file: string, text: string }|null, message: string }}
 */
export function archiveSubtree(text, line, { fileName, category, location, now, archiveText, column = DEFAULT_TAGS_COLUMN, markDone = null, contextInfo = ARCHIVE_CONTEXT, reverse = false, inheritTags = 'infile' }) {
  const doneWords = analyze(text).todo.done;
  const done = markDone === null ? null : markDone === true || !doneWords.includes(markDone) ? doneWords[0] : markDone; // a word that is no done keyword gives the first one, as Emacs does
  const before = analyze(text).heads.find((x) => x.line === line);
  // org-archive-mark-done: a heading that is not done yet is marked done first, one with no keyword too; the saved state is the one it had (conformance 0.1.215).
  if (done && !(before?.todo && doneWords.includes(before.todo))) {
    const ls = splitLines(text);
    ls[line] = { ...ls[line], text: before?.todo ? ls[line].text.replace(new RegExp(`^(\\*+ +)${before.todo}(?=\\s|$)`), `$1${done}`) : ls[line].text.replace(/^(\*+ +)/, `$1${done} `) };
    text = join(ls);
    if (before?.tags.length) text = setTags(text, line, before.tags, column).text;
  }
  const loc = parseArchiveLocation(location, fileName);
  const a = analyze(text);
  const head = a.heads.find((x) => x.line === line);
  if (!head) throw new Error('Not at a heading');
  const path = []; for (let x = head.parent; x; x = x.parent) path.unshift(x.title);
  const sameFile = loc.file === null;
  // a new archive file whose name does not end in .org opens in Fundamental mode, so Emacs starts it with a mode line (conformance 0.1.237; the 0.1.215 answers came from a harness whose new files opened in Org mode)
  let dest = sameFile ? text : archiveText ?? `${/\.org$/.test(loc.file) ? '' : MODE_LINE}${ARCHIVE_HEADER(fileName)}`;
  const fresh = !sameFile && archiveText === null;
  let dayLine = -1;
  if (loc.datetree) { const r = ensureDay(dest, now, {}); dest = r.text; dayLine = r.line; } else if (fresh) dest += '\n\n';
  const da = analyze(dest);
  const dlines = splitLines(dest);
  // where the entry goes, and its level
  let level = 1;
  let at = dlines.length;
  const day = loc.datetree ? da.heads.find((x) => x.line === dayLine) : null;
  if (day) { level = day.level + 1; at = day.end; }
  if (loc.heading) {
    const hm = /^(\*+)\s+(.*)$/.exec(loc.heading);
    const title = hm ? hm[2] : loc.heading;
    const within = day ? da.heads.filter((x) => x.line > day.line && x.line < day.end) : da.heads;
    const h = within.find((x) => headingIs(dlines, x, loc.heading, title));
    if (!h) {
      at = day ? day.end : ensureBlankBefore(dlines, dlines.length);
      if (dlines.length && dlines[dlines.length - 1].eol === '' && at === dlines.length) dlines[dlines.length - 1] = { ...dlines[dlines.length - 1], eol: '\n' };
      const hl = day ? day.level + 1 : hm ? hm[1].length : 1;
      dlines.splice(at, 0, { text: `${'*'.repeat(hl)} ${title}`, eol: '\n' });
      level = hl + 1;
      at = at + 1;
    } else { level = h.level + 1; at = reverse ? h.bodyEnd : h.end; }
  } else if (reverse && !day) {
    at = da.heads[0]?.line ?? dlines.length;
    // the entry takes the place of all but one of the blank lines before the first entry (conformance 0.1.238)
    let b = at; while (b > 0 && dlines[b - 1].text.trim() === '') b--;
    if (at - b > 1 && da.heads.length) { dlines.splice(b + 1, at - b - 1); at = b + 1; }
  }
  const sameHeadEnd = sameFile ? head : null;
  const { sub, rest: cutRest } = cut(text, line, level, column);
  // Emacs recounts the cookie of the parent of the heading the cursor lands on, the one that followed the entry (conformance 0.1.215)
  const landed = analyze(cutRest).heads.find((x) => x.line === line);
  const rest = landed?.parent ? recountHeadingCookie(cutRest, landed.parent.line) : cutRest;
  const entry = join(sub);
  let own = category;
  for (let x = head; x; x = x.parent) { const p = propertiesOf(text, x.line).find(([n]) => n.toUpperCase() === 'CATEGORY'); if (p) { own = p[1]; break; } }
  const itags = []; for (let x = head.parent; x; x = x.parent) itags.unshift(...x.tags);
  const withProps = (() => {
    let t = entry;
    // org-archive-subtree-add-inherited-tags: t always, infile only for an archive in the same file (conformance 0.1.215)
    if (itags.length && (inheritTags === true || inheritTags === 't' || (inheritTags === 'infile' && sameFile))) t = setTags(t, 0, [...head.tags, ...itags.filter((x) => !head.tags.includes(x))], column).text;
    const stamp = formatStamp(now, { time: true, active: false }).slice(1, -1);
    // the properties go in the order of org-archive-save-context-info (conformance 0.1.238)
    const values = { time: stamp, file: fileName, olpath: path.length ? path.join('/') : '', category: own, todo: before.todo ?? '', itags: itags.join(' '), ltags: head.tags.join(' ') /* the entry's own tags (conformance 0.1.224) */ };
    const names = { time: 'ARCHIVE_TIME', file: 'ARCHIVE_FILE', olpath: 'ARCHIVE_OLPATH', category: 'ARCHIVE_CATEGORY', todo: 'ARCHIVE_TODO', itags: 'ARCHIVE_ITAGS', ltags: 'ARCHIVE_LTAGS' };
    for (const k of contextInfo) if (names[k] && values[k] !== '') t = setProperty(t, 0, names[k], values[k]).text;
    return t;
  })();
  if (sameFile) {
    // the entry is cut from the file first, so the places in it have moved up
    const base0 = loc.datetree ? (() => { const r = ensureDay(rest, now, {}); return rest === '' ? { text: r.text.replace(/^\n/, ''), line: r.line - 1 } : r; })() : null; // a date tree in the same file (conformance 0.1.224)
    const base = splitLines(base0 ? base0.text : rest);
    const ra = analyze(base0 ? base0.text : rest);
    let pos = base.length; let lv = level;
    const dayH = base0 ? ra.heads.find((x) => x.line === base0.line) : null;
    if (dayH) { pos = dayH.end; lv = dayH.level + 1; }
    if (loc.heading && dayH) {
      const hm = /^(\*+)\s+(.*)$/.exec(loc.heading); const title = hm ? hm[2] : loc.heading;
      const h = ra.heads.find((x) => x.line > dayH.line && x.line < dayH.end && x.title === title);
      if (!h) { base.splice(dayH.end, 0, { text: `${'*'.repeat(dayH.level + 1)} ${title}`, eol: '\n' }); pos = dayH.end + 1; lv = dayH.level + 2; }
      else { pos = reverse ? h.bodyEnd : h.end; lv = h.level + 1; }
    } else if (loc.heading) {
      const hm = /^(\*+)\s+(.*)$/.exec(loc.heading); const title = hm ? hm[2] : loc.heading;
      const h = ra.heads.find((x) => headingIs(base, x, loc.heading, title));
      if (!h) { if (base.length && base[base.length - 1].eol === '') base[base.length - 1] = { ...base[base.length - 1], eol: '\n' }; if (head.end < splitLines(text).length) base.push({ text: '', eol: '\n' }); base.push({ text: `${hm ? hm[1] : '*'} ${title}`, eol: '\n' }); pos = base.length; // a heading made in the same file never comes with the "Archived entries" note (conformance 0.1.225; the 0.1.215 answers came from a buffer with no file)
        lv = (hm ? hm[1].length : 1) + 1; }
      else { pos = reverse ? h.bodyEnd : h.end; lv = h.level + 1; }
    }
    const e2 = splitLines(withProps.replace(/^\*+/, '*'.repeat(lv)));
    if (!dayH && !loc.heading) { // at the end of the file: a blank line before the entry unless it was the last in the file, or the text had no final newline (conformance 0.1.225)
      if (base.length && base[base.length - 1].eol === '') base[base.length - 1] = { ...base[base.length - 1], eol: '\n' };
      else if (head.end < splitLines(text).length && base.length) base.push({ text: '', eol: '\n' });
      pos = base.length;
    } else if (!dayH) pos = ensureBlankBefore(base, pos);
    base.splice(pos, 0, ...e2);
    return { text: join(base), archive: null, message: `Subtree archived under heading: ${loc.heading ?? ''}`.trim() };
  }
  const adj = splitLines(withProps);
  if (!day) at = ensureBlankBefore(dlines, at);
  if (at > 0 && dlines[at - 1].eol === '') dlines[at - 1] = { ...dlines[at - 1], eol: '\n' };
  dlines.splice(at, 0, ...adj);
  void sameHeadEnd;
  return { text: rest, archive: { file: loc.file, text: join(dlines) }, message: `Subtree archived in file: ${loc.file}` };
}

/** C-c C-x a: adds or removes the ARCHIVE tag. Returns { text, message }. */
export function toggleArchiveTag(text, line, column) {
  const h = analyze(text).heads.find((x) => x.line === line);
  if (!h) throw new Error('Not at a heading');
  const has = h.tags.includes('ARCHIVE');
  return { text: setTags(text, line, has ? h.tags.filter((t) => t !== 'ARCHIVE') : [...h.tags, 'ARCHIVE'], column).text, message: has ? 'Subtree unarchived' : 'Subtree archived' };
}

/** C-c C-x A: moves the subtree under an "Archive" heading, tagged ARCHIVE, among its parent's children. */
export function archiveToSibling(text, line, { now, column = DEFAULT_TAGS_COLUMN, heading = 'Archive' }) {
  const a = analyze(text);
  const head = a.heads.find((x) => x.line === line);
  if (!head) throw new Error('Not at a heading');
  const parentLine = head.parent ? head.parent.line : -1;
  const { sub, rest: cutRest } = cut(text, line, 1, column);
  let t = head.parent ? recountHeadingCookie(cutRest, head.parent.line) : cutRest;
  let ra = analyze(t);
  const kids = parentLine < 0 ? ra.heads.filter((x) => x.level === 1) : ra.heads.find((x) => x.line === parentLine).children;
  let arch = kids.find((c) => c.title === heading && c.tags.includes('ARCHIVE'));
  if (!arch) {
    const lines = splitLines(t);
    const at = parentLine < 0 ? lines.length : ra.heads.find((x) => x.line === parentLine).end;
    const level = parentLine < 0 ? 1 : head.level;
    if (at > 0 && lines[at - 1].eol === '') lines[at - 1] = { ...lines[at - 1], eol: '\n' };
    lines.splice(at, 0, { text: `${'*'.repeat(level)} ${heading}`, eol: '\n' });
    t = setTags(join(lines), at, ['ARCHIVE'], column).text;
    ra = analyze(t); arch = ra.heads.find((x) => x.line === at);
  }
  const lines = splitLines(t);
  const lv = arch.level + 1;
  let moved = sub.map((l) => l.text + l.eol).join('').replace(/^\*+/gm, (m) => '*'.repeat(m.length - 1 + lv));
  for (const x of analyze(moved).heads) if (x.tags.length) moved = setTags(moved, x.line, x.tags, column).text;
  const stamp = formatStamp(now, { time: true, active: false }).slice(1, -1);
  const withProp = splitLines(setProperty(moved, 0, 'ARCHIVE_TIME', stamp).text);
  const at = arch.end;
  if (at > 0 && lines[at - 1].eol === '') lines[at - 1] = { ...lines[at - 1], eol: '\n' };
  lines.splice(at, 0, ...withProp);
  return { text: join(lines), line: arch.line, archive: arch.line, killed: splitLines(text).slice(head.line, head.end).map((l) => l.text + l.eol).join('') }; // what goes to the kill ring is the entry as it was
}
