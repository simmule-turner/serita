// The settings of the init file that decide how lists, headings, lines and tables are edited, for the modules that have no DOM: the app gives a reader once.

let read = () => undefined;
/** Sets the reader: a function from an Emacs variable's name to the setting's text, or '' or undefined when it is not set. */
export function editSettingsFrom(get) { read = get; }
const text = (name) => String(read(name) ?? '').replace(/^'/, '');
/** A setting that is on or off; `standard` when it is not set. */
export const isOn = (name, standard = false) => { const v = text(name); return v === '' ? standard : v !== 'nil'; };
/** A whole number; `standard` when it is not set. */
export const numberOf = (name, standard) => { const v = text(name); return v === '' || !/^-?\d+$/.test(v) ? standard : Number(v); };
export const textOf = (name) => { const v = text(name); return v === 'nil' ? '' : v; };

/** The value an alist setting gives a key, as text: ((checkbox . t) (indent)) gives 't' and 'nil'. Its `default` entry stands in for a key that is missing. */
function alistValue(value, key) {
  const m = new RegExp(`\\(\\s*${key}(?:\\s+\\.\\s+([^)\\s]+))?\\s*\\)`).exec(value);
  return m ? m[1] ?? 'nil' : null;
}
/** org-M-RET-may-split-line for `headline`, `item` or `table`: t everywhere, nil nowhere, or by context. */
export function maySplit(context) {
  const v = text('org-M-RET-may-split-line');
  if (v === '' || v === 't') return true;
  if (v === 'nil') return false;
  return (alistValue(v, context) ?? alistValue(v, 'default') ?? 'nil') !== 'nil';
}
/** org-list-automatic-rules: `checkbox` and `indent` are on unless the setting turns them off. */
export function listRule(name) {
  const v = text('org-list-automatic-rules');
  if (v === '') return true;
  return (alistValue(v, name) ?? 'nil') !== 'nil';
}
/** org-list-demote-modify-bullet: the bullet an item with `bullet` takes when it is demoted, or null to keep its own. */
export function demotedBullet(bullet) {
  const kind = /\w/.test(bullet) ? (/\d/.test(bullet) ? `1${bullet.slice(-1)}` : `${/[a-z]/.test(bullet) ? 'a' : 'A'}${bullet.slice(-1)}`) : bullet;
  for (const m of text('org-list-demote-modify-bullet').matchAll(/\(\s*"([^"]+)"\s+\.\s+"([^"]+)"\s*\)/g)) if (m[1] === kind) return m[2];
  return null;
}
/** org-list-two-spaces-after-bullet-regexp: how many spaces follow a bullet, or null when it is not set. */
export function spacesAfter(bullet, regexp) {
  const v = textOf('org-list-two-spaces-after-bullet-regexp');
  if (v === '') return null;
  return regexp(v).test(bullet) ? 2 : 1;
}
/** The number of stars after promoting (-1) or demoting (1) once; org-odd-levels-only skips the even levels. */
export function levelAfter(stars, delta) {
  if (!isOn('org-odd-levels-only')) return stars + delta;
  return delta > 0 ? stars + (stars % 2 ? 2 : 1) : stars - (stars % 2 ? 2 : 1);
}
/** How many stars a level below `stars` has. */
export const levelBelow = (stars) => (stars === 0 ? 1 : stars + (isOn('org-odd-levels-only') ? 2 : 1));

/** org-adapt-indentation: 't', 'headline-data' or 'nil'. */
export const adaptation = () => { const v = text('org-adapt-indentation'); return v === 't' || v === 'headline-data' ? v : 'nil'; };
/** The indentation of the planning line and the drawers of a heading with `stars` stars. */
export const dataIndent = (stars) => (adaptation() === 'nil' ? '' : ' '.repeat(stars + 1));

/** What a bullet can be, as the inside of a regexp: org-plain-list-ordered-item-terminator and org-list-allow-alphabetical decide about 1. 1) a. a). */
export function bulletSource(stars = '[-+*]') {
  const end = text('org-plain-list-ordered-item-terminator');
  const marks = end === '46' || end === '?.' || end === '?\\.' ? '[.]' : end === '41' || end === '?)' || end === '?\\)' ? '[)]' : '[.)]';
  return `${stars}|(?:\\d+${isOn('org-list-allow-alphabetical') ? '|[A-Za-z]' : ''})${marks}`;
}
/** A regexp made from the bullets by `make`, made again only when those settings change. */
export function withBullets(make, stars) {
  let source = null;
  let re = null;
  return () => { const s = bulletSource(stars); if (s !== source) { source = s; re = make(s); } return re; };
}
/** The kinds of ordered bullets a list cycles through. */
export function orderedKinds() {
  const src = new RegExp(`^(?:${bulletSource()})$`);
  return ['1.', '1)', ...(isOn('org-list-allow-alphabetical') ? ['a.', 'A.', 'a)', 'A)'] : [])].filter((k) => src.test(k));
}
