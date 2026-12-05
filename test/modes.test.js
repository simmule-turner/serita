import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseMode, markerMode } from '../core/modes.js';

// Emacs 30.1 chose these modes for these names; Serita has four modes, so every other mode of Emacs (json, sh, python, ...) is plain text here.
const EMACS = { 'a.org': 'org', 'a.org_archive': 'fundamental', 'a.txt': 'text', 'a.md': 'fundamental', 'a.el': 'emacs-lisp', 'a.csv': 'fundamental', 'a.log': 'fundamental', 'a.yaml': 'fundamental', 'a.ics': 'fundamental', 'a.vcf': 'fundamental', README: 'text', a: 'fundamental', '.emacs': 'emacs-lisp', 'init.el': 'emacs-lisp', 'a.ORG': 'org', 'a.TXT': 'text', 'notes.text': 'text' };
const OTHER = ['a.json', 'a.sh', 'a.py', 'a.html', 'a.tex', 'a.c', 'a.js', 'Makefile', 'a.rst'];
for (const [name, mode] of Object.entries(EMACS)) test(`mode of ${name}`, () => assert.equal(chooseMode(name, 'x\n'), mode));
for (const name of OTHER) test(`mode of ${name} is plain text`, () => assert.equal(chooseMode(name, 'x\n'), 'fundamental'));
test('a buffer with no file is Org', () => assert.equal(chooseMode(null, ''), 'org'));

// The -*- line: (marker, file, mode Emacs picked)
const LINE = [['# -*- mode: org -*-', 'org'], ['# -*- mode: text -*-', 'text'], [';; -*- mode: emacs-lisp -*-', 'emacs-lisp'], ['# -*- mode: fundamental -*-', 'fundamental'], ['# -*- mode: nonesuch -*-', 'text'], ['# -*- org -*-', 'org']];
for (const [line, mode] of LINE) test(`marker ${line}`, () => assert.equal(chooseMode('a.txt', `${line}\nbody\n`), mode));
test('a marker on a later line is ignored', () => assert.equal(chooseMode('a.txt', 'x\n\n# -*- mode: org -*-\nbody\n'), 'text'));
test('the marker may follow a #! line', () => assert.equal(markerMode('#!/bin/sh\n# -*- mode: text -*-\n'), 'text'));

import { canonicalName, parseName } from '../core/names.js';
test('a one-letter prefix is the provider spelled out', () => {
  assert.equal(canonicalName('g:notes.org'), 'github:notes.org');
  assert.equal(canonicalName('w:a/b.org'), 'webdav:a/b.org');
  assert.equal(canonicalName('d:x.txt'), 'device:x.txt');
  assert.equal(canonicalName('c:x.txt'), 'c:x.txt');
  assert.equal(canonicalName('notes.org'), 'notes.org');
  assert.deepEqual(parseName('g:notes.org'), { provider: 'github', path: 'notes.org' });
});
