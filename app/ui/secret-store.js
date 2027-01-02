// Where the tokens and passwords are kept. In a browser that is the browser's own storage for this site. Inside a native shell it is the
// phone's: the shell keeps one text, encrypted with a key its Keystore holds (on iOS in the Keychain), and this module reads it once at start, answers from
// memory and hands every change back. Nothing secret stays in the page's own storage there.

export const SECRETS_ITEM = 'serita.secrets';

/** @param {{ getItem(k: string): string|null, setItem(k: string, v: string): void }} store */
export function browserSecrets(store) {
  return {
    all: () => { const raw = store.getItem(SECRETS_ITEM); return raw === null ? {} : JSON.parse(raw); },
    set: (map) => store.setItem(SECRETS_ITEM, JSON.stringify(map)),
    stored: async () => {},
    where: () => 'browser storage',
    key: async () => null,
    read: null,
    moved: false,
    problem: null,
  };
}

/**
 * Secrets an earlier version left in the page's storage move to the shell; that copy goes only after the shell has given back what it wrote.
 * @param {{ call: (method: string, args?: object) => Promise<any>, store: { getItem(k: string): string|null, removeItem(k: string): void }, place?: string }} o  `place` is the phone's own name for it
 *   `problem` in the result is what to tell the user once the page is up, or null
 */
export async function shellSecrets({ call, store, place = 'keystore' }) {
  let map = {};
  let readable = true;
  let problem = null;
  let read = 'nothing was kept';
  let moved = false;
  let last = Promise.resolve();
  const write = async (next) => {
    const text = JSON.stringify(next);
    await call('secrets.write', { text });
    if ((await call('secrets.read')).text !== text) throw new Error('the phone did not give back what was written');
  };
  try {
    const r = await call('secrets.read');
    if (r.text !== null) { map = JSON.parse(r.text); read = 'yes'; }
    else if (r.lost) read = 'no: the key does not open it';
    if (r.lost) problem = 'The saved token and passwords can no longer be read on this phone. Enter them again in Settings';
  } catch (e) {
    read = `no: ${e.message}`;
    readable = false; // what is there is unknown, so nothing may be written over it
    problem = `The saved token and passwords could not be read: ${e.message}`;
  }
  const old = store.getItem(SECRETS_ITEM);
  if (readable && old !== null) {
    map = { ...JSON.parse(old), ...map };
    try { await write(map); store.removeItem(SECRETS_ITEM); problem = null; moved = true; } catch (e) { problem = `The token and passwords could not be moved to the phone's secure storage: ${e.message}`; }
  }
  return {
    all: () => ({ ...map }),
    set: (next) => {
      map = { ...next };
      last = readable
        ? write(map).then(() => store.removeItem(SECRETS_ITEM)).catch((e) => { throw new Error(`Not saved in the phone's secure storage: ${e.message}`); })
        : Promise.reject(new Error('Not saved: the phone\'s secure storage could not be read. Restart Serita and try again'));
      last.catch(() => {}); // stored() reports it
    },
    stored: () => last,
    /** Where they are now; private storage only while an earlier version's copy could not be moved. */
    where: () => (store.getItem(SECRETS_ITEM) === null ? place : 'private storage'),
    /** What holds the key, as the phone says: secure hardware, or software. */
    key: async () => (await call('secrets.info')).key,
    read,
    moved,
    problem,
  };
}
