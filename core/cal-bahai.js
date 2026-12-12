// The Bahá’í calendar in its fixed (Western) form: the year begins on 21 March; nineteen months of nineteen days, with the four or five
// days of Ayyám-i-Há before the last month. Emacs 30.1 shows these dates and holidays (conformance round 165).
import { fixedOf, gregorianOf } from './cal-hebrew.js';

const NAMES = ['Bahá', 'Jalál', 'Jamál', '‘Aẓamat', 'Núr', 'Raḥmat', 'Kalimát', 'Kamál', 'Asmá’', '‘Izzat', 'Mas͟híyyat', '‘Ilm', 'Qudrat', 'Qawl', 'Masá’il', 'S͟haraf', 'Sulṭán', 'Mulk', '‘Alá’'];
const AYYAM = 'Ayyám-i-Há';
const leapGregorian = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** The Bahá’í date { y, m, d } (m 0 for Ayyám-i-Há, 1 to 19 for the months) of an R.D. day. */
export function bahaiOf(n) {
  const [gm, gd, gy] = gregorianOf(n);
  const start = (yy) => fixedOf(yy, 3, 21);
  const g = n >= start(gy) ? gy : gy - 1; // the Gregorian year the Bahá’í year began in
  const day = n - start(g); // 0 on Naw-Ruz
  const ayyam = leapGregorian(g + 1) ? 5 : 4;
  void gm; void gd;
  const y = g - 1844 + 1;
  if (day < 18 * 19) return { y, m: Math.floor(day / 19) + 1, d: (day % 19) + 1 };
  if (day < 18 * 19 + ayyam) return { y, m: 0, d: day - 18 * 19 + 1 };
  return { y, m: 19, d: day - 18 * 19 - ayyam + 1 };
}
export const monthName = (m) => (m === 0 ? AYYAM : NAMES[m - 1]);
export const dateString = (n) => { const b = bahaiOf(n); return `Bahá’í date: ${monthName(b.m)} ${b.d}, ${b.y}`; };

const ORDINALS = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth'];

/** The holidays of the Gregorian year as [fixed day, name]; `all` adds every day of Ridvan and the two days of remembrance. */
export function holidays(gy, all) {
  const out = [];
  const at = (m, d, name) => out.push([fixedOf(gy, m, d), name]);
  at(3, 21, `Bahá’í New Year (Naw-Ruz) ${gy - 1844 + 1}`);
  for (let i = 1; i <= 12; i++) if (all || i === 1 || i === 9 || i === 12) at(4, 20 + i, `${ORDINALS[i - 1]} Day of Ridvan`);
  at(5, 23, 'Declaration of the Báb');
  at(5, 29, 'Ascension of Bahá’u’lláh');
  at(7, 9, 'Martyrdom of the Báb');
  at(10, 20, 'Birth of the Báb');
  at(11, 12, 'Birth of Bahá’u’lláh');
  if (all) { at(11, 26, 'Day of the Covenant'); at(11, 28, 'Ascension of `Abdu’l-Bahá'); }
  return out.sort((a, b) => a[0] - b[0]);
}
