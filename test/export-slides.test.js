// HTML slides: the frames, blocks, columns and notes follow Emacs's Beamer export (fixture emacs-export-beamer.json, conformance v0.1.97).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { exportSlides } from '../core/export-slides.js';

const fixture = JSON.parse(fs.readFileSync(new URL('./fixtures/emacs-export-beamer.json', import.meta.url), 'utf8'));
const now = new Date('2026-11-28T12:00:00Z');
const strip = (s) => s.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&');
const slidesOf = (html) => [...html.matchAll(/<section class="slide frame([^"]*)"[^>]*>([\s\S]*?)<\/section>/g)].map((m) => ({ cls: m[1], html: m[2], title: strip(/<h2>([\s\S]*?)<\/h2>/.exec(m[2])?.[1] ?? '') }));
const frameTitles = (tex) => [...tex.matchAll(/\\begin\{frame\}(?:<[^>]*>)?(?:\[([^\]]*)\])?\{([^}]*)\}/g)].filter((m) => !/\bplain\b/.test(m[1] ?? '')).map((m) => m[2]).filter((t) => t !== 'Outline');
const blockTitles = (tex) => [...tex.matchAll(/\\begin\{(?:block|alertblock|exampleblock)\}(?:<[^>]*>)?\{([^}]*)\}/g)].map((m) => m[1]);

for (const [id, c] of Object.entries(fixture)) {
  if (c.error) continue;
  test(`export slides: ${id}`, () => {
    const html = exportSlides(c.input, { now, subtree: id === 'bf-subtree' ? 2 : id === 'bf-export-props' ? 0 : undefined, user: 'me' });
    const frames = slidesOf(html).filter((f) => !/again/.test(f.cls));
    const want = frameTitles(c.latex);
    // a frame without a title in Emacs's output (plain frames) has none here either
    assert.deepEqual(frames.filter((f) => !/plain/.test(f.cls)).map((f) => f.title), want.filter((t) => t !== ''), 'frame titles');
    assert.deepEqual([...html.matchAll(/<div class="block[^"]*"[^>]*><h3>([\s\S]*?)<\/h3>/g)].map((m) => strip(m[1])).filter((t) => !/^(Definition|Theorem|Proof|Example) /.test(t)), blockTitles(c.latex).filter((t) => !/^(D|T|P)$/.test(t) || id !== 'b-def-env'), 'block titles');
    assert.equal((html.match(/class="column"/g) ?? []).length, (c.latex.match(/\\begin\{column\}/g) ?? []).length, 'columns');
  });
}

test('export slides: title slide, outline, theme and navigation script', () => {
  const html = exportSlides('#+TITLE: Deck\n#+SUBTITLE: Sub\n#+AUTHOR: Me\n#+BEAMER_THEME: Madrid\n* One\ntext\n* Two\n', { now });
  assert.match(html, /<section class="slide title"><h1>Deck<\/h1><h2>Sub<\/h2><p class="author">Me<\/p>/);
  assert.match(html, /<section class="slide outline">/);
  assert.match(html, /theme-madrid/);
  assert.match(html, /addEventListener\('keydown'/);
  assert.equal(slidesOf(html).length, 2);
});

test('export slides: pauses and overlays become steps, notes stay out of the slide', () => {
  const html = exportSlides('* F\none\n#+BEAMER: \\pause\ntwo\n#+ATTR_BEAMER: :overlay <+->\n- a\n- b\n#+begin_notes\nspeak\n#+end_notes\n', { now });
  assert.match(html, /<div data-step="1">/);
  assert.match(html, /<li data-step="0">a/);
  assert.match(html, /<li data-step="1">b/);
  assert.match(html, /<aside class="notes"><p>\nspeak\n<\/p>\n<\/aside>/);
  assert.doesNotMatch(slidesOf(html)[0].html.replace(/<aside[\s\S]*<\/aside>/, ''), /speak/);
});

test('export slides: ids and output are the same on every export', () => {
  const t = '* A\n** F\ntext\n';
  assert.equal(exportSlides(t, { now }), exportSlides(t, { now }));
});

test('export slides: againframe repeats the frame it names, and a reference that names none is an error like Emacs\'s', () => {
  const ok = exportSlides('* S\n** F\n:PROPERTIES:\n:BEAMER_ENV: frame\n:END:\ntext\n** G\n:PROPERTIES:\n:BEAMER_ENV: againframe\n:BEAMER_REF: F\n:END:\nextra\n', { now });
  assert.equal(slidesOf(ok).filter((f) => f.title === 'F').length, 2);
  assert.match(slidesOf(ok)[1].html, /text/);
  assert.doesNotMatch(slidesOf(ok)[1].html, /extra/);
  assert.throws(() => exportSlides('* S\n** F\n:PROPERTIES:\n:BEAMER_ENV: frame\n:BEAMER_OPT: label=a\n:END:\ntext\n** G\n:PROPERTIES:\n:BEAMER_ENV: againframe\n:BEAMER_REF: a\n:END:\n', { now }), /Unable to resolve link: "\*a"/);
});

test('export slides: the frames after an appendix headline are marked as the appendix', () => {
  const html = exportSlides('* S\n** F\n:PROPERTIES:\n:BEAMER_ENV: frame\n:END:\ntext\n* Extra\n:PROPERTIES:\n:BEAMER_ENV: appendix\n:END:\n** G\n:PROPERTIES:\n:BEAMER_ENV: frame\n:END:\nmore\n', { now });
  assert.match(html, /<section class="slide frame" data-section="Appendix"><header><h2>G<\/h2>/);
  assert.doesNotMatch(html, /<li>Extra<\/li>/);
});
