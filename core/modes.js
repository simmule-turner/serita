// Major mode of a buffer: chosen from the file name and a first-line `-*- mode: X -*-` marker, as Emacs does (checked against Emacs 30.1).
// Serita has four modes; the other Emacs modes (python, c, sh, ...) open as plain text.

export const MODES = ['org', 'text', 'fundamental', 'emacs-lisp', 'diff'];

const BY_EXTENSION = { org: 'org', txt: 'text', text: 'text', el: 'emacs-lisp', diff: 'diff', diffs: 'diff', patch: 'diff', rej: 'diff' };
const BY_NAME = { README: 'text', '.emacs': 'emacs-lisp' };

/** The mode name in a `-*- mode: X -*-` line (or a lone `-*- X -*-`), without a `-mode` suffix; null when there is none. */
export function markerMode(text) {
  const lines = text.split('\n', 2);
  const first = lines[0].startsWith('#!') ? lines[1] ?? '' : lines[0];
  const m = /-\*-(.*?)-\*-/.exec(first);
  if (!m) return null;
  const body = m[1].trim();
  if (!body.includes(':')) return body.replace(/-mode$/i, '').toLowerCase() || null;
  for (const part of body.split(';')) {
    const kv = /^\s*mode\s*:\s*(.*?)\s*$/i.exec(part);
    if (kv) return kv[1].replace(/-mode$/i, '').toLowerCase();
  }
  return null;
}

/** @returns {'org'|'text'|'fundamental'|'emacs-lisp'|'diff'} the mode for a file name (null for a buffer with no file) and its text */
export function chooseMode(name, text = '') {
  const marked = markerMode(text);
  if (marked && MODES.includes(marked)) return marked; // a mode Serita lacks is ignored, as Emacs ignores an unknown one, and the file name decides
  if (name === null || name === undefined) return 'org';
  const base = name.split('/').pop().replace(/(?<=.)\.gpg$/i, ''); // notes.org.gpg is an Org file, as Emacs's epa-file treats it
  if (base in BY_NAME) return BY_NAME[base];
  const dot = base.lastIndexOf('.');
  if (dot > 0) return BY_EXTENSION[base.slice(dot + 1).toLowerCase()] ?? 'fundamental';
  return 'fundamental';
}

export const isOrgMode = (mode) => mode === 'org';

/** The name Emacs gives the mode's function. */
export const modeFunction = (mode) => `${mode}-mode`;
