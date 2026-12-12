// The Hebrew, Islamic, Bahá’í and Chinese calendars as Emacs shows them: the holiday lists of the calendar and the diary expressions.
import * as heb from './cal-hebrew.js';
import * as isl from './cal-islamic.js';
import * as bah from './cal-bahai.js';
import * as chn from './cal-china.js';
import { sunTimes, timeString, localZone, where } from './solar.js';

const fixedOfDate = ([m, d, y]) => heb.fixedOf(y, m, d);

/** The holidays of a kind ('hebrew', 'islamic', 'bahai' or 'chinese') in a Gregorian year as [month, day, name]. `all` adds the rest of that calendar's holidays. */
export function kindHolidays(kind, gy, all) {
  const list = { hebrew: heb, islamic: isl, bahai: bah, chinese: chn }[kind].holidays(gy, all);
  return list.map(([n, name]) => { const g = heb.gregorianOf(n); return [g[0], g[1], name]; });
}

const arity = (name, min, max, got) => {
  if (got < min || got > max) throw new Error(`Wrong number of arguments: (${min} . ${max}), ${got}`);
};

/** The hebrew years since the birth date count as the anniversary of Hebrew birthdays and yahrzeits. */
function birthday(args, date, env) {
  arity('diary-hebrew-birthday', 3, 4, args.length);
  const [month, day, year] = args;
  // the arguments are the date of birth in the usual calendar, as in diary-hebrew-yahrzeit
  if (!(month >= 1 && month <= 12 && day >= 1 && day <= 31)) return null;
  const birth = heb.hebrewOf(heb.fixedOf(year, month, day));
  const entry = env && env.has('entry') ? env.get('entry') : '';
  const n = fixedOfDate(date);
  for (const [offset, evening] of [[0, false], [1, true]]) {
    const h = heb.hebrewOf(n + offset);
    const years = h.y - birth.y;
    // a birthday in the second Adar is kept in Adar of a year that has only one
    const m = birth.m === 13 && !heb.isLeap(h.y) ? 12 : birth.m;
    if (years > 0 && h.m === m && h.d === birth.d) return `${entry}'s ${ordinal(years)} Hebrew birthday${evening ? ' (evening)' : ''}`;
  }
  return null;
}

/** The day of the Hebrew year the death date is observed, by the usual rules for Heshvan 30, Kislev 30 and the two Adars. */
function yahrzeitDay(death, hy) {
  const { m, d } = death;
  if (m === 8 && d === 30 && monthLengthOf(8, hy) !== 30) return heb.fixed(hy, 9, 1) - 1;
  if (m === 9 && d === 30 && monthLengthOf(9, hy) !== 30) return heb.fixed(hy, 10, 1) - 1;
  if (m === 13) return heb.isLeap(hy) ? heb.fixed(hy, 13, d) : heb.fixed(hy, 12, d);
  if (m === 12 && d === 30 && !heb.isLeap(hy)) return heb.fixed(hy, 11, 30);
  if (m === 12 && heb.isLeap(death.y) && !heb.isLeap(hy)) return heb.fixed(hy, 12, d);
  if (m === 12 && !heb.isLeap(death.y) && heb.isLeap(hy)) return heb.fixed(hy, 13, d);
  return heb.fixed(hy, m, d);
}
const monthLengthOf = (m, y) => heb.monthLength(m, y);

const ordinal = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10 > 3 ? 0 : n % 10]}`;

/** The yahrzeit of a death (month day year, Gregorian): "Yahrzeit of <entry>: 1st anniversary" on the day, and "(evening)" on the day before. */
function yahrzeit(args, date, env) {
  arity('diary-hebrew-yahrzeit', 3, 4, args.length);
  const [month, day, year] = args;
  const death = heb.hebrewOf(heb.fixedOf(year, month, day));
  const n = fixedOfDate(date);
  const entry = env && env.has('entry') ? env.get('entry') : '';
  for (const [offset, evening] of [[0, false], [1, true]]) {
    const h = heb.hebrewOf(n + offset);
    const years = h.y - death.y;
    if (years > 0 && yahrzeitDay(death, h.y) === n + offset) return `Yahrzeit of ${entry}${evening ? ' (evening)' : ''}: ${ordinal(years)} anniversary`;
  }
  return null;
}

/** The functions a diary expression may call; each takes the evaluated arguments and the date [month, day, year]. */
export const diaryFunctions = {
  'diary-hebrew-date': (a, date) => heb.dateString(fixedOfDate(date)),
  'diary-islamic-date': (a, date) => isl.dateString(fixedOfDate(date)),
  'diary-bahai-date': (a, date) => bah.dateString(fixedOfDate(date)),
  'diary-chinese-date': (a, date) => chn.chineseDateString(fixedOfDate(date)),
  'diary-hebrew-rosh-hodesh': (a, date) => heb.roshHodesh(fixedOfDate(date)),
  'diary-hebrew-birthday': birthday,
  'diary-hebrew-yahrzeit': yahrzeit,
  'diary-chinese-anniversary': (a, date) => {
    arity('diary-chinese-anniversary', 2, 4, a.length);
    if (a.length >= 3 && a[2] !== null) throw new Error('Wrong type argument: number-or-marker-p, nil');
    const c = chn.chineseOf(fixedOfDate(date));
    return !c.leap && c.month === a[0] && c.day === a[1] ? { anniversary: 100 } : null;
  },
  // Candle lighting is eighteen minutes before sunset, and needs the place: without one Emacs fails on a Friday
  'diary-hebrew-sabbath-candles': (a, date) => {
    if (heb.weekday(fixedOfDate(date)) !== 5) return null;
    if (where.lat === null || where.lon === null) throw new Error('Wrong type argument: arrayp, nil');
    const [, set] = sunTimes({ y: date[2], m: date[0], d: date[1] }, { lat: where.lat, lon: where.lon, zone: localZone });
    return set === null ? null : `${timeString(set[0] - 0.3, set[1])} Sabbath candle lighting`;
  },
  'diary-hebrew-omer': (a, date) => heb.omer(fixedOfDate(date)),
  'diary-hebrew-parasha': (a, date) => heb.parasha(fixedOfDate(date)),
};
