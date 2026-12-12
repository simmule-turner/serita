// The Chinese calendar: months begin on the day of the new moon and the year on the second new moon after the winter solstice (the third
// when a leap month precedes). Written from the published rules (Reingold and Dershowitz, Calendrical Calculations) and checked against the
// dates and holidays Emacs 30.1 listed (conformance round 165). Days are R.D. numbers (see cal-hebrew.js); moments are Julian days.
import { newMoon, solarLongitude, solarLongitudeAfter } from './astro.js';
import { fixedOf } from './cal-hebrew.js';

const RD_TO_JD = 1721424.5;
const SYNODIC = 29.530588853;
const EPOCH = fixedOf(-2636, 2, 15); // the first day of the first year of the calendar (R.D. -963099)

/** Hours the standard time of China is ahead of universal time: local mean time of Beijing before 1929, then 8. */
const zoneOf = (day) => (day < fixedOf(1929, 1, 1) ? 1397 / 180 : 8) / 24;
const yearOf = (day) => new Date((day - 719163) * 86400000).getUTCFullYear();

/** Midnight at the start of the day in China, as a universal Julian day. */
const midnight = (day) => day + RD_TO_JD - zoneOf(day);

const cache = new Map();
const memo = (key, f) => { if (!cache.has(key)) { if (cache.size > 4000) cache.clear(); cache.set(key, f()); } return cache.get(key); };

/** The day (in China) of the k-th new moon. */
const moonDay = (k) => memo(`m${k}`, () => { const jd = newMoon(k); const z = zoneOf(Math.floor(jd - RD_TO_JD)); return Math.floor(jd - RD_TO_JD + z); });

/** The index of the first new moon on or after the day. */
function kOnOrAfter(day) {
  let k = Math.floor((day - 730120 - 5) / SYNODIC) - 2;
  while (moonDay(k) < day) k++;
  return k;
}
export const newMoonOnOrAfter = (day) => moonDay(kOnOrAfter(day));
export const newMoonBefore = (day) => moonDay(kOnOrAfter(day) - 1);

/** The number of the major solar term (1 to 12) current at the start of the day. */
const majorTerm = (day) => { const n = (2 + Math.floor(solarLongitude(midnight(day)) / 30)) % 12; return n === 0 ? 12 : n; };
const noMajorTerm = (day) => memo(`n${day}`, () => majorTerm(day) === majorTerm(newMoonOnOrAfter(day + 1)));

/** The day the sun reaches the longitude, on or after the day. */
const termDay = (lon, day) => { const jd = solarLongitudeAfter(lon, midnight(day) - 1); return Math.floor(jd - RD_TO_JD + zoneOf(day)); };

/** The day of the winter solstice on or before the day. */
function solsticeOnOrBefore(day) {
  return memo(`w${day}`, () => {
    const y = yearOf(day);
    let s = termDay(270, fixedOf(y, 12, 1) - 1);
    if (s > day) s = termDay(270, fixedOf(y - 1, 12, 1) - 1);
    return s;
  });
}

const priorLeapMonth = (m12, m) => m >= m12 && (noMajorTerm(m) || priorLeapMonth(m12, newMoonBefore(m)));

/** The first day of the Chinese year in which the day falls. */
function newYearOnOrBefore(day) {
  return memo(`y${day}`, () => {
    const s1 = solsticeOnOrBefore(day);
    const s2 = solsticeOnOrBefore(s1 + 370);
    const next11 = newMoonBefore(s2 + 1);
    const m12 = newMoonOnOrAfter(s1 + 1);
    const m13 = newMoonOnOrAfter(m12 + 1);
    const leapYear = Math.round((next11 - m12) / SYNODIC) === 12;
    const ny = leapYear && (noMajorTerm(m12) || noMajorTerm(m13)) ? newMoonOnOrAfter(m13 + 1) : m13;
    return day >= ny ? ny : newYearOnOrBefore(day - 180);
  });
}

/** The Chinese date of a day: { cycle, year (1 to 60), month (1 to 12), leap, day }. */
export function chineseOf(day) {
  return memo(`c${day}`, () => {
    const s1 = solsticeOnOrBefore(day);
    const s2 = solsticeOnOrBefore(s1 + 370);
    const m12 = newMoonOnOrAfter(s1 + 1);
    const next11 = newMoonBefore(s2 + 1);
    const m = newMoonBefore(day + 1);
    const leapYear = Math.round((next11 - m12) / SYNODIC) === 12;
    let month = Math.round((m - m12) / SYNODIC);
    if (leapYear && priorLeapMonth(m12, m)) month -= 1;
    month = ((month - 1 + 12) % 12) + 1;
    const leap = leapYear && noMajorTerm(m) && !priorLeapMonth(m12, newMoonBefore(m));
    const elapsed = Math.floor(1.5 - month / 12 + (day - EPOCH) / 365.242189);
    return { cycle: 1 + Math.floor((elapsed - 1) / 60), year: ((elapsed - 1) % 60) + 1, month, leap, day: day - m + 1 };
  });
}

const STEMS = ['Jia', 'Yi', 'Bing', 'Ding', 'Wu', 'Ji', 'Geng', 'Xin', 'Ren', 'Gui'];
const BRANCHES = ['Zi', 'Chou', 'Yin', 'Mao', 'Chen', 'Si', 'Wu', 'Wei', 'Shen', 'You', 'Xu', 'Hai'];
/** The name of the nth (1 to 60) item of the sexagesimal cycle, such as Jia-Zi. */
export const stemBranch = (n) => `${STEMS[(((n - 1) % 10) + 10) % 10]}-${BRANCHES[(((n - 1) % 12) + 12) % 12]}`;

/** The text diary-chinese-date shows. In a year with a leap month, the ordinary month of the same number says "first" and the leap month "second" and has no name. */
export function chineseDateString(day) {
  const c = chineseOf(day);
  const yearNo = (c.cycle - 1) * 60 + c.year;
  const monthName = stemBranch((((12 * yearNo + c.month - 10) % 60) + 60) % 60 || 60);
  const dayName = stemBranch(((day + 14) % 60 + 60) % 60 + 1);
  const start = day - c.day + 1;
  const next = chineseOf(newMoonOnOrAfter(start + 1));
  const month = c.leap ? `second month ${c.month}` : `${next.leap && next.month === c.month ? 'first month' : 'month'} ${c.month} (${monthName})`;
  return `Chinese date: Cycle ${c.cycle}, year ${c.year} (${stemBranch(c.year)}), ${month}, day ${c.day} (${dayName})`;
}

/** The first day of the Chinese new year that begins in the Gregorian year. */
export const newYearOf = (gy) => newYearOnOrBefore(fixedOf(gy, 7, 1));

/** The days of the Chinese months of the year beginning on the day: { start, month, leap }. */
function monthsFrom(ny) {
  return memo(`ms${ny}`, () => {
    const out = [];
    let start = ny;
    for (let i = 0; i < 13; i++) {
      const c = chineseOf(start);
      if (start >= newYearOnOrBefore(ny + 400)) break;
      out.push({ start, month: c.month, leap: c.leap });
      start = newMoonOnOrAfter(start + 1);
    }
    return out;
  });
}
/** The R.D. day of the ordinary (not leap) month and day in the Chinese year that begins in the Gregorian year, or null. */
export function dayOf(gy, month, day) {
  const m = monthsFrom(newYearOf(gy)).find((x) => x.month === month && !x.leap);
  return m ? m.start + day - 1 : null;
}

/** The holidays of the Gregorian year as [fixed day, name]; `all` adds the festivals. */
export function holidays(gy, all) {
  const ny = newYearOf(gy);
  const c = chineseOf(ny);
  const out = [[ny, `Chinese New Year (${stemBranch(c.year)})`]];
  if (all) {
    const at = (m, d, name) => { const x = dayOf(gy, m, d); if (x !== null) out.push([x, name]); };
    at(1, 15, 'Lantern Festival');
    out.push([Math.floor(solarLongitudeAfter(15, midnight(fixedOf(gy, 3, 30))) - RD_TO_JD + 4 / 24), 'Qingming Festival']); // the day four hours east of universal time: the oracle's lists for 2001 to 2040 fit that, and not the day in China
    at(5, 5, 'Dragon Boat Festival');
    at(7, 7, 'Double Seventh Festival');
    at(8, 15, 'Mid-Autumn Festival');
    at(9, 9, 'Double Ninth Festival');
    out.push([termDay(270, fixedOf(gy, 12, 1) - 1), 'Winter Solstice Festival']);
  }
  return out.sort((a, b) => a[0] - b[0]);
}
