// Menu, Debug, Immediate, Startup: how the app started and what it found, as plain text to read or to paste into a report.
// It is made from what the app holds when it is asked for; nothing is recorded for it. A token or password is never in it, only whether there is one.

const yes = (v) => (v ? 'yes' : 'no');
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * @param {{
 *   version: string, shell: string | null, agent: string, worker: string | null,
 *   started: Date, readyMs: number | null, theme: string, dark: boolean, view: string, emacsKeys: boolean,
 *   capabilities: Record<string, { available: boolean, reason?: string }>,
 *   changed: string[], init: { files: { name: string }[], settings: number, at: number | null },
 *   storage: { files: number | string, github: string | null, webdav: string | null, unsent: number, online: boolean },
 *   tabs: { kept: number, opened: number, skipped: string[] },
 *   secrets: { where: string, read: string | null, moved: boolean, key: string | null, problem: string | null, saved: Record<string, boolean> },
 * }} o
 * @returns {string[]}
 */
export function startupReport(o) {
  const lines = [];
  const part = (title, rows) => { if (lines.length) lines.push(''); lines.push(title); for (const [k, v] of rows) if (v !== null && v !== undefined) lines.push(`  ${k}: ${v}`); };
  const two = (n) => String(n).padStart(2, '0');
  const stamp = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
  part('App', [
    ['version', o.shell ?? o.version],
    ['runs in', o.shell ? 'the Android app' : 'a browser'],
    ['browser', o.agent],
    ['offline copy', o.worker],
    ['started', stamp(o.started)],
    ['ready after', o.readyMs === null ? 'not ready yet' : `${(o.readyMs / 1000).toFixed(1)} s`],
    ['theme', o.theme === 'system' ? `system (${o.dark ? 'dark' : 'light'})` : o.theme],
  ]);
  part('Available', ['clipboard', 'files', 'links', 'notify'].filter((c) => o.capabilities[c]).map((c) => [c, o.capabilities[c].available ? 'yes' : `no: ${o.capabilities[c].reason ?? 'not given'}`]));
  part('Settings', [
    ['changed', o.changed.length ? `${o.changed.length} (${[...o.changed].sort().join(', ')})` : 'none'],
    ['Emacs keys', o.emacsKeys ? 'on' : 'off'],
    ['files open in', o.view],
    ['init file', o.init.files.length ? `${o.init.files.map((f) => f.name).join(', ')}: ${count(o.init.settings, 'setting')}${o.init.at ? `, read ${stamp(new Date(o.init.at))}` : ''}` : 'none'],
  ]);
  part('Storage', [
    ['app storage', typeof o.storage.files === 'number' ? count(o.storage.files, 'file') : o.storage.files],
    ['GitHub', o.storage.github ?? 'not set up'],
    ['WebDAV', o.storage.webdav ?? 'not set up'],
    ['changes not sent', o.storage.unsent],
    ['online', yes(o.storage.online)],
  ]);
  part('Tabs', [['reopened', `${o.tabs.opened} of ${o.tabs.kept}`], ['not reopened', o.tabs.skipped.length ? o.tabs.skipped.join(', ') : null]]);
  part('Tokens and passwords', [
    ['kept in', o.secrets.where],
    ['key held in', o.secrets.key],
    ['read at startup', o.secrets.read],
    ['moved from private storage at this start', o.secrets.moved ? 'yes' : null],
    ['problem', o.secrets.problem],
    ...Object.keys(o.secrets.saved).sort().map((k) => [k, o.secrets.saved[k] ? 'saved' : 'none']),
  ]);
  return lines;
}
