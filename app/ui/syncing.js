// Syncing: the agenda files mirrored into a CalDAV calendar and the contacts files into a CardDAV address book, one way.
// What goes in is the iCalendar and vCard export, with the export settings; see core/sync.js for the pieces and what is sent or deleted.

import { calendarObjects, cardObjects, plan, PREFIX } from '../../core/sync.js';
import { createCollection, DavError } from '../storage/davsync.js';

const KINDS = {
  calendar: { key: 'sync.calendar', type: 'text/calendar', label: 'Calendar', noun: 'events', objects: calendarObjects },
  contacts: { key: 'sync.contacts', type: 'text/vcard', label: 'Contacts', noun: 'contacts', objects: cardObjects },
};

/**
 * @param {{
 *   config: ReturnType<import('./config.js').createConfig>,
 *   store: { getItem(k: string): string|null, setItem(k: string, v: string): void },
 *   texts: { calendar: () => Promise<string[]>, contacts: () => Promise<string[]> },
 *   now: () => Date,
 *   fetch?: typeof fetch,
 *   log?: (line: string) => void,
 * }} o
 */
export function createSyncing({ config, store, texts, now, fetch, log }) {
  const read = (k, dflt) => { const raw = store.getItem(k); return raw === null ? dflt : JSON.parse(raw); };
  const write = (k, v) => store.setItem(k, JSON.stringify(v));

  /** The settings: the two addresses, whether the WebDAV login is used, and the login that is. */
  function settings() {
    const s = config.settings();
    const dav = { username: s['webdav.username'] ?? '', password: config.secrets()['webdav.password'] ?? '' };
    const own = s['sync.webdav'] === undefined ? !(dav.username && dav.password) : s['sync.webdav'] === 'false';
    const login = own ? { username: s['sync.username'] ?? '', password: config.secrets()['sync.password'] ?? '' } : dav;
    const days = (k, dflt) => (/^\d+$/.test(s[k] ?? '') ? Number(s[k]) : dflt);
    return { calendar: s['sync.calendar'] ?? '', contacts: s['sync.contacts'] ?? '', useWebdav: !own, login, back: days('sync.back', 30), ahead: days('sync.ahead', 183) };
  }

  /** What the last sync of each did: { at, put, removed, total, error } or null. */
  const status = () => read('serita.sync.status', {});
  const remember = (kind, what) => write('serita.sync.status', { ...status(), [kind]: what });

  /** True after a refused login: automatic syncing waits until the settings change or Sync is pressed. */
  const stopped = () => read('serita.sync.stopped', false);

  async function one(kind, { rebuild = false } = {}) {
    const k = KINDS[kind];
    const s = settings();
    const url = s[kind];
    if (!url) return null;
    if (!s.login.username || !s.login.password) throw new Error('Syncing needs a user name and password');
    const col = createCollection({ url, ...s.login, ...(fetch ? { fetch } : {}), log });
    log?.(`${k.label}: syncing${rebuild ? ' (rebuild)' : ''} to ${url}`);
    const desired = (await texts[kind]()).flatMap((t) => k.objects(t));
    const onServer = await col.list();
    log?.(`${k.label}: ${desired.length} ${k.noun} to keep, ${onServer.length} on the server`);
    const p = plan(desired, rebuild ? [] : onServer, rebuild ? {} : read(`serita.sync.${kind}`, {}));
    // One object the server refuses does not stop the others; a refused login (401) or no answer at all does. A refused object stays out of the manifest, so the next sync tries it again.
    const refused = [];
    const attempt = async (name, text, act) => {
      try { await act(); return true; } catch (e) {
        if (!(e instanceof DavError) || e.status === 401) throw e;
        const label = /^(?:FN|SUMMARY):(.*)$/m.exec(text.replace(/\r?\n[ \t]/g, ''))?.[1]?.replace(/\\([,;])/g, '$1') ?? name;
        refused.push({ name, label, error: e.message });
        delete p.manifest[name];
        return false;
      }
    };
    let removed = 0;
    if (rebuild) for (const n of onServer.filter((x) => x.startsWith(PREFIX))) if (await attempt(n, '', () => col.remove(n))) removed++;
    let sent = 0;
    for (const d of p.put) if (await attempt(d.name, d.text, () => col.put(d.name, d.text, k.type))) sent++;
    for (const n of p.remove) if (await attempt(n, '', () => col.remove(n))) removed++;
    write(`serita.sync.${kind}`, p.manifest);
    const done = { at: now().toISOString(), put: sent, removed, total: desired.length, refused: refused.map(({ label, error }) => ({ label, error })) };
    remember(kind, done);
    log?.(`${k.label}: sent ${sent}, deleted ${removed}${refused.length ? `, refused ${refused.length}` : ''}`);
    return done;
  }

  /** Syncs what is set up. `only` is 'calendar' or 'contacts'; `rebuild` deletes our objects first and sends every one again. */
  async function sync({ only = null, rebuild = false } = {}) {
    const out = {};
    for (const kind of Object.keys(KINDS)) {
      if (only && only !== kind) continue;
      try { out[kind] = await one(kind, { rebuild }); if (out[kind]) write('serita.sync.stopped', false); } catch (e) {
        out[kind] = { error: e.message };
        log?.(`${KINDS[kind].label}: ${e.stack?.split('\n')[0] ?? e.message}`);
        remember(kind, { at: now().toISOString(), error: e.message });
        if (e.status === 401) write('serita.sync.stopped', true);
      }
    }
    return out;
  }

  /** A line for the sheet: "19:41, 212 events", "19:41, Server 400: Bad Request", "not synced yet" or "off". The time is that of the last try, good or bad. */
  function line(kind) {
    const w = status()[kind];
    if (!settings()[kind]) return 'no address yet';
    if (!w) return 'not synced yet';
    const d = new Date(w.at);
    const at = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    if (w.error) return `${at}, ${w.error}`;
    const bad = w.refused ?? [];
    if (!bad.length) return `${at}, ${w.total} ${KINDS[kind].noun}`;
    const names = bad.slice(0, 3).map((x) => x.label).join(', ') + (bad.length > 3 ? ` and ${bad.length - 3} more` : '');
    return `${at}, ${w.total - bad.length} ${KINDS[kind].noun}, ${bad.length} refused: ${names} (${bad[0].error})`;
  }

  return { settings, sync, line, stopped, KINDS, resume: () => write('serita.sync.stopped', false) };
}
