// The contrast of the app's text colors on the backgrounds they are used on, in both themes: node tools/contrast.mjs lists those under 4.5:1.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const channel = (c) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const rgb = (hex) => { const h = hex.length === 4 ? [...hex.slice(1)].map((x) => x + x).join('') : hex.slice(1); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
const light = (hex) => { const [r, g, b] = rgb(hex).map(channel); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** The contrast ratio of two colors written #rrggbb or #rgb. */
export const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

/** The custom properties of a theme: those of :root, and for dark those of the dark rules over them. */
export function themeVars(css, theme) {
  const vars = {};
  for (const m of css.matchAll(/:root(\[data-theme="dark"\])?\s*\{([^}]*)\}/g)) if (!m[1] || theme === 'dark') for (const v of m[2].matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g)) vars[v[1]] = v[2].trim();
  const value = (n, depth = 0) => { const m = /^var\((--[\w-]+)/.exec(vars[n] ?? ''); return m && depth < 5 ? value(m[1], depth + 1) : vars[n]; };
  return Object.fromEntries(Object.keys(vars).map((n) => [n, value(n)]));
}

/** Text colors and the backgrounds each one stands on. */
const TEXT = ['--fg', '--muted', '--accent', '--danger', '--text-secondary', '--text-accent', '--text-danger'];
const ON = ['--bg', '--panel', '--bar', '--block'];
/** Every pair with its ratio: [theme, text, background, ratio]. */
export function pairs(css) {
  const out = [];
  for (const theme of ['light', 'dark']) {
    const v = themeVars(css, theme);
    const add = (a, b) => { if (/^#/.test(v[a] ?? '') && /^#/.test(v[b] ?? '')) out.push([theme, a, b, contrast(v[a], v[b])]); };
    for (const t of TEXT) for (const b of ON) add(t, b);
    add('--accent-fg', '--accent');
    for (const n of Object.keys(v).filter((x) => /^--(?:fl|ol|org|lvl|src)-/.test(x))) { add(n, '--bg'); add(n, '--block'); }
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const all = pairs(readFileSync(new URL('../app.css', import.meta.url), 'utf8'));
  const low = all.filter((p) => p[3] < 4.5);
  for (const [theme, a, b, r] of low) console.log(`${theme}: ${a} on ${b} is ${r.toFixed(2)}`);
  console.log(`${all.length} pairs, ${low.length} under 4.5:1`);
  process.exit(low.length ? 1 : 0);
}
