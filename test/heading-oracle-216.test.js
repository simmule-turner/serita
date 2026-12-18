// Heading structure, tags, properties and priorities against what Emacs 30.1 (Org 9.7.11) did in conformance round 0.1.216: promote, demote, move,
// drag line, toggle heading and comment, region forms, set and toggle tags under four tag columns, property set, delete and drawer, priorities.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as E from '../core/outline-edit.js';
import * as H from '../core/headmotion.js';
import * as L from '../core/lists.js';
import * as P from '../core/properties.js';
import * as PR from '../core/priority.js';
import * as EL from '../core/elements.js';
import { analyze } from '../core/outline.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/heading-oracle-216.json', import.meta.url), 'utf8'));
const COL = { s0: -77, col50: 50, colneg40: -40, col0: 0 };
const PRI = { prioDE: { highest: 65, lowest: 69, def: 67 }, prioNum: { highest: 1, lowest: 9, def: 5 } };
const lines = (t) => t.split('\n');
function mine(c) {
  const { cmd, line, text, set } = c;
  P.propertyFormatFrom(() => (set === 'propsup' ? '%-12s %s' : '%-10s %s'));
  P.adaptIndentationFrom(() => (set === 'indent' ? 't' : 'nil'));
  const col = COL[set] ?? -77;
  PR.configurePriority(PRI[set] ?? { highest: 65, lowest: 67, def: 66 });
  E.todoStatisticsFrom(() => ({ hierarchical: true, provide: 't', column: col }));
  const h = analyze(text).heads.find((x) => x.line === line);
  const tags = h?.tags ?? [];
  const own = (n) => { const r = {}; return r; };
  if (c.end !== undefined) { // a region of lines [line, end): levels and toggles take every heading in it, the others the heading at point (the end line)
    const a = analyze(text); const inR = a.heads.filter((x) => x.line >= line && x.line < c.end);
    let t = text;
    if (cmd === 'regleft' || cmd === 'regright') { if (cmd === 'regleft' && inR.some((x) => x.level === 1)) throw new Error('Cannot promote to level 0'); for (const x of inR) t = E.changeLevel(t, x.line, cmd === 'regleft' ? -1 : 1, false).text; return { text: t }; }
    if (cmd === 'regtoggle') { for (const x of inR) t = L.toggleHeading(t, x.line, 0).text; return { text: t }; }
    const at = [...a.heads].reverse().find((x) => x.line <= c.end);
    if (cmd === 'regcomment') return H.toggleComment(text, at.line, at.todo);
    if (cmd === 'regtag') return E.setTags(text, at.line, at.tags.includes('rt') ? at.tags.filter((x) => x !== 'rt') : [...at.tags, 'rt'], col);
    if (cmd === 'regprio') return E.stepPriority(text, at.line, -1, col);
    return null;
  }
  switch (cmd) {
    case 'left': case 'promote': case 'cutpromote': return E.changeLevel(text, line, -1, false);
    case 'right': case 'demote': case 'dodemote': return E.changeLevel(text, line, 1, false);
    case 'sleft': case 'promsub': return E.changeLevel(text, line, -1, true);
    case 'sright': case 'demsub': return E.changeLevel(text, line, 1, true);
    case 'up': case 'moveup': return E.moveSubtree(text, line, -1);
    case 'down': case 'movedown': return E.moveSubtree(text, line, 1);
    case 'sup': case 'sdown': { const off = text.split('\n').slice(0, line).reduce((n, x) => n + x.length + 1, 0); const r = EL.dragLine(text, off, cmd === 'sup' ? -1 : 1, 1, null); if (r.error) throw new Error(r.error); return r; }
    case 'drawer': return P.insertPropertyDrawer(text, line);
    case 'toggle2': case 'toggle': return L.toggleHeading(text, line, c.col ?? 0);
    case 'comment': return H.toggleComment(text, line, h?.todo ?? null);
    case 'set': case 'setone': case 'setnone': case 'tagsfn': case 'tagsfn0': {
      const t = { set: ['x', 'y'], setone: ['solo'], setnone: [], tagsfn: ['a', 'b'], tagsfn0: [] }[cmd];
      return E.setTags(text, line, t, col);
    }
    case 'toggle1': case 'togglenew': { const t = cmd === 'toggle1' ? 't1' : 'newtag'; return E.setTags(text, line, tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t], col); }
    case 'align': return E.setTags(text, line, tags, col);
    case 'alignall': { let t = text; for (const x of analyze(text).heads) if (x.tags.length) t = E.setTags(t, x.line, x.tags, col).text; return { text: t }; }
    case 'addtag': return E.setTags(text, line, [...tags, 'more'], col);
    case 'getall': case 'inherit': case 'getp': case 'pget': return { text };
    case 'setp': return P.setProperty(text, line, 'K', 'v');
    case 'setp2': return P.setProperty(P.setProperty(text, line, 'K', 'v').text, line, 'L', 'w');
    case 'setid': return P.setProperty(text, line, 'ID', 'abc');
    case 'putlow': return P.setProperty(text, line, 'low', '1');
    case 'putempty': return P.setProperty(text, line, 'E', '');
    case 'putnil': return P.setProperty(text, line, 'A', '');
    case 'delp': { try { return P.deleteProperty(text, line, 'A'); } catch (e) { if (/No such property/.test(e.message)) return { text }; throw e; } }
    case 'delpg': { let t = text; for (let i = 0; i < 40; i++) { const x = analyze(t).heads[i]; if (!x) break; try { t = P.deleteProperty(t, x.line, 'A').text; } catch (e) { if (!/No such property/.test(e.message)) throw e; } } return { text: t }; }
    case 'pA': case 'pC': case 'pnum': case 'pset': { const p = { pA: 'A', pC: 'C', pnum: '\u0035x', pset: 'B' }[cmd]; if (!PR.inRange(p)) throw new Error('Priority must be in range'); return E.setPriority(text, line, p, col); }
    case 'pclear': if (!h || !/\[#[A-Z0-9]+\]/.test(text.split('\n')[line])) throw new Error('No priority cookie found in line'); return E.setPriority(text, line, null, col);
    case 'pup': return E.stepPriority(text, line, -1, col);
    case 'pdown': return E.stepPriority(text, line, 1, col);
    case 'pA': return E.setPriority(text, line, 'A', col);
    case 'pC': return E.setPriority(text, line, 'C', col);
    case 'pclear': return E.setPriority(text, line, null, col);
    case 'pnum': return E.setPriority(text, line, '5', col);
    case 'pset': return E.setPriority(text, line, 'B', col);
    default: return null;
  }
}

test('heading, tag, property and priority commands agree with Emacs', () => {
  const bad = [];
  for (const [doc, set, cmd, line, col, end, want] of fx.cases) {
    let got;
    try { got = mine({ cmd, line, set, text: fx.docs[doc], col: col ?? undefined, end: end ?? undefined }).text; } catch { got = null; }
    if (got !== want) bad.push(`${doc} ${set} ${cmd} ${line}`);
  }
  PR.configurePriority({ highest: 65, lowest: 67, def: 66 });
  assert.deepEqual(bad.slice(0, 10), []);
  assert.ok(fx.cases.length > 1500);
});
