// Which links are pictures, where their files are, and how wide they are drawn. Org's rules as read in the manual (org-startup-with-inline-images, org-image-actual-width); not oracle-checked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { attrWidth, drawWidth, imageName, imageTarget, isImagePath, parseActualWidth, startupImages } from '../core/images.js';
import { scanLine } from '../core/links.js';

const link = (s) => scanLine(s)[0];

test('startupImages: the last of inlineimages and noinlineimages wins', () => {
  assert.equal(startupImages('#+STARTUP: inlineimages\n'), true);
  assert.equal(startupImages('#+STARTUP: inlineimages\n#+startup: noinlineimages\n'), false);
  assert.equal(startupImages('#+STARTUP: overview\n'), null);
});

test('image file names', () => {
  for (const p of ['a.png', 'A.JPG', 'x/y.jpeg', 'z.svg', 'w.webp', 'u.png?raw=1']) assert.ok(isImagePath(p), p);
  for (const p of ['a.org', 'png', 'a.png.txt']) assert.ok(!isImagePath(p), p);
});

test('imageTarget against Emacs 30.1 / Org 9.7.11 (conformance v0.1.93: im-links-*)', () => {
  assert.deepEqual(imageTarget(link('[[file:a.png]]')), { file: 'a.png' });
  assert.deepEqual(imageTarget(link('[[./b.jpg]]')), { file: './b.jpg' });
  assert.deepEqual(imageTarget(link('[[file:a.png::10]]')), { file: 'a.png' }, 'a search suffix is allowed');
  assert.equal(imageTarget(link('see file:c.gif now')), null, 'a plain link is not drawn');
  assert.equal(imageTarget(link('<file:c.gif>')), null, 'an angle link is not drawn');
  assert.equal(imageTarget(link('[[a.png]]')), null, 'a bare name is a fuzzy link');
  assert.equal(imageTarget(link('[[file:a.org]]')), null);
  assert.equal(imageTarget(link('[[file:a.png][a picture]]')), null);
  assert.deepEqual(imageTarget(link('[[file:a.png][a picture]]'), { linked: true }), { file: 'a.png' }, 'C-u adds links that have a description');
  const l = link('[[https://x.test/page][file:a.png]]');
  assert.deepEqual(imageTarget(l), { file: 'a.png' }, 'a description that is an image link is drawn');
  assert.equal(imageTarget(l, { linked: true }), null, 'and with C-u it is not');
  assert.equal(imageTarget(link('[[https://x.test/page][[[file:a.png]]]]')), null);
  assert.equal(imageTarget(link('[[https://x.test/a.png]]')), null);
  assert.deepEqual(imageTarget(link('[[https://x.test/a.png]]'), { remote: true }), { url: 'https://x.test/a.png' });
  assert.equal(imageTarget(link('[[https://x.test/page]]'), { remote: true }), null);
});

test('imageName: beside the buffer, or from the top of its storage', () => {
  assert.equal(imageName('a.png', 'github:notes/x.org'), 'github:notes/a.png');
  assert.equal(imageName('./img/a.png', 'github:notes/x.org'), 'github:notes/img/a.png');
  assert.equal(imageName('../a.png', 'webdav:notes/sub/x.org'), 'webdav:notes/a.png');
  assert.equal(imageName('/pics/a.png', 'webdav:notes/x.org'), 'webdav:pics/a.png');
  assert.equal(imageName('~/a.png', 'webdav:notes/x.org'), 'webdav:a.png');
  assert.equal(imageName('a.png', null), 'local:a.png');
});

test('attrWidth: #+ATTR_ORG: :width above the paragraph', () => {
  assert.equal(attrWidth(['#+ATTR_ORG: :width 300', '[[file:a.png]]'], 1), 300);
  assert.equal(attrWidth(['#+CAPTION: c', '#+ATTR_ORG: :width 120', 'text', '[[file:a.png]]'], 3), 120);
  assert.equal(attrWidth(['#+ATTR_ORG: :width 300', '', '[[file:a.png]]'], 2), null);
  assert.equal(attrWidth(['[[file:a.png]]'], 0), null);
});

test('attrWidth against Emacs 30.1 / Org 9.7.11 (conformance v0.1.92: im-w-*)', () => {
  const at = (...above) => attrWidth([...above, '[[file:a.png]]'], above.length);
  assert.equal(at('#+ATTR_HTML: :width 200'), 200, 'ATTR_HTML is read when there is no ATTR_ORG');
  assert.equal(at('#+ATTR_HTML: :width 200', '#+ATTR_ORG: :width 300'), 300, 'ATTR_ORG wins');
  assert.equal(at('#+ATTR_ORG: :width 300px'), 300);
  assert.equal(at('#+ATTR_ORG: :width 50%'), '50%');
  assert.equal(attrWidth(['#+ATTR_ORG: :width 300', 'some text', '[[file:a.png]]'], 2), 300, 'the paragraph attribute reaches a later line');
  assert.equal(attrWidth(['#+ATTR_ORG: :width 300', '#+CAPTION: c', '[[file:a.png]]'], 2), 300);
  assert.equal(attrWidth(['#+ATTR_ORG: :width 300', '', '[[file:a.png]]'], 2), null, 'a blank line ends the attribute');
});

test('width rule for org-image-actual-width', () => {
  const w = (v, a) => drawWidth(parseActualWidth(v), a);
  assert.equal(w(undefined, 200), null, 'unset and t draw the picture at its own width, capped to the screen by the style');
  assert.equal(w('t', 200), null);
  assert.equal(w('nil', 200), 200);
  assert.equal(w('nil', null), null);
  assert.equal(w('500', 200), 500);
  assert.equal(w('(400)', 200), 200);
  assert.equal(w('(400)', null), 400);
});

test('the init file sets the three image settings', async () => {
  const { loadInit } = await import('../core/init.js');
  const run = async (src) => (await loadInit({ file: 'local:init.el', trusted: async () => true, read: async () => src })).settings;
  assert.deepEqual(await run("(setq org-startup-with-inline-images t org-image-actual-width '(400) org-display-remote-inline-images 'download)"),
    { 'org-startup-with-inline-images': 't', 'org-image-actual-width': '(400)', 'org-display-remote-inline-images': 'download' });
  assert.equal((await run('(setq org-image-actual-width nil)'))['org-image-actual-width'], 'nil');
});
