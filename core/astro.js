// The moon and the sun for the Chinese calendar: new moons and the sun's longitude. New moons follow Jean Meeus, Astronomical Algorithms,
// chapter 49 (mean phase plus periodic terms); the sun's longitude is the published series of 49 periodic terms (Reingold and Dershowitz,
// Calendrical Calculations) with aberration and nutation. Times are Julian days; ΔT is the Espenak and Meeus polynomial expressions.

const rad = (d) => (d * Math.PI) / 180;
const sin = (d) => Math.sin(rad(d));
const cos = (d) => Math.cos(rad(d));
const mod = (a, b) => ((a % b) + b) % b;

/** ΔT, the difference of dynamical and universal time in seconds, for a decimal year. */
export function deltaT(y) {
  let t;
  if (y < 1900) { t = (y - 1820) / 100; return -20 + 32 * t * t; }
  if (y < 1920) { t = y - 1900; return -2.79 + 1.494119 * t - 0.0598939 * t * t + 0.0061966 * t ** 3 - 0.000197 * t ** 4; }
  if (y < 1941) { t = y - 1920; return 21.2 + 0.84493 * t - 0.0761 * t * t + 0.0020936 * t ** 3; }
  if (y < 1961) { t = y - 1950; return 29.07 + 0.407 * t - (t * t) / 233 + t ** 3 / 2547; }
  if (y < 1986) { t = y - 1975; return 45.45 + 1.067 * t - (t * t) / 260 - t ** 3 / 718; }
  if (y < 2005) { t = y - 2000; return 63.86 + 0.3345 * t - 0.060374 * t * t + 0.0017275 * t ** 3 + 0.000651814 * t ** 4 + 0.00002373599 * t ** 5; }
  if (y < 2050) { t = y - 2000; return 62.92 + 0.32217 * t + 0.005589 * t * t; }
  if (y < 2150) return -20 + 32 * ((y - 1820) / 100) ** 2 - 0.5628 * (2150 - y);
  return -20 + 32 * ((y - 1820) / 100) ** 2;
}
const yearOfJd = (jd) => 2000 + (jd - 2451545) / 365.2425;
/** The dynamical Julian day for a universal one. */
export const dynamical = (jd) => jd + deltaT(yearOfJd(jd)) / 86400;
/** The universal Julian day for a dynamical one. */
export const universal = (jde) => jde - deltaT(yearOfJd(jde)) / 86400;

export const PLANETARY = [
  [299.77, 0.107408, 0.000325], [251.88, 0.016321, 0.000165], [251.83, 26.651886, 0.000164], [349.42, 36.412478, 0.000126],
  [84.66, 18.206239, 0.00011], [141.74, 53.303771, 0.000062], [207.14, 2.453732, 0.00006], [154.84, 7.30686, 0.000056],
  [34.52, 27.261239, 0.000047], [207.19, 0.121824, 0.000042], [291.34, 1.844379, 0.00004], [161.72, 24.198154, 0.000037],
  [239.56, 25.513099, 0.000035], [331.55, 3.592518, 0.000023],
];

/** The instant (a universal Julian day) of the k-th new moon after the one of 6 January 2000. */
export function newMoon(k) {
  const T = k / 1236.85;
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  const M = 2.5534 + 29.1053567 * k - 0.0000014 * T * T - 0.00000011 * T ** 3;
  const Mp = 201.5643 + 385.81693528 * k + 0.0107582 * T * T + 0.00001238 * T ** 3 - 0.000000058 * T ** 4;
  const F = 160.7108 + 390.67050284 * k - 0.0016118 * T * T - 0.00000227 * T ** 3 + 0.000000011 * T ** 4;
  const Om = 124.7746 - 1.56375588 * k + 0.0020672 * T * T + 0.00000215 * T ** 3;
  let jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * T * T - 0.00000015 * T ** 3 + 0.00000000073 * T ** 4;
  jde += -0.4072 * sin(Mp) + 0.17241 * E * sin(M) + 0.01608 * sin(2 * Mp) + 0.01039 * sin(2 * F) + 0.00739 * E * sin(Mp - M)
    - 0.00514 * E * sin(Mp + M) + 0.00208 * E * E * sin(2 * M) - 0.00111 * sin(Mp - 2 * F) - 0.00057 * sin(Mp + 2 * F)
    + 0.00056 * E * sin(2 * Mp + M) - 0.00042 * sin(3 * Mp) + 0.00042 * E * sin(M + 2 * F) + 0.00038 * E * sin(M - 2 * F)
    - 0.00024 * E * sin(2 * Mp - M) - 0.00017 * sin(Om) - 0.00007 * sin(Mp + 2 * M) + 0.00004 * sin(2 * Mp - 2 * F)
    + 0.00004 * sin(3 * M) + 0.00003 * sin(Mp + M - 2 * F) + 0.00003 * sin(2 * Mp + 2 * F) - 0.00003 * sin(Mp + M + 2 * F)
    + 0.00003 * sin(Mp - M + 2 * F) - 0.00002 * sin(Mp - M - 2 * F) - 0.00002 * sin(3 * Mp + M) + 0.00002 * sin(4 * Mp);
  for (const [a, b, c] of PLANETARY) jde += c * sin(a + b * k - (a === 299.77 ? 0.009173 * T * T : 0));
  return universal(jde);
}

const COEFF = [403406, 195207, 119433, 112392, 3891, 2819, 1721, 660, 350, 334, 314, 268, 242, 234, 158, 132, 129, 114, 99, 93, 86, 78, 72, 68, 64, 46, 38, 37, 32, 29, 28, 27, 27, 25, 24, 21, 21, 20, 18, 17, 14, 13, 13, 13, 12, 10, 10, 10, 10];
const MULT = [0.9287892, 35999.1376958, 35999.4089666, 35998.7287385, 71998.20261, 71998.4403, 36000.35726, 71997.4812, 32964.4678, -19.441, 445267.1117, 45036.884, 3.1008, 22518.4434, -19.9739, 65928.9345, 9038.0293, 3034.7684, 33718.148, 3034.448, -2280.773, 29929.992, 31556.493, 149.588, 9037.75, 107997.405, -4444.176, 151.771, 67555.328, 31556.08, -4561.54, 107996.706, 1221.655, 62894.167, 31437.369, 14578.298, -31931.757, 34777.259, 1221.999, 62894.511, -4442.039, 107997.909, 119.066, 16859.071, -4.578, 26895.292, -39.127, 12297.536, 90073.778];
const ADD = [270.54861, 340.19128, 63.91854, 331.2622, 317.843, 86.631, 240.052, 310.26, 247.23, 260.87, 297.82, 343.14, 166.79, 81.53, 3.5, 132.75, 182.95, 162.03, 29.8, 266.4, 249.2, 157.6, 257.8, 185.1, 69.9, 8.0, 197.1, 250.4, 65.3, 162.7, 341.5, 291.6, 98.5, 146.7, 110.0, 5.2, 342.6, 230.9, 256.1, 45.3, 242.9, 115.2, 151.8, 285.3, 53.3, 126.6, 205.7, 85.9, 146.1];

/** The apparent longitude of the sun in degrees (0 to 360) at a universal Julian day. */
export function solarLongitude(jd) {
  const c = (dynamical(jd) - 2451545) / 36525;
  let s = 0;
  for (let i = 0; i < COEFF.length; i++) s += COEFF[i] * sin(MULT[i] * c + ADD[i]);
  const lambda = 282.7771834 + 36000.76953744 * c + 0.000005729577951308232 * s;
  const aberration = 0.0000974 * cos(177.63 + 35999.01848 * c) - 0.005575;
  const nutation = -0.004778 * sin(124.9 - 1934.134 * c) - 0.0003667 * sin(201.11 + 72001.5377 * c);
  return mod(lambda + aberration + nutation, 360);
}

/** The universal Julian day when the sun reaches the longitude (degrees) on or after the given Julian day. */
export function solarLongitudeAfter(target, jd) {
  const lon = solarLongitude(jd);
  let lo = jd, hi = jd + mod(target - lon, 360) * 1.0145 + 3; // the sun moves about 0.9856 degrees a day
  lo = jd + Math.max(0, mod(target - lon, 360) * 0.9 - 3);
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (mod(solarLongitude(mid) - target, 360) < 180) hi = mid; else lo = mid;
  }
  return (lo + hi) / 2;
}
