// Files whose names end in .gpg: read decrypted and written encrypted, so the rest of the app only sees the text.
// The passphrase is asked when the file is opened and again at every save, as Emacs does (epa-file-cache-passphrase-for-symmetric-encryption is nil);
// it stays in memory only so that reopening a file already read does not ask.
// A file Emacs or gpg wrote (binary or armored) is read; Serita writes the same message armored, which both read.

import { PgpError, decryptToText, encryptSymmetric, isArmored } from '../../core/openpgp.js';

export const isCryptName = (name) => /\.gpg$/i.test(name);

export class PassphraseCanceled extends Error {}

/**
 * @param {object} base the storage to wrap
 * @param {(o: { name: string, encrypting: boolean, retry: boolean }) => Promise<string | undefined>} ask the passphrase, or undefined when canceled
 */
export function withCrypt(base, ask) {
  const known = new Map();
  const need = async (name, encrypting, quiet) => {
    if (known.has(name)) return known.get(name);
    if (quiet) throw new PassphraseCanceled(`${name} needs its passphrase`);
    return ask({ name, encrypting, retry: false });
  };
  const nameOf = (name) => name.replace(/^.*[:/]/, '');
  return {
    ...base,
    async read(name, opts) {
      const r = await base.read(name, opts);
      if (!isCryptName(name) || !r || r.text === '') return r;
      let source = r.text;
      if (!isArmored(source)) {
        const blob = await base.readBytes?.(name);
        if (!blob) throw new PgpError(`${nameOf(name)} is a binary file and this storage reads only text; open it from WebDAV, GitHub or a file on this device`);
        source = new Uint8Array(await blob.arrayBuffer());
      }
      let pass = await need(name, false, opts?.cached);
      for (;;) {
        if (pass === undefined) throw new PassphraseCanceled('Passphrase canceled');
        try {
          const text = await decryptToText(source, pass);
          known.set(name, pass);
          return { ...r, text };
        } catch (e) {
          if (!(e instanceof PgpError) || e.message !== 'Bad passphrase') throw e;
          known.delete(name);
          pass = await ask({ name, encrypting: false, retry: true });
        }
      }
    },
    async write(name, text, opts) {
      if (!isCryptName(name)) return base.write(name, text, opts);
      const pass = await ask({ name, encrypting: true, retry: false });
      if (pass === undefined) throw new PassphraseCanceled('Passphrase canceled');
      const r = await base.write(name, await encryptSymmetric(text, pass, { textMode: false }), opts);
      if (r.ok) known.set(name, pass);
      return r;
    },
  };
}
