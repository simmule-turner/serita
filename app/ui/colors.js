// The colors a person has set for the Light and Dark themes: which colors can be set, how a saved set reads, and the style that applies it.
// The defaults are the ones in app.css; nothing is stored for a color left at its default.

/**
 * The colors by what they are for: { title, rows, more }, each row { name, label, about, paint }. `about` is an example of what has the color, and `paint` is false for one
 * that lies behind text, whose name is then not written in it. `more` holds the ones few people change. By name within each group.
 */
export const COLOR_GROUPS = [
  { title: 'Document', rows: [
    { name: '--bg', label: 'Background', about: 'The page', paint: false },
    { name: '--date', label: 'Date', about: '<2027-01-08 Fri>' },
    { name: '--done', label: 'Done', about: 'DONE' },
    { name: '--heading', label: 'Heading', about: 'Every level, in the Document view' },
    { name: '--link', label: 'Link', about: 'the booking page' },
    { name: '--tag', label: 'Tag', about: ':travel:' },
    { name: '--fg', label: 'Text', about: 'What has no color of its own' },
    { name: '--todo', label: 'To do', about: 'TODO, and priorities' },
  ], more: [] },
  { title: 'App', rows: [
    { name: '--accent', label: 'Buttons and selection', about: 'The current tab, Save, ticked boxes' },
    { name: '--danger', label: 'Error', about: 'A message that something failed' },
    { name: '--hit', label: 'Search match', about: 'The match a search shows, in the Document view', paint: false },
    { name: '--muted', label: 'Side text', about: 'Descriptions such as this one' },
  ], more: [
    { name: '--bar', label: 'Bars', about: 'Behind the tabs and tools', paint: false },
    { name: '--accent-fg', label: 'Button text', about: 'The word on Save', paint: false },
    { name: '--line', label: 'Lines', about: 'Between rows, around buttons', paint: false },
    { name: '--ml', label: 'Mode line', about: 'Behind the line with the file name', paint: false },
    { name: '--ml-fg', label: 'Mode line text', about: 'The file name, the mode, the clock', paint: false },
    { name: '--panel', label: 'Panels', about: 'Behind a sheet such as this one', paint: false },
  ] },
  { title: 'Headings and code', rows: [
    { name: '--block', label: 'Block background', about: 'Behind the code', paint: false },
    { name: '--fl-comment', label: 'Comment', about: ';; a comment, #+ lines, heading 4' },
    { name: '--fl-function', label: 'Function name', about: 'my-count in (defun …), heading 1' },
    { name: '--fl-keyword', label: 'Keyword', about: 'defun, let, if, SCHEDULED:, heading 3' },
    { name: '--fl-string', label: 'String', about: '"some text", heading 8' },
  ], more: [
    { name: '--fl-builtin', label: 'Built-in', about: ':test, heading 7' },
    { name: '--fl-constant', label: 'Constant', about: "'feature in (require …), heading 6" },
    { name: '--fl-type', label: 'Type', about: '&optional, heading 5' },
    { name: '--fl-variable', label: 'Variable', about: 'my-list in (defvar …), heading 2' },
    { name: '--fl-warning', label: 'Warning', about: 'error, warn' },
  ] },
  { title: 'Emacs view', rows: [
    { name: '--ev-date', label: 'Date', about: '<2027-01-08 Fri>, [fn:1]' },
    { name: '--ev-done', label: 'Done', about: 'DONE, [2/2]' },
    { name: '--ev-hdone', label: 'Done heading', about: 'The text of a heading that is done' },
    { name: '--ev-drawer', label: 'Drawer and table', about: ':PROPERTIES:, | a | b |' },
    { name: '--ev-gray', label: 'Gray text', about: '=verbatim=, ~code~, text in a block' },
    { name: '--ev-link', label: 'Link', about: 'the booking page' },
    { name: '--ev-title', label: 'Title', about: 'What follows #+TITLE:' },
    { name: '--ev-todo', label: 'To do', about: 'TODO, [1/2]' },
  ], more: [] },
];
const COLORS = COLOR_GROUPS.flatMap((g) => [...g.rows, ...g.more]).map((r) => r.name);
export const COLOR_NAMES = COLORS;

const HEX = /^#[0-9a-f]{6}$/i;
export const isHex = (s) => HEX.test(s);

/** The saved colors of a theme: the JSON in the setting, keeping only known variables with a six-digit hex value. */
export function savedColors(text) {
  let o = {};
  try { o = JSON.parse(text || '{}'); } catch { return {}; }
  const out = {};
  for (const name of COLORS) if (typeof o[name] === 'string' && isHex(o[name])) out[name] = o[name].toLowerCase();
  return out;
}

/** The style text for the two saved sets. */
export function colorStyle(light, dark) {
  const block = (sel, set) => (Object.keys(set).length ? `${sel} { ${Object.entries(set).map(([k, v]) => `${k}: ${v}`).join('; ')}; }\n` : '');
  return block(':root', light) + block(':root[data-theme="dark"]', dark);
}

/** The default of a color in a theme, read from app.css (the user's own style sheet is skipped). */
export function defaultColor(mode, name) {
  for (const sheet of document.styleSheets) {
    if (sheet.ownerNode?.id === 'user-colors') continue;
    for (const rule of sheet.cssRules) if (rule.selectorText === (mode === 'dark' ? ':root[data-theme="dark"]' : ':root')) { const v = rule.style.getPropertyValue(name).trim(); if (v) return v; }
  }
  return '#000000';
}
