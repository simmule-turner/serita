// Inline images (org-startup-with-inline-images, org-image-actual-width, org-display-remote-inline-images): which links are images, where their files are, and how wide to draw them.

import { lastText } from './memo.js';
import { settingsText } from './setupfile.js';
import { scanLine } from './links.js';
import { parseName, formatName } from './names.js';

/** The file names Emacs shows as images (image-file-name-regexp). */
const IMAGE = /\.(?:png|jpe?g|gif|svg|webp|bmp|tiff?|xbm|xpm|pbm|pgm|ppm|avif|ico)$/i;
export const isImagePath = (path) => IMAGE.test(path.replace(/[?#].*$/s, ''));

/** What #+STARTUP says: true for inlineimages, false for noinlineimages, null when it says nothing (the last one wins). */
export const startupImages = (text) => imagesIn(settingsText(text));
const imagesIn = lastText(function imagesIn(text) {
  let on = null;
  for (const m of text.matchAll(/^[ \t]*#\+STARTUP:[ \t]*(.*)$/gim)) {
    for (const w of m[1].toLowerCase().split(/\s+/)) { if (w === 'inlineimages') on = true; else if (w === 'noinlineimages') on = false; }
  }
  return on;
});

/**
 * The file or URL an image link points at, or null when it is not drawn as an image (Emacs 30.1 / Org 9.7.11, conformance v0.1.93: im-links-*).
 * Only bracket links count; plain file:x.png and <file:x.png> do not.
 * - [[file:a.png]] (a search suffix is fine) is an image.
 * - [[anything][file:a.png]], a description that is a file link to an image, is an image.
 * - With `linked` (C-u), [[file:a.png][any description]] is an image too, and the description form above is not.
 * `remote` allows [[https://host/a.png]] (org-display-remote-inline-images).
 * @param {object} o a link as scanLine gives it
 * @returns {{ file?: string, url?: string } | null}
 */
export function imageTarget(o, { linked = false, remote = false } = {}) {
  if (o.kind !== 'bracket') return null;
  if (o.type === 'attachment' && isImagePath(o.path) && (o.desc === undefined || linked)) return { attachment: o.path };
  if (o.desc === undefined) {
    if (o.type === 'file' && isImagePath(o.path)) return { file: o.path };
    if (remote && (o.type === 'http' || o.type === 'https') && isImagePath(o.path)) return { url: `${o.type}:${o.path}` };
    return null;
  }
  if (linked) return o.type === 'file' && isImagePath(o.path) ? { file: o.path } : null;
  const d = /^file:(.+)$/s.exec(o.desc);
  return d && isImagePath(d[1].replace(/::.*$/s, '')) ? { file: d[1].replace(/::.*$/s, '') } : null;
}

/** The storage name of an image file named by a link in the buffer `from`: beside that file, or from the provider's top for /x and ~/x. */
export function imageName(path, from) {
  const p = parseName(from ?? 'local:untitled');
  const dir = /^(?:\/|~\/)/.test(path) ? [] : p.path.split('/').slice(0, -1);
  for (const part of path.replace(/^(?:\/|~\/)/, '').split('/')) {
    if (part === '.' || part === '') continue;
    if (part === '..') dir.pop(); else dir.push(part);
  }
  return formatName(p.provider, dir.join('/'));
}

/**
 * The width a #+ATTR_ORG: :width line (else #+ATTR_HTML) above the paragraph that holds `line` asks for: a number of pixels (300 or 300px), a percentage such as '50%', or null.
 * The affiliated lines may be mixed with #+CAPTION and #+NAME; #+ATTR_ORG wins over #+ATTR_HTML.
 */
export function attrWidth(lines, line) {
  let top = line;
  while (top > 0 && lines[top - 1].trim() !== '' && !/^\s*#\+/.test(lines[top - 1]) && !/^\*+\s/.test(lines[top - 1])) top--;
  const found = {};
  for (let i = top - 1; i >= 0 && /^[ \t]*#\+(?:ATTR_[A-Z]+|CAPTION|NAME|HEADER|RESULTS|PLOT)[ \t]*(?:\[[^\]]*\])?:/i.test(lines[i]); i--) {
    const m = /^[ \t]*#\+ATTR_(ORG|HTML):(.*)$/i.exec(lines[i]);
    const w = m && /(?:^|\s):width[ \t]+(\d+(?:px|%)?)(?=\s|$)/.exec(m[2]);
    if (w && found[m[1].toUpperCase()] === undefined) found[m[1].toUpperCase()] = w[1];
  }
  const v = found.ORG ?? found.HTML;
  if (v === undefined) return null;
  return v.endsWith('%') ? v : Number(v.replace('px', ''));
}

/**
 * org-image-actual-width as the app keeps it: 't', 'nil', a number, or a list holding a number. Anything else, and nothing at all, is t.
 * @returns {{ mode: 't' | 'nil' | 'number' | 'list', n?: number }}
 */
export function parseActualWidth(value) {
  const v = String(value ?? '').trim();
  if (v === 'nil') return { mode: 'nil' };
  if (/^\d+$/.test(v)) return { mode: 'number', n: Number(v) };
  const l = /^\(\s*(\d+)\s*\)$/.exec(v);
  if (l) return { mode: 'list', n: Number(l[1]) };
  return { mode: 't' };
}

/** The width to draw, in pixels, or null for the picture's own width; the screen's width caps it either way. */
export function drawWidth(setting, attr) {
  switch (setting.mode) {
    case 'number': return setting.n;
    case 'list': return attr ?? setting.n;
    case 'nil': return attr;
    default: return null;
  }
}
