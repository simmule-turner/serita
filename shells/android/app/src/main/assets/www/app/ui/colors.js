// The colors a person has set for the Light and Dark themes: which colors can be set, how a saved set reads, and the style that applies it.
// The defaults are the ones in app.css; nothing is stored for a color left at its default.

/** [css variable, label], by label. */
export const COLORS = [
  ['--accent', 'Accent'], ['--accent-fg', 'Accent text'], ['--bg', 'Background'], ['--bar', 'Bars'], ['--block', 'Code blocks'],
  ['--fl-comment', 'Comment'], ['--fl-constant', 'Constant'], ['--fl-function', 'Function'], ['--fl-keyword', 'Keyword'], ['--danger', 'Errors'],
  ['--line', 'Lines'], ['--muted', 'Muted text'], ['--panel', 'Panels'], ['--hit', 'Search matches'], ['--fl-string', 'String'],
  ['--fg', 'Text'], ['--fl-type', 'Type'], ['--fl-variable', 'Variable'], ['--fl-warning', 'Warning'], ['--fl-builtin', 'Builtin'], ['--dim', 'Dimmed'],
].sort((a, b) => a[1].localeCompare(b[1]));

const HEX = /^#[0-9a-f]{6}$/i;
export const isHex = (s) => HEX.test(s);

/** The saved colors of a theme: the JSON in the setting, keeping only known variables with a six-digit hex value. */
export function savedColors(text) {
  let o = {};
  try { o = JSON.parse(text || '{}'); } catch { return {}; }
  const out = {};
  for (const [name] of COLORS) if (typeof o[name] === 'string' && isHex(o[name])) out[name] = o[name].toLowerCase();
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
