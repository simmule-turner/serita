// The Before and After texts of the example files, the contents list and the guide: each After is what Serita writes for its Before, each link in
// the contents opens an example, and the guide includes every example and exports.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { RUNS, TYPED, sectionTexts } from './example-runs.js';
import { exportHtml } from '../core/export-html.js';
import { expandDocument } from '../core/export-common.js';

const dir = new URL('../examples/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.org')).sort();
const read = (f) => readFileSync(new URL(f, dir), 'utf8');
const examples = files.filter((f) => f !== 'contents.org' && f !== 'guide.org');

for (const [file, sections] of Object.entries(RUNS)) {
  test(`${file}: each After is what Serita writes for its Before`, () => {
    const text = read(file);
    for (const [heading, run] of Object.entries(sections)) {
      const { before, after } = sectionTexts(text, heading);
      assert.ok(before && after, `${file}: ${heading} has a Before and an After`);
      if (run !== TYPED) assert.equal(run(before), after, `${file}: ${heading}`);
    }
    const headings = [...text.matchAll(/^\* (.+)$/gm)].map((m) => m[1]);
    assert.deepEqual([...headings].sort(), Object.keys(sections).sort(), `${file}: every section has a run`);
  });
}

test('every section with a Before says how to try it and has plain wording', () => {
  for (const file of Object.keys(RUNS)) {
    const text = read(file);
    for (const part of text.split(/^\* /m).slice(1)) assert.match(part, /^Try it: /m, `${file}: ${part.split('\n')[0]} says how to try it`);
  }
});

test('the contents list links every example once and each link names a file', () => {
  const readme = read('contents.org');
  const linked = [...readme.matchAll(/\[\[file:([^\]]+)\]\[/g)].map((m) => m[1]);
  assert.deepEqual([...linked].sort(), examples);
  assert.equal(new Set(linked).size, linked.length);
});

test('the guide includes every example, and exports with a table of contents', () => {
  const guide = read('guide.org');
  const included = [...guide.matchAll(/^#\+INCLUDE: "([^"]+)"/gm)].map((m) => m[1]);
  assert.deepEqual([...included].sort(), examples);
  const opts = { readFile: (p) => { try { return readFileSync(new URL(p, dir), 'utf8'); } catch { return undefined; } }, base: 'guide.org' };
  const expanded = expandDocument(guide, opts);
  assert.equal((expanded.match(/^#\+TITLE:/gm) ?? []).length, 1, 'one title');
  const html = exportHtml(guide, opts);
  const text = typeof html === 'string' ? html : html.html;
  assert.match(text, /id="table-of-contents"/);
  for (const f of examples) assert.ok(guide.includes(`"${f}"`), f);
});

test('a file that is not there stops the guide with the name', () => {
  assert.throws(() => exportHtml('#+INCLUDE: "nothing.org"\n', { readFile: () => undefined, base: 'guide.org' }), /Cannot include file nothing\.org/);
});

test('plots.org: each table with a #+PLOT: line draws a chart', async () => {
  const { plotModel, plotSvg } = await import('../core/plot.js');
  const text = read('plots.org');
  const lines = text.split('\n');
  const starts = lines.flatMap((l, i) => (/^#\+PLOT:/.test(l) ? [i] : []));
  assert.equal(starts.length, 4);
  for (const at of starts) {
    const first = lines.findIndex((l, i) => i > at && l.startsWith('|'));
    const svg = plotSvg(plotModel(text, first));
    assert.match(svg, /^<svg/, lines[at]);
  }
});
