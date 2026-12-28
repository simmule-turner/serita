// Writing an agenda view to a file: as the text of the view, as an Org file of its entries, as a calendar, or as a page (core/agenda-print.js).
// Written from the Org manual (Exporting Agenda Views) and results recorded from Emacs 30.1 (conformance 0.1.262 agenda-write, store); no Emacs or Org source was read.

import { analyze } from './outline.js';
import { entryText } from './agenda.js';
import { layOut, linesHtml, linesText, pagesPdf, pagesPs, viewLines, writeSettings } from './agenda-print.js';
import { changeLevel } from './outline-edit.js';
import { deleteProperty } from './properties.js';
import { exportIcs } from './export-ics.js';

/** The property that holds the note of a flagged entry, with \n for its line breaks. */
export const FLAG_NOTE = 'THEFLAGGINGNOTE';

/** The kind of file a name asks for: org, ics, html, ps, pdf or text. */
export function kindOfFile(name) {
  const ext = /\.([^./]+)$/.exec(name)?.[1].toLowerCase();
  if (ext === 'htm') return 'html';
  return ['org', 'ics', 'html', 'ps', 'pdf'].includes(ext) ? ext : 'text';
}

const entriesOf = (view) => (view.days ? view.days.flatMap((d) => d.entries) : view.entries);

/** The view as plain text. A view of several blocks has its own text, and so has the agenda; a list is its title and its lines. */
export function viewText(view, kind, prefix) {
  if (view.text !== undefined) return view.text;
  return [view.title, ...view.entries.map((e) => entryText(e, kind, prefix))].map((l) => `${l}\n`).join('');
}

/** Each entry of the view once, in the order it first shows, as a heading of level 1 with the text under it and without the headings below it. */
export function viewOrg(files, view) {
  const seen = new Set();
  let out = '';
  for (const e of entriesOf(view)) {
    if (!(e.file >= 0) || seen.has(`${e.file}:${e.line}`)) continue;
    seen.add(`${e.file}:${e.line}`);
    const h = analyze(files[e.file].text).heads.find((x) => x.line === e.line);
    if (!h) continue;
    let own = files[e.file].text.split('\n').slice(h.line, h.bodyEnd).join('\n').replace(/\n*$/, '\n');
    for (let level = h.level; level > 1; level = analyze(own).heads[0].level) own = changeLevel(own, 0, -1, false).text;
    out += own;
  }
  return out;
}

/** The entries of the view as a calendar: every TODO entry is a task, done or not, and every timestamp an event. */
export const viewIcs = (files, view, opts = {}) => exportIcs(`#+CATEGORY: ???\n${viewOrg(files, view)}`, { ...opts, includeTodo: 'all', name: 'OrgMode' }); // the entries come from several files, so their category is ???, as Emacs writes it

/**
 * What goes to the file `name`. `kind` is the kind of list the lines are laid out as; `settings` the variables that count for a file (writeSettings), `date` the time a page says it was made.
 * `lost` counts the characters that the fonts of a printed page do not have.
 */
export function viewFile(name, { files, view, kind, prefix, ics, settings = writeSettings(), date = '' }) {
  const as = kindOfFile(name);
  if (as === 'org') return { as, text: viewOrg(files, view) };
  if (as === 'ics') return { as, text: viewIcs(files, view, ics) };
  const texts = settings['org-agenda-add-entry-text-maxlines'];
  if (as === 'text' && !texts) return { as, text: viewText(view, kind, prefix) };
  const lines = viewLines(files, view, kind, prefix, texts);
  if (as === 'text') return { as, text: linesText(lines) };
  const short = name.replace(/^.*[/:]/, '');
  if (as === 'html') return { as, text: linesHtml(lines, { title: view.title || short, settings }) };
  const doc = layOut(lines, { name: short, date, settings });
  return { as, lost: doc.lost, text: (as === 'ps' ? pagesPs : pagesPdf)(doc, { name: short, date }) };
}

/** The entry at `line` without its FLAGGED tag and flagging note. `tagged(text, line, tags)` sets the tags of a heading. */
export function unflag(text, line, tagged) {
  const h = analyze(text).heads.find((x) => x.line === line);
  const out = h.tags.includes('FLAGGED') ? tagged(text, line, h.tags.filter((t) => t !== 'FLAGGED')).text : text;
  return deleteProperty(out, line, FLAG_NOTE)?.text ?? out;
}
