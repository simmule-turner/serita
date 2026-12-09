// OpenPGP symmetric-key messages (RFC 4880): a passphrase-encrypted message as
// written by `gpg --symmetric` and by Emacs's EasyPG for org-crypt.  Packets:
// Symmetric-Key Encrypted Session Key (3), Sym. Encrypted Integrity Protected
// Data (18) holding a Compressed Data packet (8) holding a Literal Data packet (11).
// AES is the only cipher; WebCrypto has no CFB, so CFB is built from AES-CBC
// applied to single blocks.

const HASHES = { 2: ['SHA-1', 20], 8: ['SHA-256', 32], 9: ['SHA-384', 48], 10: ['SHA-512', 64] };
const CIPHERS = { 7: 16, 8: 24, 9: 32 };
const ZERO16 = new Uint8Array(16);
const BEGIN = '-----BEGIN PGP MESSAGE-----';
const END = '-----END PGP MESSAGE-----';
const enc = new TextEncoder();

export class PgpError extends Error {}

const subtle = () => globalThis.crypto.subtle;

function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

async function pipe(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}

// ---- ASCII armor ------------------------------------------------------

function crc24(bytes) {
  let crc = 0xb704ce;
  for (const b of bytes) {
    crc ^= b << 16;
    for (let i = 0; i < 8; i++) { crc <<= 1; if (crc & 0x1000000) crc ^= 0x1864cfb; }
  }
  return crc & 0xffffff;
}

const toB64 = (bytes) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export function armor(bytes) {
  const b64 = toB64(bytes).match(/.{1,64}/g).join('\n');
  const crc = toB64(Uint8Array.of(crc24(bytes) >> 16, (crc24(bytes) >> 8) & 255, crc24(bytes) & 255));
  return `${BEGIN}\n\n${b64}\n=${crc}\n${END}\n`;
}

export const isArmored = (text) => text.trimStart().startsWith(BEGIN);

export function dearmor(text) {
  const lines = text.replace(/\r/g, '').split('\n');
  const from = lines.findIndex((l) => l === BEGIN);
  const to = lines.findIndex((l, i) => i > from && l === END);
  if (from < 0 || to < 0) throw new PgpError('Not an OpenPGP message');
  let at = from + 1;
  while (at < to && lines[at] !== '') at++;           // armor headers end at a blank line
  const body = lines.slice(at + 1, to);
  const sum = body.length && body[body.length - 1].startsWith('=') ? body.pop() : null;
  const bytes = fromB64(body.join(''));
  if (sum) {
    const want = fromB64(sum.slice(1));
    if (want.length !== 3 || ((want[0] << 16) | (want[1] << 8) | want[2]) !== crc24(bytes)) throw new PgpError('Armor checksum mismatch');
  }
  return bytes;
}

// ---- packets ----------------------------------------------------------

function lengthBytes(n) {
  if (n < 192) return Uint8Array.of(n);
  if (n < 8384) return Uint8Array.of(((n - 192) >> 8) + 192, (n - 192) & 255);
  return Uint8Array.of(255, n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255);
}

const packet = (tag, body) => concat(Uint8Array.of(0xc0 | tag), lengthBytes(body.length), body);

// Reads one packet at `at`; partial-length and indeterminate-length bodies are joined.
function readPacket(b, at) {
  const c = b[at++];
  if (!(c & 0x80)) throw new PgpError('Not an OpenPGP packet');
  let tag; const chunks = [];
  if (c & 0x40) {
    tag = c & 0x3f;
    for (;;) {
      const o = b[at++]; let n; let partial = false;
      if (o < 192) n = o;
      else if (o < 224) n = ((o - 192) << 8) + b[at++] + 192;
      else if (o === 255) { n = ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0; at += 4; }
      else { n = 1 << (o & 31); partial = true; }
      chunks.push(b.subarray(at, at + n)); at += n;
      if (!partial) break;
    }
  } else {
    tag = (c >> 2) & 15;
    const t = c & 3;
    let n;
    if (t === 0) n = b[at++];
    else if (t === 1) { n = (b[at] << 8) | b[at + 1]; at += 2; }
    else if (t === 2) { n = ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0; at += 4; }
    else n = b.length - at;
    chunks.push(b.subarray(at, at + n)); at += n;
  }
  return { tag, body: concat(...chunks), next: at };
}

function readPackets(b) {
  const out = [];
  for (let at = 0; at < b.length;) { const p = readPacket(b, at); out.push(p); at = p.next; }
  return out;
}

// ---- string-to-key ----------------------------------------------------

const countOf = (c) => (16 + (c & 15)) << ((c >> 4) + 6);

async function deriveKey(pass, s2k, keyLen) {
  const [name, hashLen] = HASHES[s2k.hash] || [];
  if (!name) throw new PgpError(`Unsupported hash algorithm ${s2k.hash}`);
  const pw = enc.encode(pass);
  const unit = s2k.type === 0 ? pw : concat(s2k.salt, pw);
  const total = s2k.type === 3 ? Math.max(countOf(s2k.count), unit.length) : unit.length;
  const contexts = Math.ceil(keyLen / hashLen);
  // One buffer holds `contexts - 1` leading zero bytes so that each preload is a subarray.
  const buf = new Uint8Array(contexts - 1 + total);
  const base = contexts - 1;
  for (let i = 0; i < total;) { const n = Math.min(unit.length, total - i); buf.set(unit.subarray(0, n), base + i); i += n; }
  const parts = [];
  for (let i = 0; i < contexts; i++) parts.push(new Uint8Array(await subtle().digest(name, buf.subarray(base - i))));
  return concat(...parts).subarray(0, keyLen);
}

// ---- AES-CFB (full block, zero IV) from single-block AES ---------------

const blockKey = (key) => subtle().importKey('raw', key, 'AES-CBC', false, ['encrypt']);
async function encryptBlock(k, block) {
  return new Uint8Array(await subtle().encrypt({ name: 'AES-CBC', iv: ZERO16 }, k, block)).subarray(0, 16);
}

async function cfb(key, data, decrypt) {
  const k = await blockKey(key);
  const out = new Uint8Array(data.length);
  let prev = ZERO16;
  for (let i = 0; i < data.length; i += 16) {
    const ks = await encryptBlock(k, prev);
    const n = Math.min(16, data.length - i);
    for (let j = 0; j < n; j++) out[i + j] = data[i + j] ^ ks[j];
    prev = decrypt ? data.subarray(i, i + 16) : out.subarray(i, i + 16);
    if (prev.length < 16) prev = concat(prev, new Uint8Array(16 - prev.length));
  }
  return out;
}

async function sha1(bytes) { return new Uint8Array(await subtle().digest('SHA-1', bytes)); }

// ---- messages ---------------------------------------------------------

function literal(bytes, textMode, now) {
  const date = Math.floor(now / 1000);
  return packet(11, concat(Uint8Array.of(textMode ? 0x74 : 0x62, 0, date >>> 24, (date >> 16) & 255, (date >> 8) & 255, date & 255), bytes));
}

// Encrypts `text` with a passphrase.  Options: textMode (literal format `t`, line
// ends CRLF, as EasyPG writes strings), binary (raw bytes out, else armored text).
export async function encryptSymmetric(text, pass, { textMode = true, binary = false, now = Date.now() } = {}) {
  const salt = crypto.getRandomValues(new Uint8Array(8));
  const s2k = { type: 3, hash: 2, salt, count: 255 };
  const key = await deriveKey(pass, s2k, 32);
  const body = enc.encode(textMode ? text.replace(/\r?\n/g, '\r\n') : text);
  const zipped = packet(8, concat(Uint8Array.of(1), await pipe(literal(body, textMode, now), new CompressionStream('deflate-raw'))));
  const prefix = crypto.getRandomValues(new Uint8Array(16));
  const plain = concat(prefix, prefix.subarray(14, 16), zipped, Uint8Array.of(0xd3, 0x14));
  const sealed = await cfb(key, concat(plain, await sha1(plain)), false);
  const skesk = concat(Uint8Array.of(0x8c, 13), Uint8Array.of(4, 9, 3, 2), salt, Uint8Array.of(255));  // old-format header, as gpg writes it
  const bytes = concat(skesk, concat(Uint8Array.of(0xd2), lengthBytes(sealed.length + 1), Uint8Array.of(1), sealed));
  return binary ? bytes : armor(bytes);
}

// Decrypts an armored string or a Uint8Array.  Returns the plaintext bytes and the
// literal packet's format (`t` text, `b` binary).
export async function decryptSymmetric(input, pass) {
  const bytes = typeof input === 'string' ? dearmor(input) : input;
  const packets = readPackets(bytes);
  const sk = packets.find((p) => p.tag === 3);
  const seip = packets.find((p) => p.tag === 18);
  if (!sk || !seip) throw new PgpError('No passphrase-encrypted data in message');
  const [ver, cipher, type, hash] = sk.body;
  if (ver !== 4) throw new PgpError(`Unsupported session key version ${ver}`);
  if (!CIPHERS[cipher]) throw new PgpError(`Unsupported cipher algorithm ${cipher}`);
  if (type !== 0 && type !== 1 && type !== 3) throw new PgpError(`Unsupported string-to-key ${type}`);
  const salt = type === 0 ? new Uint8Array(0) : sk.body.subarray(4, 12);
  const used = 4 + salt.length + (type === 3 ? 1 : 0);
  if (sk.body.length !== used) throw new PgpError('Session key packets with an encrypted key are not supported');
  const key = await deriveKey(pass, { type, hash, salt, count: sk.body[used - 1] }, CIPHERS[cipher]);
  if (seip.body[0] !== 1) throw new PgpError('Unsupported encrypted data version');
  const plain = await cfb(key, seip.body.subarray(1), true);
  if (plain[14] !== plain[16] || plain[15] !== plain[17]) throw new PgpError('Bad passphrase');
  const mdc = plain.subarray(plain.length - 22);
  const want = await sha1(plain.subarray(0, plain.length - 20));
  if (mdc[0] !== 0xd3 || mdc[1] !== 0x14 || mdc.subarray(2).some((b, i) => b !== want[i])) throw new PgpError('Message integrity check failed');
  let inner = readPackets(plain.subarray(18, plain.length - 22));
  if (inner[0]?.tag === 8) {
    const { body } = inner[0];
    const algo = body[0];
    if (algo === 0) inner = readPackets(body.subarray(1));
    else if (algo === 1 || algo === 2) inner = readPackets(await pipe(body.subarray(1), new DecompressionStream(algo === 1 ? 'deflate-raw' : 'deflate')));
    else throw new PgpError(`Unsupported compression algorithm ${algo}`);
  }
  const lit = inner.find((p) => p.tag === 11);
  if (!lit) throw new PgpError('No literal data in message');
  const format = String.fromCharCode(lit.body[0]);
  const data = lit.body.subarray(6 + lit.body[1]);
  return { bytes: data, format };
}

// Text of a decrypted message: text-mode data has CRLF line ends turned into LF.
export async function decryptToText(input, pass) {
  const { bytes, format } = await decryptSymmetric(input, pass);
  const s = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  return format === 't' ? s.replace(/\r\n/g, '\n') : s;
}
