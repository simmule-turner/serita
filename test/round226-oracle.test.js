// Fill of list items and org-toggle-checkbox over a heading, a region or one item, against the Emacs 30.1 (Org 9.7.11) answers of
// conformance round 0.1.226. A case is the buffer, the commands Emacs ran and the text it ended with.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const R = new URL('../core/', import.meta.url).href;
const E = await import(R + 'outline-edit.js');
const F = await import(R + 'fill.js');
const LI = await import(R + 'lists.js');
const fixture = JSON.parse(readFileSync(new URL('./fixtures/emacs-226.json', import.meta.url), 'utf8'));
const offsetOf = (text, line, col) => text.split('\n').slice(0, line).reduce((n, x) => n + x.length + 1, 0) + col;
const lcOf = (c) => ({ ln: Number(/forward-line (\d+)/.exec(c.body)?.[1] ?? 0), col: Number(/forward-char (\d+)/.exec(c.body)?.[1] ?? 0) });

const RUN = {
  fill: (c) => {
    const fc = Number(/fill-column (\d+)/.exec(c.body)?.[1] ?? 70);
    const { ln, col } = lcOf(c);
    return F.fillParagraph(c.text, offsetOf(c.text, ln, col), { column: fc, justify: /org-fill-paragraph 'full/.test(c.body) }).text;
  },
  togglebox: (c) => {
    const L = c.text.split('\n');
    const pre = /org-(?:toggle-checkbox|ctrl-c-ctrl-c) '\((\d+)\)/.exec(c.body)?.[1];
    const list = pre === '4' ? 4 : pre === '16' ? 16 : null;
    if (/set-mark/.test(c.body)) {
      const m = Number(/forward-line (\d+)/.exec(c.body)?.[1] ?? 0);
      return LI.boxesOver(c.text, m, 0, { list, region: [m, c.text.endsWith('\n') ? L.length - 1 : L.length] }).text;
    }
    const { ln, col } = lcOf(c);
    const many = LI.boxesOver(c.text, ln, col, { list });
    if (many) return many.text;
    if (list) return LI.boxCommand(c.text, ln, col, { list }).text;
    return E.toggleCheckbox(c.text, ln, { fix: true, lenient: true }).text;
  },
};

test('item fill and checkbox toggling over headings and regions match Emacs 30.1', () => {
  const cases = Object.entries(fixture);
  assert.ok(cases.length > 400);
  for (const [id, c] of cases) assert.equal(RUN[c.kind](c), c.exp, id);
});
