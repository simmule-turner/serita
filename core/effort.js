// Effort values, as Org reads them: H:MM (or H:MM:SS), a bare number, or numbers with units (2h, 30min, 1d 3h; units min, h, d, w, m, y).

const NUM = '\\d+(?:\\.\\d*)?';
const UNIT = '(?:min|[dhmwy])';
const CLOCK = /^[ \t]*(\d+):(\d\d)(?::(\d\d))?[ \t]*$/;
const PAIRS = `(?:[ \\t]*${NUM}[ \\t]*${UNIT})+`;
const UNITS = new RegExp(`^(${PAIRS})[ \\t]*$`);
const UNITS_CLOCK = new RegExp(`^(${PAIRS})[ \\t]*(\\d+):(\\d\\d)(?::(\\d\\d))?[ \\t]*$`);
const BARE = new RegExp(`^[ \\t]*(${NUM})[ \\t]*$`);

/** @param {string} s */
export const isEffort = (s) => effortMinutes(s) !== null && !/^[ \t]*$/.test(s);

const PER = { min: 1, h: 60, d: 1440, w: 10080, m: 43200, y: 525960 };

/** The minutes in an effort value (org-duration-to-minutes): H:MM, a bare number of minutes, or numbers with units (optionally followed by H:MM). Null when it is not one. */
export function effortMinutes(s) {
  if (s === undefined || s === null) return null;
  const v = String(s);
  if (v.trim() === '') return 0; // as org-duration-to-minutes
  let m = CLOCK.exec(v);
  if (m) return Number(m[1]) * 60 + Number(m[2]) + Number(m[3] ?? 0) / 60;
  m = BARE.exec(v);
  if (m) return Number(m[1]);
  m = UNITS_CLOCK.exec(v);
  const pairs = m ? m[1] : UNITS.exec(v)?.[1];
  if (pairs === undefined) return null;
  let total = 0;
  for (const u of pairs.matchAll(new RegExp(`(${NUM})[ \\t]*(${UNIT})`, 'g'))) total += Number(u[1]) * PER[u[2]];
  if (m) total += Number(m[2]) * 60 + Number(m[3]) + Number(m[4] ?? 0) / 60;
  return total;
}
