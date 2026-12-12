// The Islamic calendar by its tabular (arithmetic) rules: thirty years of 354 or 355 days, the 2nd, 5th, 7th, 10th, 13th, 16th, 18th, 21st,
// 24th, 26th and 29th being long. Emacs 30.1 shows these dates (conformance round 165); the holiday names follow its lists.
import { fixedOf } from './cal-hebrew.js';

const EPOCH = 227015; // 1 Muharram of year 1 (16 July 622 in the Julian calendar)
const isLeap = (y) => (((14 + 11 * y) % 30) + 30) % 30 < 11;
export const fixed = (y, m, d) => d + 29 * (m - 1) + Math.floor(m / 2) + (y - 1) * 354 + Math.floor((3 + 11 * y) / 30) + EPOCH - 1;

/** The Islamic date { y, m, d } of an R.D. day. */
export function islamicOf(n) {
  const y = Math.floor((30 * (n - EPOCH) + 10646) / 10631);
  const prior = n - fixed(y, 1, 1);
  let month = Math.floor((11 * prior + 330) / 325);
  month = Math.min(12, month);
  return { y, m: month, d: n - fixed(y, month, 1) + 1 };
}

const NAMES = ['Muharram', 'Safar', 'Rabi I', 'Rabi II', 'Jumada I', 'Jumada II', 'Rajab', "Sha'ban", 'Ramadan', 'Shawwal', 'Dhu al-Qada', 'Dhu al-Hijjah'];
export const monthName = (m) => NAMES[m - 1];
export const dateString = (n) => { const i = islamicOf(n); return `Islamic date (until sunset): ${monthName(i.m)} ${i.d}, ${i.y}`; };

/** The holidays of the Gregorian year as [fixed day, name]; `all` adds the nights and festivals. */
export function holidays(gy, all) {
  const out = [];
  const lo = fixedOf(gy, 1, 1), hi = fixedOf(gy, 12, 31);
  const y0 = islamicOf(lo).y;
  for (let y = y0 - 1; y <= y0 + 2; y++) {
    const add = (m, d, name) => { const n = fixed(y, m, d); if (n >= lo && n <= hi) out.push([n, name]); };
    add(9, 1, 'Ramadan Begins');
    add(1, 1, `Islamic New Year ${y}`);
    if (all) {
      add(7, 26, "Shab-e-Mi'raj"); add(8, 15, "Shab-e-Bara't"); add(9, 27, 'Shab-e Qadr'); add(10, 1, 'Id-al-Fitr');
      add(12, 10, 'Id-al-Adha'); add(1, 10, 'Ashura'); add(3, 12, 'Mulad-al-Nabi');
    }
  }
  return out.sort((a, b) => a[0] - b[0]);
}
