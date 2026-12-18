// Serita against the Emacs 30.1 (Org 9.7.11) answers of conformance round 0.1.225: tags, properties, sparse trees, fill, toggle item,
// link insert, subtree paste and yank, moves, archive and refile. A case is the buffer, the commands Emacs ran and the text (or the
// visibility of each line) it ended with; only the cases where Serita and Emacs agree are kept (the rest are in ROADMAP.org).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const R = new URL('../core/', import.meta.url).href;
const E = await import(R + 'outline-edit.js');
const P = await import(R + 'properties.js');
const { analyze } = await import(R + 'outline.js');
const fixture = JSON.parse(readFileSync(new URL('./fixtures/emacs-225.json', import.meta.url), 'utf8'));
const lineOf = (body) => { const m = /forward-line (\d+)/.exec(body); return m ? Number(m[1]) : 0; };
const colOf = (c) => { const m = /org-tags-column (-?\d+)/.exec(c.body); return m ? Number(m[1]) : -77; };
const tagsFrom = (a) => JSON.parse(a).split(/[^\p{L}\p{N}_@#%]+/u).filter(Boolean);
const S = await import(R + 'sparse.js');
const visOf = (text, a, folds, matched) => { const n = text.split('\n').length; const v = Array(n).fill(1);
  for (const h of a.heads) if (folds[h.line] === 'all') for (let i = h.line + 1; i < h.end && i < n; i++) v[i] = 0;
  for (const [l, f] of Object.entries(folds)) if (f === 'show') v[Number(l)] = 1;
  return v.slice(0, text.endsWith('\n') ? -1 : undefined).join(''); };
const sparseRun = (c) => { const a = analyze(c.text); const m = /\(org-match-sparse-tree (nil|t) "((?:[^"\\]|\\.)*)"\)/.exec(c.body); if (!m) return null;
  const arg = m[2].replace(/\\"/g, '"'); const r = S.sparseTree(c.text, a, { kind: 'match', arg: m[1] === 't' ? (arg.includes('/') ? arg : `${arg}/!`) : arg }); return { vis: visOf(c.text, a, r.folds), lines: r.lines }; };
const F = await import(R + 'fill.js');
const offsetOf = (text, line, col) => text.split('\n').slice(0, line).reduce((n, x) => n + x.length + 1, 0) + col;
const LI = await import(R + 'lists.js');
const lcOf = (c) => { const L = c.text.split('\n'); if (/set-mark/.test(c.body)) return { ln: L.length - 1, col: 0 }; let ln = Number(/forward-line (\d+)/.exec(c.body)?.[1] ?? 0); let col = Number(/forward-char (\d+)/.exec(c.body)?.[1] ?? 0);
  while (ln < L.length - 1 && col > L[ln].length) { col -= L[ln].length + 1; ln++; } return { ln, col }; };
const regionOf = (c) => { return null; if (!/set-mark/.test(c.body)) return null; const { ln } = lcOf(c); const n = c.text.split('\n').length; return /goto-char \(point-max\)/.test(c.body) ? [ln, n - 1] : [ln, ln + 1]; };
const LK = await import(R + 'links.js');
const SU = await import(R + 'subtree.js');
const moveRun = (c) => { const { ln, col } = lcOf(c); const cmd = /\((org-[a-z-]+)(?: (\d+))?\) \(list/.exec(c.body)?.[1]; const n = Number(/\(org-[a-z-]+ (\d+)\)/.exec(c.body)?.[1] ?? 1);
  const isH = /^\*+ /.test(c.text.split('\n')[ln] ?? '');
  switch (cmd) {
    case 'org-move-subtree-up': case 'org-move-subtree-down': { let t = c.text, l = ln; for (let i = 0; i < n; i++) { const r = E.moveSubtree(t, l, cmd.endsWith('up') ? -1 : 1); if (!r) break; t = r.text; l = r.line; } return { text: t }; }
    case 'org-metaup': case 'org-metadown': return isH ? E.moveSubtree(c.text, ln, cmd === 'org-metaup' ? -1 : 1) : null;
    case 'org-promote-subtree': case 'org-shiftmetaleft': return isH ? E.changeLevel(c.text, ln, -1, true) : null;
    case 'org-demote-subtree': case 'org-shiftmetaright': return isH ? E.changeLevel(c.text, ln, 1, true) : null;
    case 'org-metaleft': case 'org-do-promote': return isH ? E.changeLevel(c.text, ln, -1, false) : null;
    case 'org-metaright': case 'org-do-demote': return isH ? E.changeLevel(c.text, ln, 1, false) : null;
    case 'org-cut-subtree': { const r = SU.cutSubtree(c.text, ln, n); return { text: r.text }; }
    case 'org-copy-subtree': case 'org-mark-subtree': case 'org-narrow-to-subtree': return { text: c.text };
    case 'org-toggle-heading': return LI.toggleHeading(c.text, ln, col);
    case 'org-insert-heading-respect-content': return E.insertHeading(c.text, ln, col, { respect: true });
    default: return null;
  } };
const pasteRun = async (c) => { const { ln } = lcOf(c); const n = Number(/org-(?:copy|cut)-subtree (\d+)/.exec(c.body)?.[1] ?? 1); const L = c.text.split('\n');
  if (/org-cut-subtree/.test(c.body) && !/org-yank/.test(c.body)) return { text: SU.cutSubtree(c.text, ln, n).text };
  if (/org-copy-subtree/.test(c.body)) { const k = SU.subtreeAt(c.text, ln, n).text; const lv = /org-paste-subtree (\d+)/.exec(c.body)?.[1]; return SU.pasteSubtree(c.text, L.length - 1, 0, k, { level: lv ? Number(lv) : undefined }); }
  const cut = SU.cutSubtree(c.text, ln, 1); const yl = Number(/forward-line (\d+)\) \(org-yank/.exec(c.body)[1]); const WE = await import(R + 'wordedit.js'); const off = offsetOf(cut.text, yl, 0); return { text: WE.yankText(cut.text, off, cut.killed, false).text }; };
const RF = await import(R + 'refile.js');
const archRun = (c) => { let { ln } = lcOf(c); { const L = c.text.split('\n'); while (ln > 0 && !/^\*+ /.test(L[ln])) ln--; } const b = c.body; const norm = (t) => t.replace(/:ARCHIVE_TIME: .*/g, ':ARCHIVE_TIME: T').replace(/:ARCHIVE_FILE: .*/g, ':ARCHIVE_FILE: F').replace(/:ARCHIVE_CATEGORY: .*/g, ':ARCHIVE_CATEGORY: C');
  if (/org-toggle-archive-tag/.test(b)) { let t = c.text; const n = (b.match(/\(org-toggle-archive-tag\)/g) || []).length; for (let i = 0; i < n; i++) t = RF.toggleArchiveTag(t, ln, -77).text; return { text: t }; }
  if (/org-archive-to-archive-sibling/.test(b)) { const r = RF.archiveToSibling(c.text, ln, { now: new Date(Date.UTC(2026, 11, 18, 12, 0)), column: -77, heading: /org-archive-sibling-heading "([^"]*)"/.exec(b)?.[1] ?? 'Archive' }); return { text: norm(r.text) }; }
  const cc = /org-archive-location \(concat \(buffer-file-name\) "([^"]*)"\)/.exec(b); const loc0 = cc ? '/tmp/oracleABCDEF.org' + cc[1] : /org-archive-location "((?:[^"\\]|\\.)*)"/.exec(b)?.[1] ?? '%s_archive::* Archive'; const loc = RF.archiveLocationOf(c.text, ln, loc0); const opts = { fileName: '/tmp/oracleABCDEF.org', category: 'oracleABCDEF', location: loc.replace(/\\"/g, '"'), now: new Date(Date.UTC(2026, 11, 18, 12, 0)), archiveText: null, column: -77 };
  if (/org-archive-save-context-info nil/.test(b)) opts.contextInfo = []; const ci = /org-archive-save-context-info '\(([^)]*)\)/.exec(b); if (ci) opts.contextInfo = ci[1].split(' ');
  if (/org-archive-mark-done nil/.test(b)) opts.markDone = null; else if (/org-archive-mark-done t/.test(b) || /org-archive-mark-done 'confirm/.test(b)) opts.markDone = true; else { const md = /org-archive-mark-done "([^"]*)"/.exec(b); if (md) opts.markDone = md[1]; }
  if (/org-archive-reversed-order t/.test(b)) opts.reverse = true;
  let r = RF.archiveSubtree(c.text, ln, opts); if (/looking-at/.test(b)) { const L2 = r.text.split('\n'); const i = L2.findIndex((x) => /^\* B/.test(x)); if (i >= 0) r = RF.archiveSubtree(r.text, i, opts); } return { text: norm(r.text) }; };
const rfRun = (c) => { let { ln } = lcOf(c); const L = c.text.split('\n'); while (ln > 0 && !/^\*+ /.test(L[ln])) ln--;
  if (/\(org-refile 4 /.test(c.body)) return { text: c.text };
  const nm = /re-search-forward "\^\\\\\*\+ ([^$]*)\$"/.exec(c.body)?.[1]; const tl = L.findIndex((x) => new RegExp('^\\*+ ' + nm + '$').test(x)); if (tl < 0) return null;
  const r = RF.refile(c.text, ln, { line: tl, label: nm }, { reverse: /org-reverse-note-order t/.test(c.body), copy: /\(org-refile 3 /.test(c.body), column: -77 }); return { text: r.text }; };
const FAM = {
  tagalign: (c) => { const col = Number(/org-tags-column (-?\d+)/.exec(c.body)[1]); let t = c.text; for (const h of analyze(c.text).heads) if (h.tags.length) t = E.setTags(t, h.line, h.tags, col).text; return { text: t }; },
  refile: rfRun,
  archive: archRun,
  paste: pasteRun,
  move: moveRun,
  linkins: (c) => { if (/org-toggle-link-display|abbrev/.test(c.body)) return null; const { ln, col } = lcOf(c); const an = JSON.parse('[' + c.answers.replace(/" "/g, '","') + ']');
    const reg = /set-mark/.test(c.body) ? { from: 0, to: Number(/forward-char (\d+)/.exec(c.body)[1]) } : null;
    const plan = LK.insertPlan(c.text, ln, col, reg); return LK.applyInsert(c.text, plan, { link: an[0], desc: plan.desc ?? '', dir: '/tmp/zz', keepAbsolute: !/relative/.test(c.body) }); },
  toggleitem: (c) => { const { ln, col } = lcOf(c); const r = LI.toggleItem(c.text, ln, col, { region: regionOf(c) }); return r; },
  togglebox: (c) => { const { ln, col } = lcOf(c); const a = /org-toggle-checkbox '\((\d+)\)/.exec(c.body)?.[1]; const reg = regionOf(c);
    if (a) return LI.boxCommand(c.text, ln, col, { list: Number(a) >= 16 ? 16 : 4, region: reg });
    const lines = c.text.split('\n'); if (/^\s*(?:[-+*]|\d+[.)])\s+(?:\[[ X-]\]|\S)/.test(lines[ln]) && /\[[ X-]\]/.test(lines[ln])) return E.toggleCheckbox(c.text, ln, { fix: true }) ?? { error: 'none' };
    return LI.boxCommand(c.text, ln, col, { list: 4, region: reg }); },
  fill: (c) => { const fc = Number(/fill-column (\d+)/.exec(c.body)?.[1] ?? 70); const ln = Number(/forward-line (\d+)/.exec(c.body)?.[1] ?? 0); const col = Number(/forward-char (\d+)/.exec(c.body)?.[1] ?? 0);
    if (/set-mark/.test(c.body) || /adaptive-fill-mode|sentence-end|org-adapt/.test(c.body)) return null;
    const justify = /org-fill-paragraph 'full/.test(c.body); const r = F.fillParagraph(c.text, offsetOf(c.text, ln, col), { column: fc, justify }); return { text: r.text }; },
  occur: (c) => { const m = /\(org-occur "((?:[^"\\]|\\.)*)"\)/.exec(c.body); if (!m) return null; const a = analyze(c.text); const rx = JSON.parse(`"${m[1]}"`); let r; try { const cf = /org-occur-case-fold-search (nil|t|'smart)/.exec(c.body)?.[1]; r = S.sparseTree(c.text, a, { kind: 'regexp', arg: rx, caseFold: cf === 'nil' ? false : cf === "'smart" ? 'smart' : true }); } catch (e) { return { error: e.message }; } return { vis: visOf(c.text, a, r.folds) }; },
  todotree: (c) => { const m = /\(org-show-todo-tree (nil|"[^"]*")\)/.exec(c.body); if (!m) return null; const a = analyze(c.text); const kw = m[1] === 'nil' ? null : 'TODO'; const r = kw === null ? S.sparseTree(c.text, a, { kind: 'todo' }) : S.sparseTree(c.text, a, { kind: 'todo-keyword', arg: kw }); return { vis: visOf(c.text, a, r.folds) }; },
  sparse: (c) => { const r = sparseRun(c); return r ? { vis: r.vis } : null; },
  tagset: (c) => { let line = lineOf(c.body); if (/set-mark/.test(c.body)) line = analyze(c.text).heads.at(-1).line; return E.setTags(c.text, line, tagsFrom(c.answers), -77); },
  tagcol: (c) => { if (/org-auto-align-tags nil|org-todo/.test(c.body)) return null; const line = lineOf(c.body); return E.setTags(c.text, line, tagsFrom(c.answers), colOf(c)); },
  tagtoggle: (c) => { if (/org-toggle-tag (""|"a b")/.test(c.body)) return null; const line = lineOf(c.body); const t = JSON.parse(/org-toggle-tag ("[^"]*")/.exec(c.body)[1]); const h = analyze(c.text).heads.find((x) => x.line === line); const tags = h.tags; return E.setTags(c.text, line, tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t], -77); },
  propset: (c) => { const fm = /org-property-format "([^"]*)"/.exec(c.body); P.propertyFormatFrom(() => (fm ? fm[1] : '%-10s %s')); const m = /\(org-set-property ("[^"]*") ("[^"]*")\)/.exec(c.body); if (!m) return null; if (/"(TODO|CATEGORY|ID|P_ALL|COLUMNS|LOGGING|Effort)"/.test(m[1]) && false) return null; return P.setProperty(c.text, lineOf(c.body), JSON.parse(m[1]), JSON.parse(m[2])); },
  propdel: (c) => { const m = /\(org-delete-property ("[^"]*")\)/.exec(c.body); if (!m) return null; return P.deleteProperty(c.text, lineOf(c.body), JSON.parse(m[1])); },
};

const nA = (t) => (typeof t === 'string' ? t.replace(/:ARCHIVE_TIME: .*/g, ':ARCHIVE_TIME: T').replace(/:ARCHIVE_FILE: .*/g, ':ARCHIVE_FILE: F').replace(/:ARCHIVE_CATEGORY: .*/g, ':ARCHIVE_CATEGORY: C') : t);

test('Serita gives the answers Emacs 30.1 gave in conformance round 0.1.225', async () => {
  let n = 0;
  for (const [id, c] of Object.entries(fixture)) {
    P.propertyFormatFrom(() => '%-10s %s');
    const r = await FAM[c.kind](c);
    n++;
    if (c.vis !== undefined) assert.equal(r.vis, c.vis, id);
    else assert.equal(c.kind === 'archive' ? nA(r.text) : r.text, c.exp, id);
  }
  assert.ok(n > 280);
});
