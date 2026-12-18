// A server that is sent a password must be reached over https; a server on this device (localhost, 127.0.0.1, [::1]) may use http.

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

/** True when the address is https, or http to this device. */
export function isSecureUrl(url) {
  let u;
  try { u = new URL(url); } catch { return false; }
  return u.protocol === 'https:' || (u.protocol === 'http:' && LOOPBACK.has(u.hostname));
}

/** Throws unless the address is secure; `label` names the field in the message. */
export function requireSecureUrl(url, label) {
  if (!isSecureUrl(url)) throw new Error(`${label} must start with https://`);
}
