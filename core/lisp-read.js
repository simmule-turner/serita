// A reader for the data in an init file: lists, strings, keywords and symbols, numbers, 't' and 'nil', and the quote marks ' and #'.
// A dotted tail is kept as the `tail` property of the array. It only reads; nothing is evaluated. Strings take \n, \t, \" and \\. Comments start with ; and run to the end of the line.

import { Flo, norm } from './lisp-num.js';

/** A symbol or keyword. */
export const sym = (name) => ({ sym: name });
export const isSym = (x, name) => x !== null && typeof x === 'object' && !Array.isArray(x) && 'sym' in x && (name === undefined || x.sym === name);

/**
 * @param {string} text @param {{ integers?: boolean, floats?: boolean, spans?: boolean }} [opts] with `integers`, a number written without a point is a BigInt, so it stays apart from a float;
 * with `floats`, a float is a Flo and an integer a number (a BigInt when it is too large), and `?a` reads as the character's code
 * @returns {any[]} every form in the text
 */
export function readForms(text, { integers = false, floats = false, spans = false } = {}) {
  let i = 0;
  const fail = (msg) => { throw new Error(`${msg} at character ${i + 1}`); };
  const skip = () => { for (;;) { while (i < text.length && /\s/.test(text[i])) i++; if (text[i] === ';') { while (i < text.length && text[i] !== '\n') i++; } else return; } };
  const read = () => {
    skip();
    if (i >= text.length) fail('Unexpected end');
    const c = text[i];
    if (c === "'") { i++; return { quote: read() }; }
    if (floats && c === '`') { i++; return [sym('`'), read()]; }
    if (floats && c === ',') { i++; const splice = text[i] === '@'; if (splice) i++; return [sym(splice ? ',@' : ','), read()]; }
    if (c === '#' && text[i + 1] === "'") { i += 2; return floats ? [sym('function'), read()] : { quote: read() }; }
    if (c === '(') {
      i++;
      const list = [];
      for (;;) {
        skip();
        if (i >= text.length) fail('A list is not closed');
        if (text[i] === ')') { i++; return list; }
        // A dot before the last element makes a dotted pair: (a b . c) is the list [a, b] with tail c.
        if (text[i] === '.' && /[\s()]/.test(text[i + 1] ?? ' ')) { i++; list.tail = read(); skip(); if (text[i] !== ')') fail('Expected ) after a dotted tail'); i++; return list; }
        list.push(read());
      }
    }
    if (c === '[') {
      i++;
      const v = []; v.vector = true;
      for (;;) {
        skip();
        if (i >= text.length) fail('A vector is not closed');
        if (text[i] === ']') { i++; return v; }
        v.push(read());
      }
    }
    if (c === ')') fail('Unexpected )');
    if (c === '"') {
      let s = '';
      for (i++; ; i++) {
        if (i >= text.length) fail('A string is not closed');
        if (text[i] === '\\') {
          i++; const e = text[i];
          if (floats && (e === 'x' || e === 'u')) { const m2 = (e === 'x' ? /^[0-9a-f]+/i : /^[0-9a-f]{4}/i).exec(text.slice(i + 1)); if (m2) { s += String.fromCodePoint(parseInt(m2[0], 16)); i += m2[0].length; continue; } }
          s += e === 'n' ? '\n' : e === 't' ? '\t' : e === 'e' ? '\x1b' : e === 'r' ? '\r' : e === 'a' ? '\x07' : e === '\n' ? '' : e ?? ''; continue;
        }
        if (text[i] === '"') { i++; return s; }
        s += text[i];
      }
    }
    const mark = /^\?\\?([()[\]"';])/.exec(text.slice(i, i + 3)); // ?\) and ?\( : a character that otherwise ends a word
    if (mark) { i += mark[0].length; return floats ? mark[1].codePointAt(0) : { sym: mark[0] }; }
    const m = /^[^\s()\[\]"';]+/.exec(text.slice(i));
    if (!m) fail('Unexpected character');
    i += m[0].length;
    if (floats && /^#[xob][0-9a-f]+$/i.test(m[0])) return norm(BigInt(`0${m[0][1].toLowerCase()}${m[0].slice(2)}`));
    if (m[0] === 't') return true;
    if (m[0] === 'nil') return null;
    if (floats && m[0][0] === '?' && m[0].length > 1) {
      const e = m[0].slice(1);
      const named = { '\\n': 10, '\\t': 9, '\\r': 13, '\\s': 32, '\\e': 27, '\\a': 7, '\\b': 8, '\\f': 12, '\\v': 11, '\\d': 127, '\\\\': 92, '\\"': 34, "\\'": 39, '\\(': 40, '\\)': 41, '\\^?': 127 };
      if (e in named) return named[e];
      if (/^\\u[0-9a-f]{4}$/i.test(e)) return parseInt(e.slice(2), 16);
      if (/^\\x[0-9a-f]+$/i.test(e)) return parseInt(e.slice(2), 16);
      if (/^\\C-.$/.test(e)) return e.codePointAt(3) & 31;
      if (/^\\\^.$/.test(e)) return e.codePointAt(2) & 31;
      if ([...e].length === 1) return e.codePointAt(0);
    }
    if (floats) {
      const sp = /^([-+]?)\d+\.\d+e\+(INF|NaN)$/.exec(m[0]);
      if (sp) return sp[2] === 'INF' ? new Flo(sp[1] === '-' ? -Infinity : Infinity) : new Flo(NaN, sp[1] === '-');
      if (/^[-+]?\d+\.?$/.test(m[0])) return norm(BigInt(m[0].replace(/^\+|\.$/g, '')));
      if (/^[-+]?(\d+\.\d+|\.\d+|\d+)(e[-+]?\d+)?$/i.test(m[0])) return new Flo(Number(m[0]));
    } else if (/^[-+]?\d+(\.\d+)?$/.test(m[0])) return integers && !m[0].includes('.') ? BigInt(m[0]) : Number(m[0]);
    else if (integers && /^[-+]?(\d+\.\d+|\d+)e[-+]?\d+$/i.test(m[0])) return Number(m[0]);
    return sym(m[0]);
  };
  const forms = [];
  for (;;) {
    skip();
    if (i >= text.length) return forms;
    const start = i;
    // With `spans`, each form comes with where it starts and ends; a form that cannot be read ends the list with an `error` property.
    if (!spans) { forms.push(read()); continue; }
    try { forms.push({ form: read(), start, end: i }); } catch (e) { forms.error = { message: e.message, at: start }; return forms; }
  }
}
