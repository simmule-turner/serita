// The theme and the person's own colors, set before the page is first drawn. This is an ordinary script, not a module: the page waits
// for it, so a dark phone never shows a light page first. app/main.js uses the same function whenever the theme or a color changes.
// `serita.look` holds what was chosen last: { theme: 'system' | 'light' | 'dark', css }.
globalThis.seritaLook = (theme, css) => {
  const root = document.documentElement;
  root.dataset.theme = theme === 'light' || theme === 'dark' ? theme : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  let el = document.getElementById('user-colors');
  if (!el) { el = document.createElement('style'); el.id = 'user-colors'; document.head.append(el); }
  if (el.textContent !== css) el.textContent = css;
};
{
  let look = {};
  try { look = JSON.parse(localStorage.getItem('serita.look') ?? '{}'); } catch { /* storage is unavailable: the system's theme */ }
  globalThis.seritaLook(look.theme, look.css ?? '');
}
