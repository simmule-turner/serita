// Storage names: "provider:path". A bare path means local app storage; device is a file picked on the device.

/** Providers the app knows. A prefix that is not in this list is part of a local path. */
export const PROVIDERS = Object.freeze(['local', 'device', 'github', 'webdav']);

/**
 * @param {string} name
 * @returns {{ provider: string, path: string }}
 */
/** One-letter prefixes for the providers, as written in the mode line and accepted when a name is typed (g:notes.org is github:notes.org). */
export const LETTERS = Object.freeze({ d: 'device', g: 'github', w: 'webdav' });
export const LETTER_OF = Object.freeze({ device: 'D', github: 'G', webdav: 'W' });

/** The name with a one-letter prefix spelled out; a name with no known prefix is returned as it is. */
export function canonicalName(name) {
  const m = /^([a-z]):(.+)$/.exec(name);
  if (!m || !LETTERS[m[1]]) return name;
  return `${LETTERS[m[1]]}:${m[2]}`;
}

export function parseName(name) {
  name = canonicalName(name);
  const m = /^([a-z][a-z0-9]*):(.+)$/.exec(name);
  if (m && PROVIDERS.includes(m[1])) return { provider: m[1], path: m[2] };
  return { provider: 'local', path: name };
}

/**
 * @param {string} provider
 * @param {string} path
 * @returns {string}
 */
export function formatName(provider, path) {
  if (!PROVIDERS.includes(provider)) throw new Error(`unknown provider: ${provider}`);
  return `${provider}:${path}`;
}

/** A path with its . and .. worked out. A file can name any path, in a link or a :tangle, so one that leads out of the storage's own folder is an error. */
export function insidePath(path) {
  const out = [];
  for (const part of path.split('/')) {
    if (part === '..') { if (!out.length) throw new Error(`${path} is outside the folder this storage keeps`); out.pop(); } else if (part !== '.') out.push(part);
  }
  return out.join('/');
}
