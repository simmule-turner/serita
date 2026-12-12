// The Hebrew calendar by fixed day numbers (R.D.: day 1 is 1 January of year 1 of the Gregorian calendar). Written from the published
// arithmetic of the calendar (the molad and the four postponement rules); the names and the holiday lists follow what Emacs 30.1 showed
// (conformance round 165).

const EPOCH = -1373427; // 1 Tishri of year 1 of the Hebrew calendar

/** The R.D. number of a Gregorian date. */
export const fixedOf = (y, m, d) => Date.UTC(y, m - 1, d) / 86400000 + 719163;
/** The Gregorian [month, day, year] of an R.D. number. */
export const gregorianOf = (n) => { const t = new Date((n - 719163) * 86400000); return [t.getUTCMonth() + 1, t.getUTCDate(), t.getUTCFullYear()]; };
/** 0 for Sunday. */
export const weekday = (n) => ((n % 7) + 7) % 7;

export const isLeap = (y) => (((7 * y + 1) % 19) + 19) % 19 < 7;
export const lastMonth = (y) => (isLeap(y) ? 13 : 12);

const elapsedDays = (y) => {
  const months = Math.floor((235 * y - 234) / 19);
  const parts = 12084 + 13753 * months;
  const day = 29 * months + Math.floor(parts / 25920);
  return (3 * (day + 1)) % 7 < 3 ? day + 1 : day;
};
const correction = (y) => {
  const a = elapsedDays(y - 1), b = elapsedDays(y), c = elapsedDays(y + 1);
  return c - b === 356 ? 2 : b - a === 382 ? 1 : 0;
};
export const newYear = (y) => EPOCH + elapsedDays(y) + correction(y);
const yearLength = (y) => newYear(y + 1) - newYear(y);
const longHeshvan = (y) => yearLength(y) % 10 === 5;
const shortKislev = (y) => yearLength(y) % 10 === 3;

/** Days in month m (1 = Nisan … 7 = Tishri … 12 = Adar or Adar I, 13 = Adar II). */
export function monthLength(m, y) {
  if (m === 2 || m === 4 || m === 6 || m === 10 || m === 13) return 29;
  if (m === 12 && !isLeap(y)) return 29;
  if (m === 8 && !longHeshvan(y)) return 29;
  if (m === 9 && shortKislev(y)) return 29;
  return 30;
}

/** The R.D. number of a Hebrew date. */
export function fixed(y, m, d) {
  let n = newYear(y) + d - 1;
  if (m < 7) {
    for (let k = 7; k <= lastMonth(y); k++) n += monthLength(k, y);
    for (let k = 1; k < m; k++) n += monthLength(k, y);
  } else for (let k = 7; k < m; k++) n += monthLength(k, y);
  return n;
}

/** The Hebrew date { y, m, d } of an R.D. number. */
export function hebrewOf(n) {
  let y = Math.floor((n - EPOCH) / (35975351 / 98496)) - 1;
  while (newYear(y + 1) <= n) y++;
  let m = n < fixed(y, 1, 1) ? 7 : 1;
  while (n > fixed(y, m, monthLength(m, y))) m++;
  return { y, m, d: n - fixed(y, m, 1) + 1 };
}

const NAMES = ['Nisan', 'Iyar', 'Sivan', 'Tammuz', 'Av', 'Elul', 'Tishri', 'Heshvan', 'Kislev', 'Teveth', 'Shevat'];
export const monthName = (m, y) => (m < 12 ? NAMES[m - 1] : isLeap(y) ? (m === 12 ? 'Adar I' : 'Adar II') : 'Adar');

export const dateString = (n) => { const h = hebrewOf(n); return `Hebrew date (until sunset): ${monthName(h.m, h.y)} ${h.d}, ${h.y}`; };

const SATURDAY = 6;
/** The Saturday on or before the day. */
const saturdayOnOrBefore = (n) => n - ((weekday(n) - SATURDAY + 7) % 7);
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const ORDINAL = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];

/** Holidays of the Hebrew year beginning at Tishri: [fixed day, name, all-only]. In the order Emacs lists them when days tie. */
function yearHolidays(hy) {
  const out = [];
  const add = (n, name, onlyAll = true) => out.push([n, name, onlyAll]);
  const f = (m, d) => fixed(hy, m, d);
  const nextRH = newYear(hy + 1);
  const lastAdar = lastMonth(hy);
  // Tishri
  add(newYear(hy) - 1, `Erev Rosh HaShanah`);
  add(f(7, 1), `Rosh HaShanah ${hy}`, false);
  add(f(7, 2), 'Rosh HaShanah (second day)');
  add(weekday(f(7, 3)) === SATURDAY ? f(7, 4) : f(7, 3), 'Tzom Gedaliah');
  add(saturdayOnOrBefore(f(7, 9)), 'Shabbat Shuvah');
  add(f(7, 9), 'Erev Yom Kippur');
  add(f(7, 10), 'Yom Kippur', false);
  add(f(7, 14), 'Erev Sukkot');
  add(f(7, 15), 'Sukkot', false);
  add(f(7, 16), 'Sukkot (second day)');
  for (let i = 0; i < 4; i++) add(f(7, 17 + i), `Hol Hamoed Sukkot (${ORDINAL[i]} day)`);
  add(f(7, 21), 'Hoshanah Rabbah');
  add(f(7, 22), 'Shemini Atzeret', false);
  add(f(7, 23), 'Simchat Torah', false);
  // Kislev and Teveth
  add(f(9, 24), 'Erev Hanukkah');
  add(f(9, 25), 'Hanukkah', false);
  for (let i = 0; i < 8; i++) add(f(9, 25) + i, `Hanukkah (${ORDINAL[i]} day)`);
  add(f(10, 10), 'Tzom Teveth');
  // Shevat
  add(f(11, 15), "Tu B'Shevat");
  add([...readings(hy, false)].find(([, name]) => name === 'Beshallah')[0], 'Shabbat Shirah'); // the Sabbath of the reading Beshallah
  // Adar
  add(saturdayOnOrBefore(fixed(hy, lastAdar, 1)), 'Shabbat Shekalim');
  add(saturdayOnOrBefore(fixed(hy, lastAdar, 13)), 'Shabbat Zachor');
  const adar13 = fixed(hy, lastAdar, 13);
  add(weekday(adar13) === SATURDAY ? adar13 - 2 : adar13, 'Fast of Esther');
  add(adar13, 'Erev Purim');
  add(adar13 + 1, 'Purim');
  add(weekday(adar13 + 2) === SATURDAY ? adar13 + 3 : adar13 + 2, 'Shushan Purim'); // the Sabbath is skipped
  const hodesh = saturdayOnOrBefore(f(1, 1));
  add(hodesh - 7, 'Shabbat Parah');
  add(hodesh, 'Shabbat HaHodesh');
  // Nisan
  add(saturdayOnOrBefore(f(1, 14)), 'Shabbat HaGadol');
  add(f(1, 14), 'Erev Passover');
  add(f(1, 15), 'Passover', false);
  add(f(1, 16), 'Passover (second day)');
  for (let i = 0; i < 4; i++) add(f(1, 17 + i), `Hol Hamoed Passover (${ORDINAL[i]} day)`);
  add(f(1, 21), 'Passover (seventh day)');
  add(f(1, 22), 'Passover (eighth day)');
  add(weekday(f(1, 27)) === 0 ? f(1, 27) + 1 : f(1, 27), 'Yom HaShoah'); // Sunday is moved to Monday
  // Iyar
  const iyar5 = f(2, 5);
  add(weekday(iyar5) === SATURDAY ? iyar5 - 2 : weekday(iyar5) === 5 ? iyar5 - 1 : weekday(iyar5) === 1 ? iyar5 + 1 : iyar5, "Yom HaAtzma'ut"); // Friday and Saturday go back to Thursday, Monday goes on to Tuesday
  add(f(2, 18), 'Lag BaOmer');
  add(f(2, 28), 'Yom Yerushalaim');
  // Sivan
  add(f(3, 5), 'Erev Shavuot');
  add(f(3, 6), 'Shavuot', false);
  add(f(3, 7), 'Shavuot (second day)');
  // Tammuz and Av
  add(weekday(f(4, 17)) === SATURDAY ? f(4, 18) : f(4, 17), 'Tzom Tammuz');
  const av9 = f(5, 9);
  const tisha = weekday(av9) === SATURDAY ? av9 + 1 : av9;
  const hazon = saturdayOnOrBefore(av9);
  add(hazon, 'Shabbat Hazon');
  add(tisha, "Tisha B'Av");
  add(hazon + 7, 'Shabbat Nahamu');
  // Elul
  add(saturdayOnOrBefore(nextRH - 4), 'Selichot (night)');
  return out;
}


/** The holidays of the Gregorian year as [fixed day, name]; `all` adds the rest of the festivals, fasts and special Sabbaths. */
export function holidays(gy, all) {
  const lo = fixedOf(gy, 1, 1), hi = fixedOf(gy, 12, 31);
  const out = [];
  // "Tal Umatar" begins 60 days after the autumn equinox of the Julian calendar: the evening of 4 December, a day later in the year before a leap year of that calendar (every fourth year, 2100 included) and a day more for each century skipped since 2000
  if (all) out.push([fixedOf(gy, 12, 4 + Math.floor(gy / 100) - Math.floor(gy / 400) - 15 + ((gy + 1) % 4 === 0 ? 1 : 0)), '"Tal Umatar" (evening)']);
  // Kiddush HaHamah, the sun's blessing, comes every twenty-eight years (10,227 days) from 8 April 2009, a Wednesday
  const hamah = fixedOf(2009, 4, 8) + Math.round((lo - fixedOf(2009, 4, 8)) / 10227) * 10227;
  for (const n of [hamah - 10227, hamah, hamah + 10227]) if (all && n >= lo && n <= hi) out.push([n, 'Kiddush HaHamah']);
  for (const hy of [gy + 3760, gy + 3761]) {
    for (const [n, name, onlyAll] of yearHolidays(hy)) if ((all || !onlyAll) && n >= lo && n <= hi && !(!all && name.startsWith('Hanukkah ('))) out.push([n, name]);
  }
  // the default list shows Hanukkah once; the all list names the eight days instead
  return out.filter(([, name]) => (all ? name !== 'Hanukkah' : true)).sort((a, b) => a[0] - b[0]);
}

/** What diary-hebrew-rosh-hodesh shows for a day, or null: Rosh Hodesh itself (one or two days), its eve and the Sabbath that announces it. */
export function roshHodesh(n) {
  const h = hebrewOf(n);
  const len = monthLength(h.m, h.y);
  const comingMonth = h.m === 6 ? null : h.m === lastMonth(h.y) ? 1 : h.m + 1; // Elul is followed by Tishri, which has no Rosh Hodesh
  const coming = comingMonth && monthName(comingMonth, h.y);
  if (comingMonth && n === saturdayOnOrBefore(fixed(h.y, h.m, 29))) { // the Sabbath that announces it comes before the eve
    const first = fixed(h.y, h.m, len === 30 ? 30 : 29) + (len === 30 ? 0 : 1);
    const say = (d) => (d === n + 1 ? 'tomorrow' : DAY_NAMES[weekday(d)]);
    return `Mevarchim Rosh Hodesh ${coming} (${len === 30 ? `${say(first)}-${DAY_NAMES[weekday(first + 1)]}` : DAY_NAMES[weekday(first)]})`;
  }
  if (comingMonth && len === 30 && h.d === 30) return `Rosh Hodesh ${coming} (first day)`;
  if (h.d === 1 && h.m !== 7) {
    const before = h.m === 1 ? lastMonth(h.y) : h.m - 1; // Nisan follows Adar of the same Hebrew year
    return monthLength(before, h.y) === 30 ? `Rosh Hodesh ${monthName(h.m, h.y)} (second day)` : `Rosh Hodesh ${monthName(h.m, h.y)}`;
  }
  if (comingMonth && h.d === 29) return `Erev Rosh Hodesh ${coming}`;
  return null;
}

const SEFIROT = ['Hesed', 'Gevurah', 'Tiferet', 'Netzach', 'Hod', 'Yesod', 'Malchut'];
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
/** What diary-hebrew-omer shows (the forty-nine days from the second day of Passover), or null. */
export function omer(n) {
  const h = hebrewOf(n);
  const day = n - fixed(h.y, 1, 16) + 1;
  if (day < 1 || day > 49) return null;
  const weeks = Math.floor(day / 7), days = day % 7;
  const that = day < 7 ? '' : `, that is, ${[weeks ? plural(weeks, 'week') : '', days ? plural(days, 'day') : ''].filter(Boolean).join(' and ')}`;
  return `Day ${day}${that} of the omer (until sunset) ${SEFIROT[(day - 1) % 7]} she'be'${SEFIROT[Math.floor((day - 1) / 7)]}`;
}

const PARASHIOT = ['Bereshith', 'Noah', "Lech L'cha", 'Vayera', 'Hayei Sarah', 'Toledoth', 'Vayetze', 'Vayishlah', 'Vayeshev', 'Mikketz', 'Vayiggash', 'Vayhi',
  'Shemoth', 'Vaera', 'Bo', 'Beshallah', 'Yithro', 'Mishpatim', 'Terumah', 'Tetzavveh', 'Ki Tissa', 'Vayakhel', 'Pekudei', 'Vayikra', 'Tzav', 'Shemini',
  'Tazria', 'Metzora', 'Aharei Moth', 'Kedoshim', 'Emor', 'Behar', 'Behukkotai', 'Bemidbar', 'Naso', "Behaalot'cha", "Shelah L'cha", 'Korah', 'Hukkath',
  'Balak', 'Pinhas', 'Mattoth', 'Masei', 'Devarim', 'Vaethanan', 'Ekev', 'Reeh', 'Shofetim', 'Ki Tetze', 'Ki Tavo', 'Nitzavim', 'Vayelech', 'Haazinu'];
// The pairs of readings that are read together when the weeks run short, in the order they are taken after Pesach (Vayakhel and Pekudei, before it, by the count)
const PAIR_ORDER = [41, 26, 28, 31];

/** The pairs Israel reads together in a Hebrew year: the weeks before Pesach decide Vayakhel and Pekudei, and the weeks after it decide the rest. */
const israelPairs = new Map();
function pairsOf(hy) {
  if (israelPairs.has(hy)) return israelPairs.get(hy);
  const first = saturdayOnOrBefore(fixed(hy, 7, 22)) + 7;
  const kiTavo = saturdayOnOrBefore(newYear(hy + 1) - 1) - 7;
  const pesach = fixed(hy, 1, 15);
  let before = 0, after = 0;
  for (let n = first; n <= kiTavo; n += 7) {
    const h = hebrewOf(n);
    if (h.m === 1 && h.d >= 15 && h.d <= 21) continue;
    if (h.m === 3 && h.d === 6) continue;
    if (n < pesach) before++; else after++;
  }
  // the first reading after Pesach is Shemini or, when the year is long, a later one; take the earliest that fits
  let found = new Set();
  for (let s = 25; s <= 30; s++) {
    const joined = before === s ? 0 : before === s - 1 ? 1 : -1;
    const k = 50 - s - after;
    if (joined < 0 || k < 0 || k > PAIR_ORDER.length) continue;
    found = new Set(PAIR_ORDER.slice(0, k));
    if (joined) found.add(21);
    break;
  }
  israelPairs.set(hy, found);
  return found;
}

/** The readings of a Hebrew year as Map(Saturday -> text) for Israel and for the diaspora (a Saturday with a festival has none). */
const parashaYear = new Map();
function readings(hy, israel) {
  const key = `${hy}${israel ? 'i' : 'd'}`;
  if (parashaYear.has(key)) return parashaYear.get(key);
  const out = new Map();
  const nextRh = newYear(hy + 1);
  const festival = (n) => {
    const h = hebrewOf(n);
    return (h.m === 1 && h.d >= 15 && h.d <= (israel ? 21 : 22)) || (h.m === 3 && (h.d === 6 || (!israel && h.d === 7)));
  };
  const first = saturdayOnOrBefore(fixed(hy, 7, israel ? 22 : 23)) + 7;
  const kiTavo = saturdayOnOrBefore(nextRh - 1) - 7;
  const slots = [];
  for (let n = first; n <= kiTavo; n += 7) if (!festival(n)) slots.push(n);
  const merged = new Set(pairsOf(hy));
  if (!israel && slots.length === 50 - merged.size - 1) {
    // the diaspora is a week behind from the festival day that falls on a Saturday and catches up with one more pair
    const lateInPesach = weekday(fixed(hy, 1, 22)) === SATURDAY;
    for (const p of lateInPesach ? [...PAIR_ORDER, 38] : [38, ...PAIR_ORDER]) if (!merged.has(p)) { merged.add(p); break; }
  }
  let i = 0;
  for (const n of slots) {
    out.set(n, merged.has(i) ? `${PARASHIOT[i]}/${PARASHIOT[i + 1]}` : PARASHIOT[i]);
    i += merged.has(i) ? 2 : 1;
  }
  const rhDay = weekday(nextRh);
  const eve = saturdayOnOrBefore(nextRh - 1);
  const shuvah = saturdayOnOrBefore(fixed(hy + 1, 7, 9));
  const together = rhDay === 1 || rhDay === 2; // Monday or Tuesday: Nitzavim stands alone
  out.set(eve, together ? 'Nitzavim' : 'Nitzavim/Vayelech');
  out.set(shuvah, together ? 'Vayelech' : 'Haazinu');
  if (together) out.set(saturdayOnOrBefore(fixed(hy + 1, 7, 14)), 'Haazinu');
  parashaYear.set(key, out);
  return out;
}

/** What diary-hebrew-parasha shows for a day, or null: the reading of a Saturday, for Israel and the diaspora when they differ. */
export function parasha(n) {
  if (weekday(n) !== SATURDAY) return null;
  const y = hebrewOf(n).y;
  const look = (israel) => readings(y, israel).get(n) ?? readings(y - 1, israel).get(n) ?? null;
  const a = look(true);
  const b = look(false);
  if (a === null && b === null) return null;
  if (a === b) return `Parashat ${a}`;
  if (b === null) return `Parashat ${a} (Israel)`;
  if (a === null) return `Parashat ${b} (diaspora)`;
  return `Parashat ${b} (diaspora), ${a} (Israel)`;
}
