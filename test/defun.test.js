import test from 'node:test';
import assert from 'node:assert/strict';
import { beginningOfDefun, endOfDefun, defunAt } from '../core/defun.js';

// Emacs 30.1 (conformance 0.1.138) in '(defun f ()\n(a))\n\n(defun g ()\n(b))\n'; the lines that start with ( count as defuns, so (a)) at the start of line 2 is one.
const T = '(defun f ()\n(a))\n\n(defun g ()\n(b))\n';
test('C-M-a from inside the second line goes to the open parenthesis at the start of that line', () => assert.equal(beginningOfDefun(T, 13), 12));
test('C-M-e from the first line goes past the end of the defun and its line break', () => assert.equal(endOfDefun(T, 2), 17));
test('C-M-h marks the defun around point', () => assert.deepEqual(defunAt(T, 13), { begin: 12, end: 15 }));
