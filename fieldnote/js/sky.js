// Fieldnote — p. 170: "Your sky, today", from The almanac by Hal Pennington.
// Fig. 1 is the sky over a place at an instant, worked out here in the page (no network): its colour for the sun's
// altitude, the moor on the horizon, the sun's path for the day (dotted below the horizon), the sun, the moon at its
// phase and the right way up, and the bright stars where they really are. A range under it drags the day through; Now
// brings it back. Readouts beside it are set like a printed almanac. Then the almanac itself, until the spring
// equinox, with Fig. 2 (the light coming back) and a countdown to the solstice. Under calm nothing moves: it draws
// once, and again on input.
import { calm, gsap, loopWhileVisible, onScreen, once, on, clamp, lerp, rnd, scramble, scrollTo, $, $$ } from "./core.js";

// ── ASTRO START ──
// The almanac's arithmetic, done here in the page (no network): the sun after NOAA's spreadsheet formulae, the moon
// after Jean Meeus (Astronomical Algorithms, 2nd ed.: ch. 47 position, main terms; ch. 48 illumination; ch. 49 phases;
// ch. 27 solstices and equinoxes). Angles in degrees; times as epoch milliseconds (UT).
const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;
const sin = (d) => Math.sin(d * RAD);
const cos = (d) => Math.cos(d * RAD);
const tan = (d) => Math.tan(d * RAD);
const asin = (x) => Math.asin(Math.max(-1, Math.min(1, x))) * DEG;
const atan2 = (y, x) => Math.atan2(y, x) * DEG;
const norm = (d) => ((d % 360) + 360) % 360;
const wrap180 = (d) => norm(d + 180) - 180;
const DAY = 86400000;
const MIN = 60000;
const jd = (ms) => ms / DAY + 2440587.5;
const msOfJd = (j) => (j - 2440587.5) * DAY;
const DT = 69.2 / 86400; // ΔT = TT − UT in the mid-2020s, days

/** The sun's apparent coordinates and the equation of time (minutes), NOAA. */
function sunCoords(ms) {
  const T = (jd(ms) - 2451545) / 36525;
  const L0 = norm(280.46646 + T * (36000.76983 + T * 0.0003032));
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = sin(M) * (1.914602 - T * (0.004817 + 0.000014 * T)) + sin(2 * M) * (0.019993 - 0.000101 * T) + sin(3 * M) * 0.000289;
  const om = 125.04 - 1934.136 * T;
  const lambda = L0 + C - 0.00569 - 0.00478 * sin(om);
  const eps = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * cos(om);
  const dec = asin(sin(eps) * sin(lambda));
  const ra = norm(atan2(cos(eps) * sin(lambda), cos(lambda)));
  const y = tan(eps / 2) ** 2;
  const eot =
    4 * DEG * (y * sin(2 * L0) - 2 * e * sin(M) + 4 * e * y * sin(M) * cos(2 * L0) - 0.5 * y * y * sin(4 * L0) - 1.25 * e * e * sin(2 * M));
  return { dec, ra, eot };
}
/** Equatorial → horizontal. ha: local hour angle. Azimuth from north, through east. */
function horizontal(lat, dec, ha) {
  const alt = asin(sin(lat) * sin(dec) + cos(lat) * cos(dec) * cos(ha));
  const az = norm(atan2(sin(ha), cos(ha) * sin(lat) - tan(dec) * cos(lat)) + 180);
  return { alt, az };
}
/** Atmospheric refraction (NOAA), degrees to add to a geometric altitude. */
function refraction(h) {
  if (h > 85) return 0;
  const t = tan(h);
  if (h > 5) return (58.1 / t - 0.07 / t ** 3 + 0.000086 / t ** 5) / 3600;
  if (h > -0.575) return (1735 + h * (-518.2 + h * (103.4 + h * (-12.79 + h * 0.711)))) / 3600;
  return -20.774 / t / 3600;
}
/** Where the sun is (geometric altitude; `app` with refraction), for an instant and a place (east longitude +). */
function sunAt(ms, lat, lon) {
  const s = sunCoords(ms);
  const minutes = (((ms % DAY) + DAY) % DAY) / MIN;
  const ha = (minutes + s.eot + 4 * lon) / 4 - 180;
  const h = horizontal(lat, s.dec, ha);
  return { alt: h.alt, app: h.alt + refraction(h.alt), az: h.az, ha: wrap180(ha), dec: s.dec, ra: s.ra };
}
/** Greenwich mean sidereal time, degrees. */
function gmst(ms) {
  const J = jd(ms);
  const T = (J - 2451545) / 36525;
  return norm(280.46061837 + 360.98564736629 * (J - 2451545) + 0.000387933 * T * T - (T * T * T) / 38710000);
}
// Meeus table 47.A (main terms): D, M, M', F, Σl (1e-6 °), Σr (1e-3 km)
const MOON_LR = [
  [0, 0, 1, 0, 6288774, -20905355], [2, 0, -1, 0, 1274027, -3699111], [2, 0, 0, 0, 658314, -2955968],
  [0, 0, 2, 0, 213618, -569925], [0, 1, 0, 0, -185116, 48888], [0, 0, 0, 2, -114332, -3149],
  [2, 0, -2, 0, 58793, 246158], [2, -1, -1, 0, 57066, -152138], [2, 0, 1, 0, 53322, -170733],
  [2, -1, 0, 0, 45758, -204586], [0, 1, -1, 0, -40923, -129620], [1, 0, 0, 0, -34720, 108743],
  [0, 1, 1, 0, -30383, 104755], [2, 0, 0, -2, 15327, 10321], [0, 0, 1, 2, -12528, 0],
  [0, 0, 1, -2, 10980, 79661], [4, 0, -1, 0, 10675, -34782], [0, 0, 3, 0, 10034, -23210],
  [4, 0, -2, 0, 8548, -21636], [2, 1, -1, 0, -7888, 24208], [2, 1, 0, 0, -6766, 30824],
  [1, 0, -1, 0, -5163, -8379], [1, 1, 0, 0, 4987, -16675], [2, -1, 1, 0, 4036, -12831],
  [2, 0, 2, 0, 3994, -10445], [4, 0, 0, 0, 3861, -11650], [2, 0, -3, 0, 3665, 14403],
  [0, 1, -2, 0, -2689, -7003], [2, 0, -1, 2, -2602, 0], [2, -1, -2, 0, 2390, 10056],
  [1, 0, 1, 0, -2348, 6322], [2, -2, 0, 0, 2236, -9884],
];
// Meeus table 47.B (main terms): D, M, M', F, Σb (1e-6 °)
const MOON_B = [
  [0, 0, 0, 1, 5128122], [0, 0, 1, 1, 280602], [0, 0, 1, -1, 277693], [2, 0, 0, -1, 173237],
  [2, 0, -1, 1, 55413], [2, 0, -1, -1, 46271], [2, 0, 0, 1, 32573], [0, 0, 2, 1, 17198],
  [2, 0, 1, -1, 9266], [0, 0, 2, -1, 8822], [2, -1, 0, -1, 8216], [2, 0, -2, -1, 4324],
  [2, 0, 1, 1, 4200], [2, 1, 0, -1, -3359], [2, -1, -1, 1, 2463], [2, -1, 0, 1, 2211],
  [2, -1, -1, -1, 2065], [0, 1, -1, -1, -1870], [4, 0, -1, -1, 1828], [0, 1, 0, 1, -1794],
];
function moonArgs(T) {
  return {
    Lp: norm(218.3164477 + 481267.88123421 * T - 0.0015786 * T * T + T ** 3 / 538841 - T ** 4 / 65194000),
    D: norm(297.8501921 + 445267.1114034 * T - 0.0018819 * T * T + T ** 3 / 545868 - T ** 4 / 113065000),
    M: norm(357.5291092 + 35999.0502909 * T - 0.0001536 * T * T + T ** 3 / 24490000),
    Mp: norm(134.9633964 + 477198.8675055 * T + 0.0087414 * T * T + T ** 3 / 69699 - T ** 4 / 14712000),
    F: norm(93.272095 + 483202.0175233 * T - 0.0036539 * T * T - T ** 3 / 3526000 + T ** 4 / 863310000),
  };
}
/** The moon's geocentric coordinates (Meeus ch. 47, main terms: good to a few arcminutes). */
function moonCoords(ms) {
  const T = (jd(ms) + DT - 2451545) / 36525;
  const { Lp, D, M, Mp, F } = moonArgs(T);
  const A1 = norm(119.75 + 131.849 * T);
  const A2 = norm(53.09 + 479264.29 * T);
  const A3 = norm(313.45 + 481266.484 * T);
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  let sl = 0;
  let sr = 0;
  let sb = 0;
  for (const [d, m, mp, f, l, r] of MOON_LR) {
    const a = d * D + m * M + mp * Mp + f * F;
    const e = m === 0 ? 1 : Math.abs(m) === 1 ? E : E * E;
    sl += l * e * sin(a);
    sr += r * e * cos(a);
  }
  for (const [d, m, mp, f, b] of MOON_B) {
    const e = m === 0 ? 1 : Math.abs(m) === 1 ? E : E * E;
    sb += b * e * sin(d * D + m * M + mp * Mp + f * F);
  }
  sl += 3958 * sin(A1) + 1962 * sin(Lp - F) + 318 * sin(A2);
  sb += -2235 * sin(Lp) + 382 * sin(A3) + 175 * sin(A1 - F) + 175 * sin(A1 + F) + 127 * sin(Lp - Mp) - 115 * sin(Lp + Mp);
  const lambda = norm(Lp + sl / 1e6);
  const beta = sb / 1e6;
  const dist = 385000.56 + sr / 1000;
  const eps = 23.439291 - 0.0130042 * T;
  const ra = norm(atan2(sin(lambda) * cos(eps) - tan(beta) * sin(eps), cos(lambda)));
  const dec = asin(sin(beta) * cos(eps) + cos(beta) * sin(eps) * sin(lambda));
  return { ra, dec, dist, lambda, beta };
}
/** Illuminated fraction and phase angle (Meeus ch. 48, low precision). */
function moonIllum(ms) {
  const T = (jd(ms) + DT - 2451545) / 36525;
  const { D, M, Mp } = moonArgs(T);
  const i = 180 - D - 6.289 * sin(Mp) + 2.1 * sin(M) - 1.274 * sin(2 * D - Mp) - 0.658 * sin(2 * D) - 0.214 * sin(2 * Mp) - 0.11 * sin(D);
  return { k: (1 + cos(i)) / 2, waxing: D < 180 };
}
/** Where the moon is for a place (topocentric altitude), and which way its lit limb points in that sky. */
function moonAt(ms, lat, lon) {
  const m = moonCoords(ms);
  const ha = wrap180(gmst(ms) + lon - m.ra);
  const h = horizontal(lat, m.dec, ha);
  const par = asin(6378.14 / m.dist);
  const alt = h.alt - asin(sin(par) * cos(h.alt));
  const s = sunCoords(ms);
  // position angle of the bright limb (48.5) less the parallactic angle (14.1): the lit side's angle from the zenith
  const chi = atan2(cos(s.dec) * sin(s.ra - m.ra), sin(s.dec) * cos(m.dec) - cos(s.dec) * sin(m.dec) * cos(s.ra - m.ra));
  const q = atan2(sin(ha), tan(lat) * cos(m.dec) - sin(m.dec) * cos(ha));
  const il = moonIllum(ms);
  return { alt, app: alt + refraction(alt), az: h.az, dist: m.dist, limb: norm(chi - q), q, ha, k: il.k, waxing: il.waxing, ra: m.ra, dec: m.dec };
}
/** Meeus ch. 49: the instant (UT ms) of a principal phase. k integer = new; +0.25 first quarter; +0.5 full; +0.75 last. */
function moonPhaseAt(k) {
  const T = k / 1236.85;
  const jde0 = 2451550.09766 + 29.530588861 * k + 0.00015437 * T * T - 0.00000015 * T ** 3 + 0.00000000073 * T ** 4;
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  const M = 2.5534 + 29.1053567 * k - 0.0000014 * T * T - 0.00000011 * T ** 3;
  const Mp = 201.5643 + 385.81693528 * k + 0.0107582 * T * T + 0.00001238 * T ** 3 - 0.000000058 * T ** 4;
  const F = 160.7108 + 390.67050284 * k - 0.0016118 * T * T - 0.00000227 * T ** 3 + 0.000000011 * T ** 4;
  const Om = 124.7746 - 1.56375588 * k + 0.0020672 * T * T + 0.00000215 * T ** 3;
  const f = Math.round((((k % 1) + 1) % 1) * 4) % 4; // 0 new, 1 first quarter, 2 full, 3 last quarter
  let c;
  if (f === 0 || f === 2) {
    const n = f === 0;
    c =
      (n ? -0.4072 : -0.40614) * sin(Mp) + (n ? 0.17241 : 0.17302) * E * sin(M) + (n ? 0.01608 : 0.01614) * sin(2 * Mp) +
      (n ? 0.01039 : 0.01043) * sin(2 * F) + (n ? 0.00739 : 0.00734) * E * sin(Mp - M) - (n ? 0.00514 : 0.00515) * E * sin(Mp + M) +
      (n ? 0.00208 : 0.00209) * E * E * sin(2 * M) - 0.00111 * sin(Mp - 2 * F) - 0.00057 * sin(Mp + 2 * F) +
      0.00056 * E * sin(2 * Mp + M) - 0.00042 * sin(3 * Mp) + 0.00042 * E * sin(M + 2 * F) + 0.00038 * E * sin(M - 2 * F) -
      0.00024 * E * sin(2 * Mp - M) - 0.00017 * sin(Om) - 0.00007 * sin(Mp + 2 * M) + 0.00004 * sin(2 * Mp - 2 * F) +
      0.00004 * sin(3 * M) + 0.00003 * sin(Mp + M - 2 * F) + 0.00003 * sin(2 * Mp + 2 * F) - 0.00003 * sin(Mp + M + 2 * F) +
      0.00003 * sin(Mp - M + 2 * F) - 0.00002 * sin(Mp - M - 2 * F) - 0.00002 * sin(3 * Mp + M) + 0.00002 * sin(4 * Mp);
  } else {
    c =
      -0.62801 * sin(Mp) + 0.17172 * E * sin(M) - 0.01183 * E * sin(Mp + M) + 0.00862 * sin(2 * Mp) + 0.00804 * sin(2 * F) +
      0.00454 * E * sin(Mp - M) + 0.00204 * E * E * sin(2 * M) - 0.0018 * sin(Mp - 2 * F) - 0.0007 * sin(Mp + 2 * F) -
      0.0004 * sin(3 * Mp) - 0.00034 * E * sin(2 * Mp - M) + 0.00032 * E * sin(M + 2 * F) + 0.00032 * E * sin(M - 2 * F) -
      0.00028 * E * E * sin(Mp + 2 * M) + 0.00027 * E * sin(2 * Mp + M) - 0.00017 * sin(Om) - 0.00005 * sin(Mp - M - 2 * F) +
      0.00004 * sin(2 * Mp + 2 * F) - 0.00004 * sin(Mp + M + 2 * F) + 0.00004 * sin(Mp - 2 * M) + 0.00003 * sin(Mp + M - 2 * F) +
      0.00003 * sin(3 * M) + 0.00002 * sin(2 * Mp - 2 * F) + 0.00002 * sin(Mp - M + 2 * F) - 0.00002 * sin(3 * Mp + M);
    const W = 0.00306 - 0.00038 * E * cos(M) + 0.00026 * cos(Mp) - 0.00002 * cos(Mp - M) + 0.00002 * cos(Mp + M) + 0.00002 * cos(2 * F);
    c += f === 1 ? W : -W;
  }
  const A = [
    [299.77 + 0.107408 * k - 0.009173 * T * T, 325], [251.88 + 0.016321 * k, 165], [251.83 + 26.651886 * k, 164],
    [349.42 + 36.412478 * k, 126], [84.66 + 18.206239 * k, 110], [141.74 + 53.303771 * k, 62], [207.14 + 2.453732 * k, 60],
    [154.84 + 7.30686 * k, 56], [34.52 + 27.261239 * k, 47], [207.19 + 0.121824 * k, 42], [291.34 + 1.844379 * k, 40],
    [161.72 + 24.198154 * k, 37], [239.56 + 25.513099 * k, 35], [331.55 + 3.592518 * k, 23],
  ];
  let add = 0;
  for (const [a, w] of A) add += w * 1e-6 * sin(a);
  return msOfJd(jde0 + c + add - DT);
}
const PHASES = ["New moon", "First quarter", "Full moon", "Last quarter"];
/** The principal phases from `fromMs` to `toMs`: [{ t, kind: 0..3, name }]. */
function moonPhases(fromMs, toMs) {
  const years = (jd(fromMs) - 2451545) / 365.25;
  let k = Math.floor(years * 12.3685) - 1;
  const out = [];
  for (let guard = 0; guard < 400; guard++, k++) {
    for (let q = 0; q < 4; q++) {
      const t = moonPhaseAt(k + q / 4);
      if (t >= fromMs && t < toMs) out.push({ t, kind: q, name: PHASES[q] });
    }
    if (moonPhaseAt(k) > toMs) break;
  }
  return out.sort((a, b) => a.t - b.t);
}
// Meeus table 27.C: the periodic terms for the equinoxes and solstices
const SEASON_S = [
  [485, 324.96, 1934.136], [203, 337.23, 32964.467], [199, 342.08, 20.186], [182, 27.85, 445267.112],
  [156, 73.14, 45036.886], [136, 171.52, 22518.443], [77, 222.54, 65928.934], [74, 296.72, 3034.906],
  [70, 243.58, 9037.513], [58, 119.81, 33718.147], [52, 297.17, 150.678], [50, 21.02, 2281.226],
  [45, 247.54, 29929.562], [44, 325.15, 31555.956], [29, 60.93, 4443.417], [18, 155.12, 67555.328],
  [17, 288.79, 4562.452], [16, 198.04, 62894.029], [14, 199.76, 31436.921], [12, 95.39, 14577.848],
  [12, 287.11, 31931.756], [12, 320.81, 34777.259], [9, 227.73, 1222.114], [8, 15.45, 16859.074],
];
const SEASON_NAMES = ["March equinox", "June solstice", "September equinox", "December solstice"];
/** Meeus ch. 27: the instant (UT ms) of a year's equinox or solstice. which: 0 March, 1 June, 2 September, 3 December. */
function season(year, which) {
  const Y = (year - 2000) / 1000;
  const c = [
    [2451623.80984, 365242.37404, 0.05169, -0.00411, -0.00057],
    [2451716.56767, 365241.62603, 0.00325, 0.00888, -0.0003],
    [2451810.21715, 365242.01767, -0.11575, 0.00337, 0.00078],
    [2451900.05952, 365242.74049, -0.06223, -0.00823, 0.00032],
  ][which];
  const jde0 = c[0] + c[1] * Y + c[2] * Y * Y + c[3] * Y ** 3 + c[4] * Y ** 4;
  const T = (jde0 - 2451545) / 36525;
  const W = 35999.373 * T - 2.47;
  const dl = 1 + 0.0334 * cos(W) + 0.0007 * cos(2 * W);
  let S = 0;
  for (const [a, b, cc] of SEASON_S) S += a * cos(b + cc * T);
  return msOfJd(jde0 + (0.00001 * S) / dl - DT);
}

// ── time zones: a calendar day in a place is local midnight to local midnight, whatever its clocks do ──
const fmtCache = new Map();
function fmt(tz, opts) {
  const key = tz + JSON.stringify(opts);
  let f = fmtCache.get(key);
  if (!f) fmtCache.set(key, (f = new Intl.DateTimeFormat("en-GB", { timeZone: tz, ...opts })));
  return f;
}
function tzParts(ms, tz) {
  const p = {};
  const f = fmt(tz, { hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric", weekday: "long" });
  for (const { type, value } of f.formatToParts(ms)) p[type] = type === "weekday" ? value : +value;
  p.hour %= 24;
  return p;
}
/** Minutes east of UTC that a zone's clocks show at an instant. */
function tzOffset(ms, tz) {
  const p = tzParts(ms, tz);
  return (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000) / MIN;
}
function localMidnight(y, m, d, tz) {
  const guess = Date.UTC(y, m - 1, d);
  let t = guess - tzOffset(guess, tz) * MIN;
  const o2 = tzOffset(t, tz);
  t = guess - o2 * MIN;
  return t;
}
/** The local calendar day an instant falls on: { y, m, d, start, end, tz }. */
function dayOf(ms, tz) {
  const p = tzParts(ms, tz);
  return dayFor(p.year, p.month, p.day, tz);
}
function dayFor(y, m, d, tz) {
  const u = new Date(Date.UTC(y, m - 1, d));
  const n = new Date(Date.UTC(y, m - 1, d + 1));
  return {
    y: u.getUTCFullYear(), m: u.getUTCMonth() + 1, d: u.getUTCDate(), tz,
    start: localMidnight(u.getUTCFullYear(), u.getUTCMonth() + 1, u.getUTCDate(), tz),
    end: localMidnight(n.getUTCFullYear(), n.getUTCMonth() + 1, n.getUTCDate(), tz),
  };
}
const addDays = (day, n) => dayFor(day.y, day.m, day.d + n, day.tz);

// ── a day of the sun: every level the sun crosses, found by sampling and then bisecting to the second ──
const LEVELS = { rise: -0.833, civil: -6, blue: -4, golden: 6, nautical: -12, astro: -18 };
function crossingsOf(f, t0, t1, levels, step = 5 * MIN) {
  const out = [];
  let ta = t0;
  let fa = f(ta);
  const samples = [[ta, fa]];
  while (ta < t1) {
    const tb = Math.min(t1, ta + step);
    const fb = f(tb);
    samples.push([tb, fb]);
    for (const h of levels) {
      if (fa < h !== fb < h) {
        let lo = ta;
        let hi = tb;
        const up = fb >= h;
        for (let i = 0; i < 22; i++) {
          const mid = (lo + hi) / 2;
          if (f(mid) >= h === up) hi = mid;
          else lo = mid;
        }
        out.push({ t: (lo + hi) / 2, h, up });
      }
    }
    ta = tb;
    fa = fb;
  }
  return { events: out.sort((a, b) => a.t - b.t), samples };
}
function lightOf(alt) {
  if (alt >= 6) return "day";
  if (alt >= -4) return "golden";
  if (alt >= -6) return "blue";
  if (alt >= -12) return "nautical";
  if (alt >= -18) return "astro";
  return "night";
}
/** Everything the almanac says about the sun for one local day at one place. */
function sunDay(day, lat, lon) {
  const f = (t) => sunAt(t, lat, lon).alt;
  const { events, samples } = crossingsOf(f, day.start, day.end, Object.values(LEVELS));
  const at = (h, up) => events.filter((e) => e.h === h && e.up === up).map((e) => e.t);
  // solar noon: the sample nearest the top, then walk the hour angle to zero
  let best = samples[0];
  for (const s of samples) if (s[1] > best[1]) best = s;
  let noon = best[0];
  for (let i = 0; i < 3; i++) noon -= (sunAt(noon, lat, lon).ha / 360.9856) * DAY;
  const noonAlt = sunAt(noon, lat, lon).alt;
  // above the horizon: add up the time between crossings (handles midnight sun and polar night alike)
  const riseSet = events.filter((e) => e.h === LEVELS.rise);
  let above = 0;
  let from = f(day.start) >= LEVELS.rise ? day.start : null;
  for (const e of riseSet) {
    if (e.up) from = e.t;
    else if (from != null) {
      above += e.t - from;
      from = null;
    }
  }
  if (from != null) above += day.end - from;
  // the day's light, as segments (night, astro, nautical, blue, golden, day), merged where they repeat
  const cuts = [day.start, ...events.filter((e) => e.h !== LEVELS.rise).map((e) => e.t), day.end];
  const segs = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    if (cuts[i + 1] - cuts[i] < 1000) continue;
    const mid = (cuts[i] + cuts[i + 1]) / 2;
    const kind = lightOf(f(mid));
    const last = segs[segs.length - 1];
    if (last && last.kind === kind) last.end = cuts[i + 1];
    else segs.push({ kind, start: cuts[i], end: cuts[i + 1], am: mid < noon });
  }
  const rises = at(LEVELS.rise, true);
  const sets = at(LEVELS.rise, false);
  const polar = !riseSet.length ? (noonAlt > LEVELS.rise ? "day" : "night") : null;
  return {
    day, noon, noonAlt, above, polar, segs, samples,
    rise: rises[0] ?? null,
    set: sets.find((t) => !rises.length || t > rises[0]) ?? sets[0] ?? null,
    riseAz: rises.length ? sunAt(rises[0], lat, lon).az : null,
    setAz: sets.length ? sunAt(sets[sets.length - 1], lat, lon).az : null,
    dawn: at(LEVELS.civil, true)[0] ?? null,
    dusk: at(LEVELS.civil, false).pop() ?? null,
    golden: segs.filter((s) => s.kind === "golden"),
    blue: segs.filter((s) => s.kind === "blue"),
  };
}
/** Moonrise and moonset in a local day (topocentric upper limb on the horizon, with refraction). */
function moonDay(day, lat, lon) {
  const f = (t) => moonAt(t, lat, lon).alt;
  const { events } = crossingsOf(f, day.start, day.end, [LEVELS.rise], 10 * MIN);
  return { rise: events.find((e) => e.up)?.t ?? null, set: events.find((e) => !e.up)?.t ?? null, up: f(day.start) > LEVELS.rise };
}
/** The moon's phase name for an instant, by the principal phases around it (a phase owns its local calendar day). */
function moonPhaseName(ms, tz) {
  const ev = moonPhases(ms - 32 * DAY, ms + 32 * DAY);
  const today = dayOf(ms, tz);
  const own = ev.find((e) => e.t >= today.start && e.t < today.end);
  const prev = [...ev].reverse().find((e) => e.t <= ms);
  const prevNew = [...ev].reverse().find((e) => e.kind === 0 && e.t <= ms);
  const age = prevNew ? (ms - prevNew.t) / DAY : null;
  if (own) return { name: own.name, kind: own.kind, age, exact: own.t };
  const between = ["Waxing crescent", "Waxing gibbous", "Waning gibbous", "Waning crescent"];
  return { name: between[prev ? prev.kind : 0], kind: null, age };
}
// ── ASTRO END ──

// ── ALMANAC START ── (words and numbers: formatting, Hal's lines, the season's dates)
const pad2 = (n) => String(n).padStart(2, "0");
const MINUS = "−";
const NB = "\u00a0"; // a time and its zone, a day and its month, a figure and its unit: never parted at a line's end
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MON = MONTHS.map((m) => m.slice(0, 3));
const POINTS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
const compass = (az) => POINTS[Math.round(norm(az) / 22.5) % 16];
/** 14:32 in a place (rounded to the nearest minute, as an almanac does, unless it is the clock) */
function clock(ms, tz, round = true) {
  const p = tzParts(round ? ms + 30000 : ms, tz);
  return `${pad2(p.hour)}:${pad2(p.minute)}`;
}
function longDate(ms, tz) {
  const p = tzParts(ms, tz);
  return `${p.weekday} ${p.day}${NB}${MONTHS[p.month - 1]}${NB}${p.year}`;
}
function shortDate(ms, tz, weekday = false) {
  const p = tzParts(ms, tz);
  return `${weekday ? p.weekday.slice(0, 3) + " " : ""}${p.day}${NB}${MON[p.month - 1]}`;
}
function zoneName(ms, tz) {
  let z = tz;
  try {
    z = fmt(tz, { timeZoneName: "short" }).formatToParts(ms).find((x) => x.type === "timeZoneName")?.value || tz;
  } catch {}
  return z.replace(/^(GMT|UTC)-/, `$1${MINUS}`); // GMT−5, with a true minus
}
function hoursMins(ms) {
  const m = Math.round(ms / MIN);
  return `${Math.floor(m / 60)}${NB}h${NB}${pad2(m % 60)}${NB}m`;
}
/** A day's change in length, unsigned (the word beside it, longer or shorter, carries the direction): 1 m 20 s, 7 s */
function dayDelta(ms) {
  const a = Math.abs(Math.round(ms / 1000));
  const m = Math.floor(a / 60);
  return m ? `${m}${NB}m${NB}${pad2(a % 60)}${NB}s` : `${a}${NB}s`;
}
const ordinal = (n) => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;
// the compass points, as they are said (for the screen reader's sentence)
const SAID = { N: "north", S: "south", E: "east", W: "west" };
const saidPoint = (p) => p.split("").map((c) => SAID[c]).join("-");
/** A zone's own city, from its name: America/New_York, New York */
const zoneCity = (tz) => (tz.includes("/") ? tz.slice(tz.lastIndexOf("/") + 1).replace(/_/g, " ") : tz);
const degrees = (v, d = 1) => `${v < 0 && Math.abs(v) >= 0.5 * 10 ** -d ? MINUS : ""}${Math.abs(v).toFixed(d)}°`;
const coords = (lat, lon, d = 2) => `${Math.abs(lat).toFixed(d)}°${NB}${lat >= 0 ? "N" : "S"}, ${Math.abs(lon).toFixed(d)}°${NB}${lon >= 0 ? "E" : "W"}`;
/** 08:15 GMT: a time with its zone */
const zoned = (time, zone) => `${time}${NB}${zone}`;
/** 132° SE: a bearing with its point */
const bearing = (az) => `${Math.round(az)}°${NB}${compass(az)}`;
const span = (a, b, tz) => (a == null || b == null ? "—" : `${clock(a, tz)}–${clock(b, tz)}`);

/** What the light is called, and a line of Hal's for it. */
function lightWords(sun) {
  const kind = lightOf(sun.alt);
  if (kind === "night") return ["Night", "Proper dark, the kind you only get away from towns. Give your eyes twenty minutes and the sky fills up."];
  if (kind === "astro") return ["Astronomical twilight", "Dark to you, not quite dark to a telescope: the faintest stars are still waiting for it to end."];
  if (kind === "nautical") return ["Nautical twilight", "Sailors take their star sights now, while there is still a horizon to measure from."];
  if (kind === "blue") return ["Blue hour", "The colour goes out of the moor, and the sky keeps hold of it a little longer."];
  if (kind === "golden")
    return sun.alt > LEVELS.rise
      ? ["Golden hour", "The light comes in sideways, and every tussock has a shadow to call its own."]
      : ["Golden hour", "The sun is just under the moor; the sky over it hasn’t heard yet."];
  if (sun.app < 20) return ["Day, a low one", "A low sun, and the moor is all texture: every wall and wheel rut picked out."];
  if (sun.app < 45) return ["Day", "Plain daylight, the most of it there is. The best is either side of noon."];
  return ["Day, a high one", "A high sun, and a shadow shorter than you are."];
}

const SOLSTICE = 3; // Meeus' index for the December solstice
/** The season's dates for a place: the almanac list, with the facts worked out for wherever the sky is shown. */
function almanacFor(place) {
  const { lat, lon, tz } = place;
  const local = (y, m, d, h = 0, mi = 0) => dayFor(y, m, d, tz).start + (h * 60 + mi) * MIN;
  const pct = (t) => `${Math.round(moonAt(t, lat, lon).k * 100)}%`;
  const moonAlt = (t) => moonAt(t, lat, lon).alt;
  const moonCross = (t0, t1) => crossingsOf(moonAlt, t0, t1, [LEVELS.rise], 10 * MIN).events;
  const zone = (t) => zoneName(t, tz);
  const ymd = (t) => tzParts(t, tz);
  const dateOf = (t) => {
    const p = ymd(t);
    return { d: String(p.day), m: MON[p.month - 1], wd: p.weekday.slice(0, 3), iso: `${p.year}-${pad2(p.month)}-${pad2(p.day)}` };
  };
  const endOf = (t) => dayOf(t, tz).end;
  // the moon's highest between two instants, to the minute
  const highest = (t0, t1) => {
    let best = { t: t0, alt: -90 };
    for (let s = t0; s <= t1; s += 10 * MIN) {
      const a = moonAlt(s);
      if (a > best.alt) best = { t: s, alt: a };
    }
    for (let s = best.t - 10 * MIN; s <= best.t + 10 * MIN; s += MIN) {
      const a = moonAlt(s);
      if (a > best.alt) best = { t: s, alt: a };
    }
    return best;
  };
  const sol = season(2026, SOLSTICE);
  const eq = season(2027, 0);
  const solDay = sunDay(dayOf(sol, tz), lat, lon);
  const eqDay = sunDay(dayOf(eq, tz), lat, lon);
  const daylight = (sd) => (sd.polar === "night" ? "no daylight" : sd.polar === "day" ? `24${NB}h of daylight` : `${hoursMins(sd.above)} of daylight`);
  const events = [];

  // Geminids: the night of 13–14 December
  {
    const eve = local(2026, 12, 13, 18);
    const set = moonCross(local(2026, 12, 13, 12), local(2026, 12, 14, 12)).find((e) => !e.up);
    events.push({
      id: "geminids", t: eve, date: { d: "13–14", m: "Dec", wd: "Sun–Mon", iso: "2026-12-13" }, end: local(2026, 12, 14, 9),
      facts: `Moon ${pct(eve + 4 * 3600e3)}${set ? `, sets ${clock(set.t, tz)}` : ""}`,
      see: local(2026, 12, 14, 2),
    });
  }
  // the winter solstice, and Issue 14 out
  events.push({
    id: "solstice", t: sol, date: dateOf(sol), end: endOf(sol),
    facts: `Solstice ${zoned(clock(sol, tz), zone(sol))} · ${daylight(solDay)}${lat < 0 && !solDay.polar ? ", your longest day" : ""}`,
    see: solDay.polar ? local(2026, 12, 21, 12) : solDay.noon,
  });
  // Ursids, around 22 December
  {
    const night = local(2026, 12, 22, 22);
    const ev = moonCross(local(2026, 12, 22, 17), local(2026, 12, 23, 6));
    const allNight = !ev.length && moonAlt(night) > 0;
    events.push({
      id: "ursids", t: night, date: { d: "22", m: "Dec", wd: "Tue", iso: "2026-12-22" }, end: local(2026, 12, 23, 9),
      facts: `Moon ${pct(night)}${allNight ? ", up all night" : ""}`,
      see: night,
    });
  }
  // the full moons until the equinox (computed)
  const fulls = moonPhases(Date.UTC(2026, 11, 12), eq).filter((p) => p.kind === 2);
  // each on its night: the evening nearest the instant of full (a full moon rises about sunset), the moonrise that goes
  // with it, and the moon at its highest after that. The night is dated like a shower's when it runs past midnight
  // into the full moon's own date (23–24 Dec), or the moon only climbs to its highest after midnight (22–23 Jan).
  const sunAlt = (t) => sunAt(t, lat, lon).alt;
  const nearest = (list, t) => (list.length ? list.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a)).t : null);
  const fullMoons = fulls.map((f, i) => {
    const dusk = nearest(crossingsOf(sunAlt, f.t - DAY, f.t + DAY, [LEVELS.rise], 10 * MIN).events.filter((e) => !e.up), f.t);
    const eve = dusk ?? f.t;
    const rise = nearest(moonCross(eve - 8 * 3600e3, eve + 8 * 3600e3).filter((e) => e.up), eve);
    const [t0, t1] = rise != null ? [rise, rise + 15 * 3600e3] : [eve - 3 * 3600e3, eve + 14 * 3600e3];
    // at its highest: where it crosses the meridian (the hour angle going up through 0), else the highest sample
    const south = crossingsOf((t) => moonAt(t, lat, lon).ha, t0, t1, [0], 10 * MIN).events.find((e) => e.up);
    const top = south ? { t: Math.round(south.t / MIN) * MIN, alt: moonAlt(south.t) } : highest(t0, t1);
    const see = top.alt > 0 ? top.t : f.t;
    const first = dateOf(Math.min(eve, see));
    const lastT = Math.max(f.t, see);
    const last = dateOf(lastT);
    const date =
      last.iso === first.iso
        ? first
        : { d: `${first.d}–${last.d}`, m: first.m === last.m ? first.m : `${first.m}–${last.m}`, wd: `${first.wd}–${last.wd}`, iso: first.iso };
    const bits = [`Full ${zoned(clock(f.t, tz), zone(f.t))}`];
    if (rise != null) {
      const rd = dateOf(rise);
      bits.push(`rises ${clock(rise, tz)}${rd.iso === first.iso || rd.iso === last.iso ? "" : ` on the ${ordinal(+rd.d)}`}`);
    }
    if (top.alt > 0) bits.push(`${Math.round(top.alt)}° up at ${clock(see, tz)}`);
    return { id: `full-${i + 1}`, t: f.t, date, end: endOf(lastT), facts: bits.join(" · "), see };
  });
  events.push(fullMoons[0]);
  // Quadrantids: the night of 3–4 January
  {
    const morn = local(2027, 1, 4, 5);
    const rise = moonCross(local(2027, 1, 3, 18), local(2027, 1, 4, 10)).find((e) => e.up);
    events.push({
      id: "quadrantids", t: morn, date: { d: "3–4", m: "Jan", wd: "Sun–Mon", iso: "2027-01-03" }, end: local(2027, 1, 4, 9),
      facts: `Moon ${pct(morn)}${rise ? `, rises ${clock(rise.t, tz)}` : ""}`,
      see: morn,
    });
  }
  events.push(...fullMoons.slice(1));
  // the spring equinox, and Issue 15
  events.push({
    id: "equinox", t: eq, date: dateOf(eq), end: endOf(eq),
    facts: `Equinox ${zoned(clock(eq, tz), zone(eq))} · ${daylight(eqDay)}${lat < 0 ? " · your autumn one" : ""}`,
    see: eqDay.set ? eqDay.set - 12 * MIN : local(2027, 3, 20, 12),
  });
  events.sort((a, b) => a.end - b.end);
  return { events, sol, eq, solDay, fullMoons };
}
/** The next solstice or equinox after an instant. */
function nextSeason(ms) {
  const y = tzParts(ms, "UTC").year;
  for (let yy = y - 1; yy <= y + 1; yy++) for (let w = 0; w < 4; w++) {
    const t = season(yy, w);
    if (t > ms) return { t, which: w, name: SEASON_NAMES[w] };
  }
  return null;
}
// ── ALMANAC END ──

// ── the sky's colour for the sun's altitude: zenith and horizon, slate rather than postcard blue ──
const SKY = [
  [-90, [5, 8, 10], [9, 13, 15]],
  [-18, [6, 9, 12], [12, 17, 21]],
  [-12, [8, 14, 22], [21, 30, 40]],
  [-8, [12, 22, 36], [38, 52, 70]],
  [-5, [19, 33, 54], [68, 88, 116]],
  [-2.5, [28, 44, 66], [112, 116, 130]],
  [0, [38, 55, 78], [160, 142, 128]],
  [3, [50, 70, 94], [190, 164, 132]],
  [8, [62, 86, 112], [182, 174, 158]],
  [16, [68, 96, 124], [168, 174, 174]],
  [35, [68, 100, 132], [160, 176, 186]],
  [90, [62, 96, 132], [152, 172, 188]],
];
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const rgb = (c, a = 1) => `rgb(${c[0] | 0} ${c[1] | 0} ${c[2] | 0} / ${a.toFixed(3)})`;
const lum = (c) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
function skyColours(alt) {
  let i = 1;
  while (i < SKY.length - 1 && alt > SKY[i][0]) i++;
  const [a0, z0, h0] = SKY[i - 1];
  const [a1, z1, h1] = SKY[i];
  const t = clamp((alt - a0) / (a1 - a0));
  return { z: mix(z0, z1, t), h: mix(h0, h1, t) };
}
/** How strongly the low sun warms the sky round it. */
const glowOf = (alt) => (alt < -11 ? 0 : alt < 1 ? Math.pow((alt + 11) / 12, 1.6) : Math.max(0.16, 1 - (alt - 1) / 22));

// ── the bright stars (J2000: precession since moves them a third of a degree, less than the figure can show) ──
// [RA hours, Dec °, magnitude, name, tint]
const BRIGHT = [
  [6.7525, -16.716, -1.46, "Sirius"], [14.261, 19.18, -0.05, "Arcturus", 1], [18.6156, 38.78, 0.03, "Vega", -1],
  [5.2782, 45.998, 0.08, "Capella", 1], [5.2423, -8.2, 0.13, "Rigel", -1], [7.655, 5.225, 0.34, "Procyon"],
  [5.9195, 7.407, 0.5, "Betelgeuse", 2], [19.8464, 8.868, 0.77, "Altair"], [4.5987, 16.509, 0.85, "Aldebaran", 2],
  [16.4901, -26.43, 1.06, "Antares", 2], [13.4199, -11.161, 0.97, "Spica", -1], [7.7553, 28.026, 1.14, "Pollux", 1],
  [22.9608, -29.622, 1.16, "Fomalhaut"], [20.6905, 45.28, 1.25, "Deneb"], [10.1395, 11.967, 1.35, "Regulus"],
  [7.5767, 31.888, 1.58, "Castor"], [5.4189, 6.35, 1.64], [5.4382, 28.608, 1.65], [5.6036, -1.202, 1.69],
  [5.6793, -1.943, 1.77], [5.5334, -0.299, 2.23], [5.7959, -9.67, 2.06], [5.5856, 9.934, 3.39],
  [11.0621, 61.751, 1.79], [11.0307, 56.382, 2.37], [11.8972, 53.695, 2.44], [12.257, 57.033, 3.31],
  [12.9005, 55.96, 1.77], [13.3988, 54.925, 2.23], [13.7923, 49.313, 1.86], [2.5303, 89.264, 1.98, "Polaris"],
  [14.8451, 74.156, 2.08], [3.4054, 49.861, 1.79], [3.1361, 40.956, 2.1], [6.6285, 16.399, 1.93],
  [0.1398, 29.09, 2.06], [1.1622, 35.621, 2.05], [2.065, 42.33, 2.1], [2.1196, 23.462, 2.0], [0.6751, 56.537, 2.24],
  [0.1529, 59.15, 2.28], [0.9451, 60.717, 2.15], [1.4302, 60.235, 2.68], [1.9066, 63.67, 3.35],
  [3.7914, 24.105, 2.87], [3.8194, 24.053, 3.62], [3.7479, 24.113, 3.7], [3.7636, 24.368, 3.87], [3.772, 23.948, 4.18],
  [3.7535, 24.467, 4.3], [11.8177, 14.572, 2.14], [10.3329, 19.842, 2.08], [11.2351, 20.524, 2.56],
  [17.9434, 51.489, 2.24], [17.5072, 52.301, 2.79], [14.0731, 64.376, 3.65], [15.5781, 26.715, 2.23],
  [20.3705, 40.257, 2.23], [20.7702, 33.97, 2.48], [19.512, 27.96, 3.08], [17.5822, 12.56, 2.08],
  [23.0793, 15.205, 2.48], [23.0629, 28.083, 2.42], [0.2206, 15.184, 2.83], [21.7364, 9.875, 2.38],
  [0.7265, -17.987, 2.04], [5.9921, 44.948, 1.9], [6.9771, -28.972, 1.5], [7.1399, -26.393, 1.83],
  [6.3783, -17.956, 1.98], [7.4016, -29.303, 2.45], [9.4598, -8.659, 1.98], [17.5601, -37.104, 1.62],
  [18.4029, -34.385, 1.85], [18.921, -26.297, 2.05], [12.4433, -63.099, 0.77], [12.7954, -59.689, 1.25],
  [12.5194, -57.113, 1.63], [14.6599, -60.835, -0.27], [14.0637, -60.373, 0.61], [6.3992, -52.696, -0.74],
  [1.6286, -57.237, 0.46], [20.4275, -56.735, 1.94], [22.1372, -46.961, 1.74], [9.22, -69.717, 1.67],
  [8.3752, -59.51, 1.86], [6.3827, 22.514, 2.88], [6.7322, 25.131, 3.06], [6.7548, 12.896, 3.36],
  [7.3354, 21.982, 3.53], [5.6274, 21.143, 3.0], [4.4769, 19.18, 3.53], [4.3299, 15.628, 3.65],
  [14.7498, 27.074, 2.37], [13.9114, 18.398, 2.68], [12.9338, 38.318, 2.9], [3.038, 4.09, 2.54],
  [1.9107, 20.808, 2.64], [15.7378, 6.426, 2.63], [15.2834, -9.383, 2.61], [17.1729, -15.725, 2.43],
  [16.0056, -22.622, 2.29], [21.3097, 62.585, 2.45],
];
const TINTS = { "-1": [214, 226, 255], 0: [244, 242, 236], 1: [255, 236, 206], 2: [255, 206, 170] };
function starField() {
  const out = BRIGHT.map(([h, dec, mag, name, tint = 0], i) => ({ ra: h * 15, dec, mag, name, c: TINTS[tint], i }));
  // and the faint ones that fill in a dark sky: fixed to the sphere, the same on every visit
  for (let i = 0; i < 300; i++) {
    const mag = 3.7 + 2 * Math.sqrt(rnd(i * 3 + 2));
    out.push({ ra: 360 * rnd(i * 3), dec: asin(2 * rnd(i * 3 + 1) - 1), mag, c: TINTS[0], i: i + 200 });
  }
  for (const s of out) {
    s.a = clamp(1.05 - (s.mag + 1) * 0.15, 0.12, 1); // brightness
    s.r = clamp(1.55 - s.mag * 0.24, 0.45, 1.9); // radius, px
    s.w = (Math.PI * 2) / (3 + 5 * rnd(s.i * 7 + 1)); // a slow twinkle, 3–8 s
    s.p = rnd(s.i * 11 + 5) * Math.PI * 2;
  }
  return out;
}
// meteor showers in the almanac: radiants (J2000) and their peak nights, for Fig. 1 when it shows one
const SHOWERS = [
  { name: "Geminids", peak: Date.UTC(2026, 11, 14, 1), ra: 112, dec: 33 },
  { name: "Ursids", peak: Date.UTC(2026, 11, 22, 21), ra: 217, dec: 76 },
  { name: "Quadrantids", peak: Date.UTC(2027, 0, 4, 2), ra: 230, dec: 49 },
];
/** Move from a point on the sky (alt, az) by an angle d along a bearing b (great circle). */
function offsetSky(alt, az, d, b) {
  const a2 = asin(sin(alt) * cos(d) + cos(alt) * sin(d) * cos(b));
  const z2 = az + atan2(sin(b) * sin(d) * cos(alt), cos(d) - sin(alt) * sin(a2));
  return { alt: a2, az: norm(z2) };
}

const FIELD = { own: true, lat: 54.4, lon: -0.95, tz: "Europe/London" };

export default function init(root) {
  const plate = $("[data-sky-plate]", root);
  const canvas = $("[data-sky-canvas]", root);
  const c = canvas?.getContext("2d");
  const range = $("[data-sky-range]", root);
  if (!plate || !c || !range) return;
  root.classList.add("is-on");

  const R = (k) => $$(`[data-r="${k}"]`, root);
  const set = (k, v) => R(k).forEach((el) => el.textContent !== v && (el.textContent = v));
  const nowBtn = $("[data-sky-now]", root);
  const track = $("[data-sky-track]", root);
  const tip = $("[data-sky-tip]", root);
  const marks = $("[data-sky-marks]", root);
  const summary = $("[data-sky-summary]", root);
  const sayEl = $("[data-sky-say]", root);
  const locate = $("[data-sky-locate]", root);
  const statusEl = $("[data-sky-status]", root);
  const phaseCanvas = $("[data-sky-phase]", root);
  const swatch = $("[data-sky-swatch]", root);

  let visible = false;
  const st = { place: FIELD, day: null, mins: 0, live: true, tween: null, sd: null, md: null, prev: 0, view: { c: 180, span: 180 }, alm: null };
  const instant = () => st.day.start + st.mins * MIN;
  const maxMins = () => Math.round((st.day.end - st.day.start) / MIN) - 1;
  const stars = starField();

  // ── geometry ──
  let W = 0;
  let H = 0;
  let dpr = 1;
  let hy = 0;
  let skyH = 0;
  let gH = 0;
  let pathPts = [];
  let hourPts = [];
  let ridgeNear = [];
  let ridgeFar = [];
  let dirty = true;
  let intro = calm ? 1 : 0;
  let introStart = -1;
  let twinkling = false;
  const azOf = (x) => st.view.c + ((x - W / 2) / W) * st.view.span;
  const xOf = (az) => W / 2 + (wrap180(az - st.view.c) / st.view.span) * W;
  const DEEP = 36; // the figure's floor, in degrees below the horizon
  const yOf = (alt) => (alt >= 0 ? hy - skyH * Math.pow(Math.min(alt, 90) / 90, 0.6) : hy + gH * Math.min(1.2, -alt / DEEP));

  // the horizon: the moor from our field (rolling, with one thorn tree bent by the west wind), or a level one elsewhere
  const moorNear = (az) => {
    let h = 0.62;
    for (let k = 2; k <= 9; k++) h += (0.62 / k) * Math.sin((k * az + 360 * rnd(k * 13)) * RAD);
    h += 0.04 * Math.sin(az * 37 * RAD) + 0.025 * Math.sin(az * 61 * RAD);
    return h > 0.35 ? h : 0.12 + 0.23 * Math.exp((h - 0.35) / 0.23); // valleys bottom out softly, never flat
  };
  const moorFar = (az) => {
    let h = 1.15;
    for (let k = 2; k <= 7; k++) h += (0.7 / k) * Math.sin((k * az + 360 * rnd(k * 29 + 3)) * RAD);
    return Math.max(0.35, h);
  };
  const levelNear = (az) => 0.18 + 0.05 * Math.sin(az * 9 * RAD) + 0.03 * Math.sin(az * 31 * RAD);
  const levelFar = (az) => 0.32 + 0.06 * Math.sin(az * 5 * RAD + 1);
  const skyline = (az) => (st.place.own ? moorNear(az) : levelNear(az));

  function geometry() {
    const r = plate.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    hy = Math.round(H * (W < 560 ? 0.64 : 0.68));
    skyH = hy - 14;
    gH = H - hy - 30;
    paths();
  }
  function paths() {
    if (!st.day || !W) return;
    const near = st.place.own ? moorNear : levelNear;
    const far = st.place.own ? moorFar : levelFar;
    ridgeNear = [];
    ridgeFar = [];
    for (let x = -3; x <= W + 3; x += 3) {
      ridgeNear.push([x, yOf(near(azOf(x)))]);
      ridgeFar.push([x, yOf(far(azOf(x)))]);
    }
    pathPts = st.path.map((p) => ({ x: xOf(p.az), y: yOf(p.alt), alt: p.alt, t: p.t }));
    hourPts = st.hours.map((h) => ({ ...h, x: xOf(h.az), y: yOf(h.alt) }));
    dirty = true;
  }

  // ── a day at a place ──
  function setDay(day) {
    st.day = day;
    const { lat, lon } = st.place;
    st.sd = sunDay(day, lat, lon);
    st.prev = sunDay(addDays(day, -1), lat, lon).above;
    st.md = moonDay(day, lat, lon);
    st.path = [];
    for (let t = day.start; t <= day.end; t += 4 * MIN) {
      const p = sunAt(t, lat, lon);
      st.path.push({ t, alt: p.app, az: p.az });
    }
    st.hours = [];
    for (let t = day.start; t < day.end - 1000; t += 60 * MIN) {
      const p = sunAt(t, lat, lon);
      st.hours.push({ t, alt: p.app, az: p.az, label: clock(t, st.place.tz).slice(0, 2) });
    }
    // the view: facing where the sun culminates, wide enough for its rising and setting
    const noonAz = sunAt(st.sd.noon, lat, lon).az;
    const cz = noonAz > 90 && noonAz < 270 ? 180 : 0;
    let spanDeg = 330;
    if (st.sd.riseAz != null && st.sd.setAz != null) {
      const half = Math.max(Math.abs(wrap180(st.sd.riseAz - cz)), Math.abs(wrap180(st.sd.setAz - cz)));
      spanDeg = clamp(2 * half + 76, 196, 330);
    }
    st.view = { c: cz, span: spanDeg };
    set("facing", cz === 180 ? "facing south: east on the left, west on the right" : "facing north: west on the left, east on the right");
    range.max = String(maxMins());
    paths();
    renderDay();
  }

  // ── the canvas ──
  const MONO = '"JetBrains Mono Variable", ui-monospace, monospace';
  const SERIF = '"Bodoni Moda Variable", "Bodoni 72", Didot, serif';
  function label(text, x, y, { align = "left", size = 9.5, alpha = 0.7, ink = [244, 242, 236], font = MONO, weight = 500, track = 0.08 } = {}) {
    c.font = `${weight} ${size}px ${font}`;
    if ("letterSpacing" in c) c.letterSpacing = `${track}em`;
    c.textAlign = align;
    c.textBaseline = "middle";
    c.fillStyle = rgb(ink, alpha);
    c.fillText(text, x, y);
    if ("letterSpacing" in c) c.letterSpacing = "0px";
  }
  function tapeWidth(text) {
    c.font = `500 9.5px ${MONO}`;
    if ("letterSpacing" in c) c.letterSpacing = "0.08em";
    const w = Math.ceil(c.measureText(text).width) + 12;
    if ("letterSpacing" in c) c.letterSpacing = "0px";
    return w;
  }
  function tape(text, x, y, side = 1) {
    const w = tapeWidth(text);
    c.font = `500 9.5px ${MONO}`;
    if ("letterSpacing" in c) c.letterSpacing = "0.08em";
    const h = 17;
    let left = side > 0 ? x : x - w;
    left = clamp(left, 6, W - w - 6);
    const top = clamp(y - h / 2, 6, H - h - 30);
    c.fillStyle = "rgb(244 242 236 / 0.92)";
    c.fillRect(left, top, w, h);
    c.fillStyle = "rgb(11 13 12)";
    c.textAlign = "left";
    c.textBaseline = "middle";
    c.fillText(text, left + 6, top + h / 2 + 0.5);
    if ("letterSpacing" in c) c.letterSpacing = "0px";
    return { left, top, w, h };
  }
  // the lit part of the moon, its bright limb toward +x: the limb's half circle, then back along the terminator
  function moonShape(ctx, r, k) {
    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
    const tx = r * (1 - 2 * k);
    ctx.ellipse(0, 0, Math.max(0.01, Math.abs(tx)), r, 0, Math.PI / 2, -Math.PI / 2, tx > 0);
    ctx.closePath();
  }
  // the seas, roughly where they are, so the moon reads as the moon (north up; turned by the parallactic angle)
  const MARIA = [[-0.3, -0.4, 0.26], [0.17, -0.37, 0.16], [0.32, -0.08, 0.18], [0.62, -0.28, 0.1], [0.5, 0.14, 0.12], [-0.16, 0.33, 0.15], [-0.56, -0.04, 0.27], [-0.05, -0.72, 0.1]];
  function drawMoon(ctx, x, y, r, m, { alpha = 1, night = 1, glow = true, outline = false } = {}) {
    const k = m.k;
    const rot = Math.atan2(-Math.cos(m.limb * RAD), -Math.sin(m.limb * RAD));
    ctx.save();
    ctx.translate(x, y);
    if (glow && night > 0.05) {
      const g = ctx.createRadialGradient(0, 0, r * 0.8, 0, 0, r * 6);
      g.addColorStop(0, `rgb(226 230 236 / ${(0.16 * k * night * alpha).toFixed(3)})`);
      g.addColorStop(1, "rgb(226 230 236 / 0)");
      ctx.fillStyle = g;
      ctx.fillRect(-r * 6, -r * 6, r * 12, r * 12);
    }
    // earthshine on the dark part
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgb(150 160 170 / ${((outline ? 0.06 : 0.07 + 0.1 * night) * alpha).toFixed(3)})`;
    ctx.fill();
    if (outline) {
      ctx.strokeStyle = "rgb(244 242 236 / 0.3)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.save();
    ctx.rotate(rot);
    moonShape(ctx, r, k);
    ctx.restore();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = `rgb(240 236 224 / ${(alpha * (0.78 + 0.22 * night)).toFixed(3)})`;
    ctx.fillRect(-r - 1, -r - 1, 2 * r + 2, 2 * r + 2);
    ctx.rotate((m.q || 0) * RAD);
    ctx.fillStyle = `rgb(120 122 128 / ${(0.22 * alpha).toFixed(3)})`;
    for (const [mx, my, mr] of MARIA) {
      ctx.beginPath();
      ctx.arc(mx * r, my * r, mr * r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  }

  const meteors = [];
  let nextMeteor = 0;
  function spawnMeteor(time, t, dark) {
    if (calm || dark < 0.6) return;
    const { lat, lon } = st.place;
    const sh = SHOWERS.find((s) => Math.abs(t - s.peak) < 1.6 * DAY);
    let rad = null;
    if (sh) {
      const r = horizontal(lat, sh.dec, gmst(t) + lon - sh.ra);
      if (r.alt > 4) rad = r;
    }
    if (time < nextMeteor) return;
    nextMeteor = time + (rad ? 2.4 + Math.random() * 4.5 : 22 + Math.random() * 30);
    const from = rad || { alt: 30 + Math.random() * 40, az: Math.random() * 360 };
    const b = Math.random() * 360;
    const d0 = rad ? 12 + Math.random() * 30 : 0;
    const len = 6 + Math.random() * 10;
    const a = offsetSky(from.alt, from.az, d0, b);
    const z = offsetSky(from.alt, from.az, d0 + len, b);
    if (a.alt < 4 || z.alt < 3) return;
    const x0 = xOf(a.az);
    const x1 = xOf(z.az);
    if (Math.abs(x1 - x0) > W / 3 || Math.max(x0, x1) < 0 || Math.min(x0, x1) > W) return;
    meteors.push({ x0, y0: yOf(a.alt), x1, y1: yOf(z.alt), t0: time, dur: 0.38 + Math.random() * 0.4, bright: rad ? 0.9 : 0.6 });
  }

  function draw(time) {
    if (!W || !st.day) return;
    const t = instant();
    const { lat, lon } = st.place;
    const sun = sunAt(t, lat, lon);
    const moon = moonAt(t, lat, lon);
    const sa = sun.app;
    const col = skyColours(sa);
    const night = clamp((-sa - 1) / 11);
    const moonLift = clamp(moon.alt / 15) * moon.k * night;
    const zen = mix(col.z, [26, 34, 46], 0.3 * moonLift);
    const hor = mix(col.h, [44, 54, 66], 0.28 * moonLift);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.globalCompositeOperation = "source-over";
    c.globalAlpha = 1;

    // 1 · the sky
    const g = c.createLinearGradient(0, 0, 0, hy);
    g.addColorStop(0, rgb(zen));
    g.addColorStop(0.58, rgb(mix(zen, hor, 0.4)));
    g.addColorStop(1, rgb(hor));
    c.fillStyle = g;
    c.fillRect(0, 0, W, hy + 2);
    const skyAtY = (y) => mix(zen, hor, clamp(y / hy) ** 1.6);

    // 2 · opposite the sun in twilight: the earth's shadow, and the pink band over it
    const belt = clamp(1 - Math.abs(sa + 2.2) / 4.6);
    if (belt > 0) {
      const ax = xOf(sun.az + 180);
      const bh = hy * 0.36;
      c.save();
      c.translate(ax, hy);
      c.scale(2.8, 1);
      const bg = c.createRadialGradient(0, 0, 0, 0, 0, bh);
      bg.addColorStop(0, rgb([52, 64, 88], 0.5 * belt));
      bg.addColorStop(0.32, rgb([60, 72, 98], 0.32 * belt));
      bg.addColorStop(0.5, rgb([186, 140, 146], 0.2 * belt));
      bg.addColorStop(1, rgb([186, 140, 146], 0));
      c.fillStyle = bg;
      c.fillRect(-bh, -bh, bh * 2, bh);
      c.restore();
    }

    // 3 · the low sun's glow, toward its azimuth
    const sx = xOf(sun.az);
    const glow = glowOf(sa);
    if (glow > 0.01) {
      c.globalCompositeOperation = "screen";
      const gy = sa > 0 ? Math.min(yOf(sa), hy) : hy;
      const Rg = W * (0.16 + 0.22 * clamp((8 - sa) / 14));
      c.save();
      c.translate(sx, gy);
      c.scale(1.8, 1);
      const rg = c.createRadialGradient(0, 0, 0, 0, 0, Rg);
      const warm = sa < 6 ? [246, 168, 92] : [246, 214, 170];
      rg.addColorStop(0, rgb(warm, 0.6 * glow));
      rg.addColorStop(0.22, rgb([214, 140, 76], 0.3 * glow));
      rg.addColorStop(0.6, rgb([150, 96, 64], 0.08 * glow));
      rg.addColorStop(1, rgb([150, 96, 64], 0));
      c.fillStyle = rg;
      c.fillRect(-Rg, -Rg, Rg * 2, Rg * 2);
      c.restore();
      // a warm band all along the horizon at sunrise and sunset
      const band = clamp(1 - Math.abs(sa + 1.5) / 6) * 0.22;
      if (band > 0) {
        const hb = c.createLinearGradient(0, hy - skyH * 0.32, 0, hy);
        hb.addColorStop(0, "rgb(214 150 100 / 0)");
        hb.addColorStop(1, rgb([214, 150, 100], band));
        c.fillStyle = hb;
        c.fillRect(0, hy - skyH * 0.32, W, skyH * 0.32);
      }
      c.globalCompositeOperation = "source-over";
    }

    // 4 · stars: where they really are, fading in with the dark, washed out a little by the moon
    twinkling = night > 0.02 && !calm;
    if (night > 0.02) {
      const lst = gmst(t) + lon;
      const wash = 1 - 0.45 * moonLift;
      const mxp = xOf(moon.az);
      const myp = yOf(moon.alt);
      for (const s of stars) {
        const h = horizontal(lat, s.dec, lst - s.ra);
        if (h.alt < 0.3) continue;
        const x = xOf(h.az);
        if (x < -3 || x > W + 3) continue;
        const y = yOf(h.alt);
        const ext = clamp(h.alt / 10, 0.2, 1);
        const tw = calm ? 0.9 : 0.74 + 0.26 * Math.sin(time * s.w + s.p);
        let a = s.a * night * ext * tw * wash;
        if (moon.alt > 0) a *= clamp(Math.hypot(x - mxp, y - myp) / 70, 0.25, 1);
        if (a < 0.02) continue;
        c.fillStyle = rgb(s.c, Math.min(1, a));
        c.beginPath();
        c.arc(x, y, s.r, 0, Math.PI * 2);
        c.fill();
        if (s.mag < 0.6 && a > 0.3) {
          c.fillStyle = rgb(s.c, a * 0.12);
          c.beginPath();
          c.arc(x, y, s.r * 3.2, 0, Math.PI * 2);
          c.fill();
        }
      }
      // a few names, set like a star chart's: the brightest that are up, never crowding each other
      if (night > 0.6 && W > 520) {
        const named = [];
        for (const s of stars) {
          if (!s.name || s.mag > 1.6) continue;
          const h = horizontal(lat, s.dec, lst - s.ra);
          if (h.alt < 9) continue;
          const x = xOf(h.az);
          const y = yOf(h.alt);
          if (x < 40 || x > W - 70 || y < 34) continue;
          if (named.some((n) => Math.abs(n.x - x) < 90 && Math.abs(n.y - y) < 22)) continue;
          if (Math.hypot(x - mxp, y - myp) < 50) continue;
          named.push({ x, y, name: s.name });
          if (named.length >= 6) break;
        }
        for (const n of named) label(n.name, n.x + 7, n.y + 9, { font: SERIF, size: 11.5, weight: 400, alpha: 0.5 * night, track: 0.01 });
      }
      spawnMeteor(time, t, night);
    }
    // meteors
    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i];
      const k = (time - m.t0) / m.dur;
      if (k >= 1.25 || k < 0) {
        meteors.splice(i, 1);
        continue;
      }
      const head = Math.min(1, 1 - Math.pow(1 - k, 2));
      const tail = Math.max(0, head - 0.45);
      const hx = lerp(m.x0, m.x1, head);
      const hyy = lerp(m.y0, m.y1, head);
      const tx = lerp(m.x0, m.x1, tail);
      const ty = lerp(m.y0, m.y1, tail);
      const fade = (k < 1 ? 1 : 1 - (k - 1) / 0.25) * m.bright * night;
      const lg = c.createLinearGradient(tx, ty, hx, hyy);
      lg.addColorStop(0, "rgb(244 242 236 / 0)");
      lg.addColorStop(1, rgb([250, 246, 236], 0.9 * fade));
      c.strokeStyle = lg;
      c.lineWidth = 1.2;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(tx, ty);
      c.lineTo(hx, hyy);
      c.stroke();
    }

    // 5 · the moon, at its phase, lit side toward the sun
    const mr = clamp(W * 0.0105, 8.5, 14);
    const mx = xOf(moon.az);
    const my = yOf(moon.app);
    const moonIn = moon.app > -1.5 && mx > -mr && mx < W + mr;
    if (moonIn) drawMoon(c, mx, my, mr, moon, { alpha: 0.55 + 0.45 * clamp((-sa + 8) / 14), night });

    // 6 · the sun's disc
    const sy = yOf(sa);
    const sr = mr * 1.05;
    if (sa > -2) {
      c.globalCompositeOperation = "screen";
      const halo = c.createRadialGradient(sx, sy, 0, sx, sy, sr * 5);
      halo.addColorStop(0, rgb([255, 238, 206], 0.55));
      halo.addColorStop(1, "rgb(255 220 170 / 0)");
      c.fillStyle = halo;
      c.fillRect(sx - sr * 5, sy - sr * 5, sr * 10, sr * 10);
      c.globalCompositeOperation = "source-over";
      const disc = c.createRadialGradient(sx, sy, 0, sx, sy, sr);
      disc.addColorStop(0, rgb([255, 249, 236]));
      disc.addColorStop(0.75, rgb(sa < 8 ? [252, 214, 160] : [255, 242, 220]));
      disc.addColorStop(1, rgb(sa < 8 ? [240, 181, 106] : [250, 226, 190]));
      c.fillStyle = disc;
      c.beginPath();
      c.arc(sx, sy, sr, 0, Math.PI * 2);
      c.fill();
    }

    // 7 · the moor: a far ridge in the haze, the near one dark, then the field
    const nearCol = mix([11, 13, 12], hor, 0.05 + 0.07 * (1 - night));
    const farCol = mix(hor, nearCol, 0.55 + 0.3 * night);
    c.fillStyle = rgb(farCol);
    c.beginPath();
    c.moveTo(-3, hy + 6);
    for (const [x, y] of ridgeFar) c.lineTo(x, y);
    c.lineTo(W + 3, hy + 6);
    c.closePath();
    c.fill();
    c.fillStyle = rgb(nearCol);
    c.beginPath();
    c.moveTo(-3, H);
    for (const [x, y] of ridgeNear) c.lineTo(x, y);
    c.lineTo(W + 3, H);
    c.closePath();
    c.fill();
    if (st.place.own) drawThorn(206, nearCol);
    const dg = c.createLinearGradient(0, hy, 0, H);
    dg.addColorStop(0, "rgb(8 10 9 / 0)");
    dg.addColorStop(1, "rgb(6 8 7 / 0.85)");
    c.fillStyle = dg;
    c.fillRect(0, hy, W, H - hy);

    // 8 · the figure's furniture: altitudes up the side, the horizon, the twilight limits below it
    const fur = 0.6;
    c.lineWidth = 1;
    for (const a of [10, 20, 30, 45, 60]) {
      const y = yOf(a);
      if (y < 18) continue;
      const ink = lum(skyAtY(y)) > 0.48 ? [21, 23, 15] : [244, 242, 236];
      c.strokeStyle = rgb(ink, 0.1);
      c.setLineDash([1, 5]);
      c.beginPath();
      c.moveTo(34, Math.round(y) + 0.5);
      c.lineTo(W, Math.round(y) + 0.5);
      c.stroke();
      c.setLineDash([]);
      label(`${a}°`, 10, y, { alpha: 0.7 * fur + 0.15, ink, size: 9 });
    }
    c.strokeStyle = "rgb(244 242 236 / 0.22)";
    c.setLineDash([2, 4]);
    c.beginPath();
    c.moveTo(34, hy + 0.5);
    c.lineTo(W, hy + 0.5);
    c.stroke();
    const limits = [[-6, "civil twilight"], [-12, "nautical"], [-18, "astronomical"]];
    c.strokeStyle = "rgb(244 242 236 / 0.1)";
    // the names sit under the culmination, unless the path runs there (a sun that never rises): then off to a side
    const clear = (x, y) => !pathPts.some((q) => Math.abs(q.x - x) < 62 && Math.abs(q.y - y) < 16);
    const nameX = [0.5, 0.36, 0.64, 0.24, 0.76].map((f) => W * f).find((x) => limits.every(([a]) => clear(x, yOf(a) - 8)));
    for (const [a, name] of limits) {
      const y = Math.round(yOf(a)) + 0.5;
      if (y > H - 34) continue;
      c.beginPath();
      c.moveTo(34, y);
      c.lineTo(W, y);
      c.stroke();
      label(`${MINUS}${-a}°`, 10, y, { alpha: 0.55 * fur + 0.1, size: 9 });
      if (W > 420 && nameX != null) label(name, nameX, y - 8, { align: "center", font: SERIF, weight: 400, size: 12, track: 0, alpha: 0.5 * fur });
    }
    c.setLineDash([]);
    label("0°", 10, hy, { alpha: 0.6 * fur + 0.1, size: 9 });

    // 9 · the sun's path for the day: drawn above the horizon, dotted below it
    const nDraw = Math.floor(pathPts.length * clamp(intro));
    const pathInk = lum(hor) > 0.5 ? [255, 252, 244] : [244, 242, 236];
    c.lineWidth = 1.25;
    c.lineCap = "round";
    c.strokeStyle = rgb(pathInk, 0.62 - 0.3 * night);
    c.beginPath();
    for (let i = 1; i < nDraw; i++) {
      const a = pathPts[i - 1];
      const b = pathPts[i];
      if (Math.abs(b.x - a.x) > W / 2 || (a.alt < 0 && b.alt < 0)) continue;
      const f = a.alt / (a.alt - b.alt);
      c.moveTo(a.alt < 0 ? lerp(a.x, b.x, f) : a.x, a.alt < 0 ? hy : a.y);
      c.lineTo(b.alt < 0 ? lerp(a.x, b.x, f) : b.x, b.alt < 0 ? hy : b.y);
    }
    c.stroke();
    // dotted, below the horizon
    c.fillStyle = "rgb(244 242 236 / 0.5)";
    let acc = 0;
    for (let i = 1; i < nDraw; i++) {
      const a = pathPts[i - 1];
      const b = pathPts[i];
      if (Math.abs(b.x - a.x) > W / 2) continue;
      const seg = Math.hypot(b.x - a.x, b.y - a.y);
      if (a.alt >= 0 && b.alt >= 0) {
        acc = 0;
        continue;
      }
      for (let d = 6 - acc; d < seg; d += 6) {
        const f = d / seg;
        const y = lerp(a.y, b.y, f);
        if (y < hy + 2 || y > H - 28) continue;
        c.fillRect(lerp(a.x, b.x, f) - 0.75, y - 0.75, 1.5, 1.5);
      }
      acc = (acc + seg) % 6;
    }
    // the hours along it
    const every = W < 520 ? 3 : W < 900 ? 2 : 1;
    let lastLabel = -1e9;
    const tDrawn = pathPts[Math.max(0, nDraw - 1)]?.t ?? 0;
    for (const h of hourPts) {
      if (h.t > tDrawn || h.x < 26 || h.x > W - 14) continue;
      const above = h.alt >= 0;
      if (!above && (h.y > H - 34 || h.y < hy + 6)) continue;
      c.fillStyle = above ? rgb(pathInk, 0.85 - 0.35 * night) : "rgb(244 242 236 / 0.6)";
      c.beginPath();
      c.arc(h.x, h.y, above ? 2.1 : 1.6, 0, Math.PI * 2);
      c.fill();
      const hourNo = +h.label;
      if (hourNo % every || Math.abs(h.x - lastLabel) < 24) continue;
      lastLabel = h.x;
      const ink = above && lum(skyAtY(h.y - 11)) > 0.48 ? [21, 23, 15] : [244, 242, 236];
      label(h.label, h.x, above ? h.y - 11 : h.y + 11, { align: "center", size: 9, alpha: (above ? 0.8 - 0.3 * night : 0.5) * fur + 0.1, ink });
    }

    // 10 · the compass along the foot
    c.fillStyle = "rgb(244 242 236 / 0.3)";
    const footY = H - 13;
    for (let az = 0; az < 360; az += 15) {
      const x = xOf(az);
      if (x < 4 || x > W - 4) continue;
      const big = az % 45 === 0;
      c.fillRect(Math.round(x), H - 27, 1, big ? 6 : 3);
      if (big) label(POINTS[az / 22.5], x, footY, { align: "center", size: 9.5, alpha: 0.72 * fur + 0.15 });
    }

    // 11 · where the sun and moon are, on tape (or at the edge, if they are out of the frame)
    {
      const hidden = sa < skyline(sun.az);
      const sunIn = sx > 0 && sx < W;
      if (sunIn && hidden && sa > -88) {
        const ry = Math.min(yOf(sa), H - 36);
        c.strokeStyle = "rgb(240 181 106 / 0.95)";
        c.lineWidth = 1.3;
        c.beginPath();
        c.arc(sx, ry, 5.5, 0, Math.PI * 2);
        c.stroke();
        c.fillStyle = "rgb(240 181 106 / 0.95)";
        c.beginPath();
        c.arc(sx, ry, 1.6, 0, Math.PI * 2);
        c.fill();
      }
      let sunTape = null;
      if (sunIn) {
        let side = sx > W - 140 ? -1 : 1;
        if (hidden) sunTape = tape(`Sun ${degrees(sa)}`, sx + side * 12, Math.min(yOf(sa), H - 36), side);
        else {
          // keep the tape off the path: it climbs to the right in the morning and falls to the right after noon
          const below = sy + sr + 30 < yOf(skyline(sun.az)) - 4;
          const am = t < st.sd.noon;
          const text = `Sun ${degrees(sa)}`;
          const need = tapeWidth(text) + sr + 12;
          side = below === am ? 1 : -1;
          if (side > 0 && sx + need > W) side = -1;
          else if (side < 0 && sx - need < 0) side = 1;
          sunTape = tape(text, sx + side * (sr + 6), below ? sy + sr + 12 : sy - sr - 12, side);
        }
      } else edge(sun.az, sa, `Sun ${degrees(sa, 0)}`);
      if (moon.app > -0.6) {
        if (moonIn) {
          // above the moon on its open side, else wherever the sun's tape is not
          const text = `Moon ${Math.round(moon.k * 100)}%`;
          const w = tapeWidth(text);
          const first = mx > W - 140 ? -1 : 1;
          const box = (s, y) => {
            const left = clamp(s > 0 ? mx + s * (mr + 9) : mx + s * (mr + 9) - w, 6, W - w - 6);
            return { left, top: clamp(y - 8.5, 6, H - 47), w, h: 17 };
          };
          const hits = (a, b) => b && a.left < b.left + b.w + 4 && b.left < a.left + a.w + 4 && a.top < b.top + b.h + 3 && b.top < a.top + a.h + 3;
          const onPath = (q) => pathPts.some((pt) => pt.alt > -1 && pt.x > q.left - 6 && pt.x < q.left + q.w + 6 && pt.y > q.top - 14 && pt.y < q.top + q.h + 6);
          const tries = [[first, my - mr - 8], [-first, my - mr - 8], [first, my + mr + 10], [-first, my + mr + 10]];
          const cost = ([s, y]) => (hits(box(s, y), sunTape) ? 2 : 0) + (onPath(box(s, y)) ? 1 : 0);
          const [side, ty] = tries.reduce((best, c) => (cost(c) < cost(best) ? c : best));
          tape(text, mx + side * (mr + 9), ty, side);
        } else edge(moon.az, moon.app, `Moon ${degrees(moon.app, 0)}`);
      }
    }
  }
  function edge(az, alt, text) {
    const left = wrap180(az - st.view.c) < 0;
    const x = left ? 8 : W - 8;
    const y = clamp(yOf(alt), 26, H - 40);
    c.fillStyle = "rgb(244 242 236 / 0.85)";
    c.beginPath();
    c.moveTo(x + (left ? -2 : 2), y);
    c.lineTo(x + (left ? 5 : -5), y - 4.5);
    c.lineTo(x + (left ? 5 : -5), y + 4.5);
    c.closePath();
    c.fill();
    tape(text, left ? x + 10 : x - 10, y, left ? 1 : -1);
  }
  // a hawthorn on the near ridge, grown bent away from the west-south-west wind (so it leans east: left, facing south).
  // A gust of the page's wind (from the same quarter) bows it further the way it has grown, downwind, and it stands
  // again: in at once, out easing, all in under a second
  let gustAt = -1;
  let gustK = 0;
  const lean = () => {
    if (gustAt < 0) return 0;
    const u = (performance.now() - gustAt) / 900;
    if (u >= 1) {
      gustAt = -1;
      return 0;
    }
    // bowed in a fifth of a second (easing out), then back up, quick at first and slow into rest
    const v = u < 0.18 ? 1 - Math.pow(1 - u / 0.18, 3) : Math.pow(1 - (u - 0.18) / 0.82, 2);
    return gustK * 0.34 * v * (1 + 0.08 * Math.sin(u * 38));
  };
  function drawThorn(az, colour) {
    const x = xOf(az);
    if (x < -40 || x > W + 40) return;
    const base = yOf(moorNear(az)) + 3;
    const s = clamp(W / 1320, 0.62, 1.15);
    c.save();
    c.translate(x, base);
    c.scale(s, s);
    const k = lean();
    if (k) c.transform(1, 0, k, 1, 0, 0); // a shear from the root: the crown moves most
    c.fillStyle = rgb(colour);
    c.beginPath();
    c.moveTo(-1.8, 0);
    c.bezierCurveTo(-1.5, -6, -3, -11, -7, -15.5);
    c.lineTo(-5.2, -16.2);
    c.bezierCurveTo(-1.6, -12, 0.3, -6, 1.8, 0);
    c.closePath();
    c.fill();
    c.beginPath();
    c.moveTo(-3.5, -14.8);
    c.bezierCurveTo(-2, -18.5, -6, -21.5, -10, -21);
    c.bezierCurveTo(-13, -23.5, -18, -23, -21, -21.2);
    c.bezierCurveTo(-25, -22, -29, -19.5, -31, -17.2);
    c.bezierCurveTo(-33, -16.6, -32.5, -14.8, -30, -14.6);
    c.bezierCurveTo(-27, -13, -23, -14.2, -20.5, -13.4);
    c.bezierCurveTo(-17, -12, -12, -13.2, -9.5, -12.4);
    c.bezierCurveTo(-7, -11.6, -4.5, -12.8, -3.5, -14.8);
    c.closePath();
    c.fill();
    // a few bare twigs on the windward side
    c.strokeStyle = rgb(colour);
    c.lineWidth = 0.9;
    c.beginPath();
    c.moveTo(-4.5, -15.5);
    c.lineTo(-1.5, -19);
    c.moveTo(-5.5, -14);
    c.lineTo(-2, -15.5);
    c.stroke();
    c.restore();
  }

  // ── the readouts ──
  let summaryTimer = 0;
  let sayClear = 0;
  let saying = null; // what the next sentence answers: "scrub" (a step of the strip), "jump", or nothing (the clock)
  function renderMoment() {
    const t = instant();
    const { lat, lon, tz } = st.place;
    const sun = sunAt(t, lat, lon);
    const moon = moonAt(t, lat, lon);
    const [name, said] = lightWords(sun);
    const line = st.place.own ? said : said.replace("the moor", "the land");
    const time = clock(t, tz, false);
    const zone = zoneName(t, tz);
    set("clock", time);
    set("zone", zone);
    set("when", st.live ? "Now" : shortDate(t, tz, true));
    set("light", name);
    if (swatch) {
      const k = skyColours(sun.app);
      swatch.style.background = `linear-gradient(${rgb(k.z)}, ${rgb(mix(k.z, k.h, 0.5))} 55%, ${rgb(k.h)})`;
    }
    set("line", line);
    set("sunAlt", degrees(sun.app));
    set("sunAz", bearing(sun.az));
    set("shadow", sun.app > 0.4 ? (1 / tan(sun.app)).toFixed(1) : "—");
    set("shadowU", sun.app > 0.4 ? "× your height" : "no sun, no shadow");
    set("moonAlt", moon.alt > LEVELS.rise ? degrees(moon.app) : "Down");
    set("moonAz", moon.alt > LEVELS.rise ? bearing(moon.az) : "below the horizon");
    // the moon's phase, now
    const ph = moonPhaseName(t, tz);
    set("phase", ph.name);
    set("age", ph.age != null ? ph.age.toFixed(1) : "—");
    set("lit", String(Math.round(moon.k * 100)));
    const ahead = moonPhases(t, t + 45 * DAY);
    const nf = ahead.find((e) => e.kind === 2);
    const nn = ahead.find((e) => e.kind === 0);
    set("nextFull", nf ? shortDate(nf.t, tz, true) : "—");
    set("nextFullT", nf ? clock(nf.t, tz) : "");
    set("nextNew", nn ? shortDate(nn.t, tz, true) : "—");
    set("nextNewT", nn ? clock(nn.t, tz) : "");
    drawPhase(moon);
    // the stamp on the plate, the range, its tape
    set("stamp", `${shortDate(t, tz, true)} · ${zoned(time, zone)}`);
    const v = Math.round(st.mins);
    if (+range.value !== v) range.value = String(v);
    range.setAttribute("aria-valuetext", `${zoned(time, zone)}, ${name.toLowerCase()}, sun ${sun.app >= 0 ? `${Math.round(sun.app)}° up` : `${Math.round(-sun.app)}° below the horizon`}`);
    root.style.setProperty("--sky-p", (st.mins / maxMins()).toFixed(4));
    if (tip) tip.textContent = time;
    nowBtn?.setAttribute("aria-pressed", String(st.live));
    root.classList.toggle("is-live", st.live);
    // in words: the figure's text (never announced), and, only after the reader's own input, a polite sentence. After a
    // step of the strip it leaves out what the strip's value has just said (the time, the light, the sun's height);
    // after a jump (Now, See that sky, Use where I am) it says it all, starting with the date when that is not today
    const cause = saying;
    clearTimeout(summaryTimer);
    summaryTimer = setTimeout(() => {
      const today = dayOf(Date.now(), tz).start === st.day.start;
      const p = tzParts(t, tz);
      const date = `${p.weekday} ${p.day}${NB}${MONTHS[p.month - 1]}`;
      const up = sun.alt > LEVELS.rise;
      const lit = `${Math.round(moon.k * 100)}% lit`;
      // a full moon that falls on the next day, or fell on the last, is still the full moon to anyone looking up
      const near = ph.kind == null ? moonPhases(t - 12 * 3600e3, t + 12 * 3600e3).find((e) => e.kind === 2) : null;
      const which = ph.kind === 0 || ph.kind === 2 ? `The ${ph.name.toLowerCase()}, ${lit},` : ph.kind != null ? `The moon, at ${ph.name.toLowerCase()} and ${lit},` : near ? `The moon, ${near.t > t ? "all but full" : "just past full"} and ${lit},` : `The moon, ${ph.name.toLowerCase()} and ${lit},`;
      const moonSay = moon.alt > LEVELS.rise ? `${which} is ${Math.round(moon.app)}° up in the ${saidPoint(compass(moon.az))}.` : "The moon is below the horizon.";
      const sunSay = up ? `The sun is ${Math.round(sun.app)}° up in the ${saidPoint(compass(sun.az))}.` : `The sun is ${Math.round(-sun.app)}° below the horizon.`;
      const whole = `${today ? "" : `${date}, `}${zoned(time, zone)}. ${name}. ${sunSay} ${moonSay}`;
      if (summary) summary.textContent = whole;
      if (!cause || !sayEl) return;
      saying = null;
      const text = cause === "jump" ? whole : `${up ? `The sun is in the ${saidPoint(compass(sun.az))}. ` : ""}${moonSay}`;
      clearTimeout(sayClear);
      sayEl.textContent = "";
      setTimeout(() => {
        sayEl.textContent = text;
        sayClear = setTimeout(() => (sayEl.textContent = ""), 8000);
      }, 60);
    }, 700);
    dirty = true;
    paperSoon();
  }
  function drawPhase(moon) {
    if (!phaseCanvas) return;
    const ctx = phaseCanvas.getContext("2d");
    if (!ctx) return;
    const size = 56;
    const pr = Math.min(2, window.devicePixelRatio || 1);
    if (phaseCanvas.width !== size * pr) {
      phaseCanvas.width = size * pr;
      phaseCanvas.height = size * pr;
    }
    ctx.setTransform(pr, 0, 0, pr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    drawMoon(ctx, size / 2, size / 2, size / 2 - 3, moon, { night: 1, glow: false, outline: true });
  }
  function renderDay() {
    const { tz } = st.place;
    const sd = st.sd;
    const t0 = st.day.start + 12 * 3600e3;
    set("date", longDate(t0, tz));
    set("tzName", `Times in ${zoneName(t0, tz)}`);
    set("rise", sd.rise ? clock(sd.rise, tz) : "—");
    set("riseAz", sd.rise ? bearing(sd.riseAz) : sd.polar === "day" ? "it doesn’t set" : "it doesn’t rise");
    set("set", sd.set ? clock(sd.set, tz) : "—");
    set("setAz", sd.set ? bearing(sd.setAz) : sd.polar === "day" ? "midnight sun" : "polar night");
    set("noon", clock(sd.noon, tz));
    set("noonAlt", `${degrees(sd.noonAlt + refraction(sd.noonAlt))} up`);
    set("len", sd.polar === "night" ? hoursMins(0) : hoursMins(sd.above));
    const dl = Math.round((sd.above - st.prev) / 1000);
    set("delta", dayDelta(dl * 1000));
    set("deltaU", dl > 0 ? "longer" : dl < 0 ? "shorter" : "the same");
    set("dawn", sd.dawn ? clock(sd.dawn, tz) : "—");
    set("dusk", sd.dusk ? clock(sd.dusk, tz) : "—");
    const am = (list) => list.filter((s) => s.am);
    const pm = (list) => list.filter((s) => !s.am);
    const both = (list) => (list.length ? list.map((s) => span(s.start, s.end, tz)).join(", ") : "—");
    set("goldAm", both(am(sd.golden)));
    set("goldPm", both(pm(sd.golden)));
    set("blueAm", both(am(sd.blue)));
    set("bluePm", both(pm(sd.blue)));
    root.classList.toggle("is-polar", !!sd.polar);
    set("moonrise", st.md.rise ? clock(st.md.rise, tz) : "—");
    set("moonset", st.md.set ? clock(st.md.set, tz) : "—");
    // a day with no moonrise (or no moonset) in it: say what the moon does instead
    const stays = st.md.up ? "up all day" : "down all day";
    set("moonriseU", st.md.rise ? "" : st.md.set ? "not today" : stays);
    set("moonsetU", st.md.set ? "" : st.md.rise ? "not today" : stays);
    // the range: the day's light along it, the hours under it, sunrise and sunset marked
    if (track) {
      const stops = [];
      const n = 96;
      for (let i = 0; i <= n; i++) {
        const tt = st.day.start + ((st.day.end - st.day.start) * i) / n;
        const s = sunAt(tt, st.place.lat, st.place.lon).app;
        const k = skyColours(s);
        let cc = mix(k.z, k.h, 0.55);
        const gl = glowOf(s);
        if (gl > 0.05 && s < 8) cc = mix(cc, [214, 150, 96], 0.35 * gl);
        stops.push(`${rgb(cc)} ${((i / n) * 100).toFixed(2)}%`);
      }
      track.style.background = `linear-gradient(90deg, ${stops.join(", ")})`;
    }
    if (marks) {
      const pos = (tt) => `${(((tt - st.day.start) / (st.day.end - st.day.start)) * 100).toFixed(3)}%`;
      const items = [];
      for (const h of st.hours) {
        const no = +h.label;
        if (no % 3) continue;
        items.push(`<span class="sky__hr" style="left:${pos(h.t)}">${h.label}</span>`);
      }
      if (sd.rise) items.push(`<span class="sky__mk" style="left:${pos(sd.rise)}"></span>`);
      if (sd.set) items.push(`<span class="sky__mk" style="left:${pos(sd.set)}"></span>`);
      marks.innerHTML = items.join("");
    }
  }
  // the place line over the figure
  function renderPlace(animate) {
    const p = st.place;
    const coord = coords(p.lat, p.lon, p.own ? 2 : 1);
    set("placeName", p.own ? "Our field" : "Where you are");
    set("placeSub", p.own ? "The Old Station, North York Moors" : `Your own clocks: ${zoneCity(p.tz)}`);
    set("capLead", p.own ? "The sky from our field" : "The sky from where you are");
    const el = R("coords")[0];
    if (el) animate ? scramble(el, coord, { duration: 0.8 }) : (el.textContent = coord);
    for (const e of R("coords").slice(1)) e.textContent = coord;
    set("horizon", p.own ? "The horizon is our moor, with its one thorn tree." : "The horizon is a level one: we can’t see your hills from here.");
    set("placeShort", p.own ? "our field" : "where you are");
    set("chartLead", p.lat < 0 ? "The light going, where you are" : "The light coming back");
    set("chartEnd", p.lat < 0 ? "widest" : "narrowest");
    if (locate) {
      const lab = p.own ? "Use where I am" : "Back to our field";
      $$(".roll > span", locate).forEach((s) => (s.textContent = lab));
    }
  }

  // ── the almanac list, Fig. 2, and the countdown ──
  const items = new Map($$("[data-ev]", root).map((li) => [li.dataset.ev, li]));
  function renderAlmanac() {
    st.alm = almanacFor(st.place);
    for (const ev of st.alm.events) {
      const li = items.get(ev.id);
      if (!li) continue;
      const fill = (k, v) => {
        const el = $(`[data-f="${k}"]`, li);
        if (el && v != null && el.textContent !== v) el.textContent = v;
      };
      fill("d", ev.date.d);
      fill("m", ev.date.m);
      fill("wd", ev.date.wd);
      fill("facts", ev.facts);
      const time = $("time", li);
      if (time && ev.date.iso) time.setAttribute("datetime", ev.date.iso);
    }
    statuses();
    countdown(true);
  }
  function statuses() {
    if (!st.alm) return;
    const now = Date.now();
    let next = null;
    for (const ev of st.alm.events) {
      const li = items.get(ev.id);
      if (!li) continue;
      const past = now > ev.end;
      if (!past && !next) next = ev.id;
      li.classList.toggle("is-past", past);
      li.classList.toggle("is-next", ev.id === next);
      const tag = $("[data-ev-state]", li);
      if (tag) tag.textContent = past ? "Gone by" : ev.id === next ? "Next" : "";
    }
  }
  const cd = { d: $('[data-cd="d"]', root), h: $('[data-cd="h"]', root), m: $('[data-cd="m"]', root) };
  let cdKey = "";
  function reel(el, value) {
    if (!el) return;
    const digits = String(value).padStart(2, "0").split("");
    if (el.children.length !== digits.length) {
      el.innerHTML = digits.map(() => `<span class="sky__reel"><span>0</span><span>1</span><span>2</span><span>3</span><span>4</span><span>5</span><span>6</span><span>7</span><span>8</span><span>9</span></span>`).join("");
    }
    digits.forEach((d, i) => el.children[i].style.setProperty("--n", d));
    el.setAttribute("data-v", String(value));
  }
  function countdown(force) {
    const now = Date.now();
    const next = nextSeason(now);
    if (!next) return;
    const left = Math.max(0, next.t - now);
    const d = Math.floor(left / DAY);
    const h = Math.floor((left % DAY) / 3600e3);
    const m = Math.floor((left % 3600e3) / MIN);
    const key = `${d}:${h}:${m}:${st.place.tz}`;
    if (key === cdKey && !force) return;
    cdKey = key;
    reel(cd.d, d);
    reel(cd.h, h);
    reel(cd.m, m);
    const { tz } = st.place;
    const what = next.which === 3 || next.which === 1 ? "solstice" : "equinox";
    set("cdWhat", what);
    set("cdWhen", `${longDate(next.t, tz)}, ${zoned(clock(next.t, tz), zoneName(next.t, tz))}`);
    const sr = $("[data-cd-sr]", root);
    const n = (v, w) => `${v}${NB}${w}${v === 1 ? "" : "s"}`;
    if (sr) sr.textContent = `${n(d, "day")}, ${n(h, "hour")} and ${n(m, "minute")} until the ${what} itself.`;
  }

  // Fig. 2: the light coming back. Sunrise to sunset, day by day, December to the equinox, the dates marked on it
  const chart = $("[data-sky-chart]", root);
  let chartData = null;
  let chartDrawn = false;
  function chartCompute() {
    const { lat, lon, tz } = st.place;
    const rows = [];
    let day = dayFor(2026, 12, 1, tz);
    for (let i = 0; i < 114; i++, day = addDays(day, 1)) {
      const f = (t) => sunAt(t, lat, lon).alt;
      const { events } = crossingsOf(f, day.start, day.end, [LEVELS.rise, LEVELS.civil], 15 * MIN);
      const m = (t) => (t == null ? null : (t - day.start) / MIN);
      const find = (h, up) => events.find((e) => e.h === h && e.up === up)?.t ?? null;
      rows.push({ day, rise: m(find(LEVELS.rise, true)), set: m(find(LEVELS.rise, false)), dawn: m(find(LEVELS.civil, true)), dusk: m(find(LEVELS.civil, false)) });
    }
    chartData = rows;
  }
  function chartRender(forWidth) {
    if (!chart || !chartData) return;
    const svg = $("svg", chart);
    const box = chart.getBoundingClientRect();
    const w = forWidth || Math.max(300, Math.round(box.width));
    const h = w < 560 ? 220 : Math.round(clamp(w * 0.2, 260, 330));
    const padL = 34;
    const padR = 8;
    const padT = 46;
    const padB = 26;
    const rows = chartData;
    const vals = rows.flatMap((r) => [r.dawn ?? r.rise, r.dusk ?? r.set]).filter((v) => v != null);
    if (!vals.length) {
      chart.hidden = true;
      return;
    }
    chart.hidden = false;
    const lo = Math.floor(Math.min(...vals) / 120) * 120;
    const hi = Math.ceil(Math.max(...vals) / 120) * 120;
    const X = (i) => padL + (i / (rows.length - 1)) * (w - padL - padR);
    const Y = (m) => padT + ((m - lo) / (hi - lo)) * (h - padT - padB);
    const line = (key) => {
      let d = "";
      let on = false;
      rows.forEach((r, i) => {
        if (r[key] == null) return (on = false);
        d += `${on ? "L" : "M"}${X(i).toFixed(1)} ${Y(r[key]).toFixed(1)}`;
        on = true;
      });
      return d;
    };
    const band = (a, b) => {
      const ok = rows.map((r, i) => [i, r]).filter(([, r]) => r[a] != null && r[b] != null);
      if (!ok.length) return "";
      return `M${ok.map(([i, r]) => `${X(i).toFixed(1)} ${Y(r[a]).toFixed(1)}`).join("L")}L${ok.reverse().map(([i, r]) => `${X(i).toFixed(1)} ${Y(r[b]).toFixed(1)}`).join("L")}Z`;
    };
    const { tz } = st.place;
    const idx = (t) => {
      const i = rows.findIndex((r) => t >= r.day.start && t < r.day.end);
      return i;
    };
    let out = "";
    // hours up the side
    for (let m = lo; m <= hi; m += 120) {
      out += `<line class="sky__ch-grid" x1="${padL}" x2="${w - padR}" y1="${Y(m).toFixed(1)}" y2="${Y(m).toFixed(1)}"/>`;
      out += `<text class="sky__ch-t" x="${padL - 8}" y="${(Y(m) + 3).toFixed(1)}" text-anchor="end">${pad2(Math.round(m / 60) % 24)}</text>`;
    }
    out += `<path class="sky__ch-twi" d="${band("dawn", "dusk")}"/>`;
    const noonY = (Y(720) - Y(lo)) / (Y(hi) - Y(lo));
    out += `<defs><linearGradient id="sky-ch-light" gradientUnits="userSpaceOnUse" x1="0" y1="${Y(lo)}" x2="0" y2="${Y(hi)}"><stop offset="0" stop-color="#f0b56a" stop-opacity="0.04"/><stop offset="${clamp(noonY).toFixed(3)}" stop-color="#f0b56a" stop-opacity="0.26"/><stop offset="1" stop-color="#f0b56a" stop-opacity="0.04"/></linearGradient></defs>`;
    out += `<path class="sky__ch-day" fill="url(#sky-ch-light)" d="${band("rise", "set")}"/>`;
    out += `<path class="sky__ch-dash" d="${line("dawn")}"/><path class="sky__ch-dash" d="${line("dusk")}"/>`;
    out += `<path class="sky__ch-line" d="${line("rise")}"/><path class="sky__ch-line" d="${line("set")}"/>`;
    // months along the foot
    rows.forEach((r, i) => {
      if (r.day.d !== 1) return;
      out += `<line class="sky__ch-tick" x1="${X(i).toFixed(1)}" x2="${X(i).toFixed(1)}" y1="${h - padB + 2}" y2="${h - padB + 7}"/>`;
      out += `<text class="sky__ch-t" x="${(X(i) + 4).toFixed(1)}" y="${h - 8}">${MON[r.day.m - 1]}</text>`;
    });
    // the almanac's dates, numbered as in the list, on one row over the plot. Where dates crowd (the solstice week, on a
    // narrow page), their numbers step aside on short leaders; where even that will not fit, they share one label (02–04)
    // over a bracket, with a dot on it for each date
    const NW = 13; // a number's width, px (10px mono)
    const GAP = 6;
    const ty = padT - 22; // the numbers' baseline
    const ay = padT - 9; // the line the dots sit on
    const marks = (st.alm?.events || [])
      .map((ev, n) => ({ n: n + 1, i: idx(ev.t) }))
      .filter((m) => m.i >= 0)
      .map((m) => ({ ...m, x: X(m.i) }))
      .sort((a, b) => a.x - b.x || a.n - b.n);
    const place = (g) => {
      if (g.length === 1) return [{ text: pad2(g[0].n), cx: g[0].x, w: NW, xs: [g[0].x] }];
      const pos = [];
      g.forEach((m, k) => pos.push(k ? Math.max(m.x, pos[k - 1] + NW + GAP) : m.x));
      const shift = pos.reduce((a, q, k) => a + q - g[k].x, 0) / g.length;
      const cx = pos.map((q) => q - shift);
      if (cx.every((c, k) => Math.abs(c - g[k].x) <= 11)) return g.map((m, k) => ({ text: pad2(m.n), cx: cx[k], w: NW, xs: [m.x] }));
      const nums = g.map((m) => m.n).sort((a, b) => a - b);
      const run = nums.every((v, k) => !k || v === nums[k - 1] + 1);
      const text = run ? `${pad2(nums[0])}–${pad2(nums[nums.length - 1])}` : nums.map(pad2).join(",");
      return [{ text, cx: (g[0].x + g[g.length - 1].x) / 2, w: text.length * 6.4, xs: g.map((m) => m.x), range: true }];
    };
    // crowded neighbours first step apart a little (up to 6px each, on their leaders); only if that is not enough do
    // they share a label
    let groups = marks.map((m) => [m]);
    let laid = groups.map(place);
    let shift = laid.map(() => 0);
    const lEdge = (k) => laid[k][0].cx + shift[k] - laid[k][0].w / 2;
    const rEdge = (k) => laid[k][laid[k].length - 1].cx + shift[k] + laid[k][laid[k].length - 1].w / 2;
    for (let k = 0; k < groups.length - 1; ) {
      const ov = rEdge(k) + GAP - lEdge(k + 1);
      if (ov <= 0) {
        k++;
        continue;
      }
      const roomL = Math.max(0, Math.min(6 + shift[k], k ? lEdge(k) - rEdge(k - 1) - GAP : 6 + shift[k]));
      const roomR = Math.max(0, 6 - shift[k + 1]);
      if (ov <= roomL + roomR) {
        const dl = Math.min(roomL, Math.max(ov / 2, ov - roomR));
        shift[k] -= dl;
        shift[k + 1] += ov - dl;
        k++;
      } else {
        groups.splice(k, 2, [...groups[k], ...groups[k + 1]]);
        laid = groups.map(place);
        shift.splice(k, 2, 0);
        k = Math.max(0, k - 1);
      }
    }
    laid.forEach((items, k) => {
      // inside the figure, left and right
      const l = items[0].cx + shift[k] - items[0].w / 2;
      const r = items[items.length - 1].cx + shift[k] + items[items.length - 1].w / 2;
      const dx = shift[k] + (l < 2 ? 2 - l : r > w - 2 ? w - 2 - r : 0);
      for (const it of items) {
        const cx = it.cx + dx;
        for (const x of it.xs) out += `<line class="sky__ch-ev" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${ay}" y2="${h - padB}"/>`;
        if (it.range) {
          const x0 = Math.min(...it.xs);
          const x1 = Math.max(...it.xs);
          const foot = cx < x0 || cx > x1 ? `H${clamp(cx, x0, x1).toFixed(1)}` : "";
          out += `<path class="sky__ch-lead" d="M${cx.toFixed(1)} ${ty + 4}V${ay}${foot}M${x0.toFixed(1)} ${ay}H${x1.toFixed(1)}"/>`;
        } else out += `<line class="sky__ch-lead" x1="${cx.toFixed(1)}" x2="${it.xs[0].toFixed(1)}" y1="${ty + 4}" y2="${ay - 2}"/>`;
        for (const x of it.xs) out += `<circle class="sky__ch-dot" cx="${x.toFixed(1)}" cy="${ay}" r="1.6"/>`;
        out += `<text class="sky__ch-n" x="${cx.toFixed(1)}" y="${ty}" text-anchor="middle">${it.text}</text>`;
      }
    });
    // the shortest day and the equinox's, written in
    if (st.alm) {
      const si = idx(st.alm.sol);
      const r = rows[si];
      if (r && r.rise != null && r.set != null) {
        // centred on the solstice, unless today's line would run through it
        const text = hoursMins((r.set - r.rise) * MIN);
        const half = text.length * 3.4;
        const tx = idx(Date.now()) >= 0 ? X(idx(Date.now())) : -1e3;
        let lx = X(si);
        let anchor = "middle";
        if (Math.abs(tx - lx) < half + 6) {
          if (tx > lx && tx - 6 - 2 * half > padL) (lx = tx - 6), (anchor = "end");
          else (lx = tx + 6), (anchor = "start");
        }
        out += `<text class="sky__ch-len" x="${lx.toFixed(1)}" y="${((Y(r.rise) + Y(r.set)) / 2 + 5).toFixed(1)}" text-anchor="${anchor}">${text}</text>`;
      }
      const ei = idx(st.alm.eq);
      const e = rows[ei];
      if (e && e.rise != null && e.set != null && w > 560) {
        out += `<text class="sky__ch-len" x="${(X(ei) - 8).toFixed(1)}" y="${((Y(e.rise) + Y(e.set)) / 2 + 5).toFixed(1)}" text-anchor="end">${hoursMins((e.set - e.rise) * MIN)}</text>`;
      }
    }
    // today
    const ti = idx(Date.now());
    if (ti >= 0) {
      const x = X(ti).toFixed(1);
      out += `<line class="sky__ch-today" x1="${x}" x2="${x}" y1="${padT - 4}" y2="${h - padB}"/>`;
      out += `<text class="sky__ch-tt" x="${(X(ti) + 5).toFixed(1)}" y="${h - padB - 6}">Today</text>`;
    }
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.setAttribute("width", String(w));
    svg.setAttribute("height", String(h));
    svg.innerHTML = out;
    if (!calm) {
      for (const pth of $$(".sky__ch-line, .sky__ch-dash", svg)) {
        try {
          pth.style.setProperty("--len", String(Math.ceil(pth.getTotalLength() + 2)));
        } catch {}
      }
      if (chartDrawn) svg.classList.add("is-drawn");
    }
  }
  if (chart) {
    const go = () => {
      chartCompute();
      chartRender();
    };
    once(chart, () => {
      chartDrawn = true;
      if (!chartData) go();
      requestAnimationFrame(() => $("svg", chart)?.classList.add("is-drawn"));
    }, "0px 0px 10% 0px");
    // compute a little ahead of time, when the page is idle
    (window.requestIdleCallback || ((f) => setTimeout(f, 600)))(() => !chartData && go());
  }

  // ── time: live, scrubbed, or carried to a date by the almanac ──
  function goTo(t, { live = false, animate = !calm, done = null } = {}) {
    const { tz } = st.place;
    saying = "jump";
    st.tween?.kill?.();
    st.tween = null;
    const day = dayOf(t, tz);
    const target = (t - day.start) / MIN;
    const sameDay = st.day && day.start === st.day.start;
    if (!sameDay) {
      const keep = st.mins;
      setDay(day);
      st.mins = clamp(keep, 0, maxMins());
    }
    st.live = live;
    if (animate && gsap && Math.abs(target - st.mins) > 2) {
      st.tween = gsap.to(st, {
        mins: target,
        duration: clamp(Math.abs(target - st.mins) / 500, 0.7, 1.6),
        ease: "power3.inOut",
        onUpdate: renderMoment,
        onComplete: () => {
          st.tween = null;
          if (live) st.mins = (Date.now() - st.day.start) / MIN;
          renderMoment();
          done?.();
        },
      });
    } else {
      st.mins = target;
      renderMoment();
      done?.();
    }
    if (calm || !visible) draw(performance.now() / 1000);
  }
  function scrubTo(mins) {
    st.tween?.kill?.();
    st.tween = null;
    st.live = false;
    st.mins = clamp(mins, 0, maxMins());
    renderMoment();
    if (calm || !visible) draw(performance.now() / 1000);
  }
  range.addEventListener("input", () => {
    saying = "scrub";
    scrubTo(+range.value);
  });
  range.addEventListener("keydown", (e) => {
    const step = { PageUp: 60, PageDown: -60 }[e.key] || (e.shiftKey && { ArrowRight: 15, ArrowUp: 15, ArrowLeft: -15, ArrowDown: -15 }[e.key]);
    if (!step) return;
    e.preventDefault();
    saying = "scrub";
    scrubTo(Math.round(st.mins) + step);
  });
  nowBtn?.addEventListener("click", () => goTo(Date.now(), { live: true }));
  // drag the sky itself: the plate's width is half a day
  let drag = null;
  plate.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, m: st.mins, on: false, id: e.pointerId };
  });
  plate.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!drag.on) {
      if (Math.abs(dx) < 6) return;
      if (Math.abs(e.clientY - drag.y) > Math.abs(dx)) return (drag = null);
      drag.on = true;
      plate.setPointerCapture?.(e.pointerId);
      plate.classList.add("is-dragging");
    }
    scrubTo(drag.m + (dx / W) * 720);
  });
  const endDrag = () => {
    drag = null;
    plate.classList.remove("is-dragging");
  };
  plate.addEventListener("pointerup", endDrag);
  plate.addEventListener("pointercancel", endDrag);
  // the almanac's "See that sky"
  for (const btn of $$("[data-see]", root)) {
    btn.addEventListener("click", () => {
      const ev = st.alm?.events.find((e) => e.id === btn.dataset.see);
      if (!ev) return;
      const fig = $("[data-sky-fig]", root) || plate;
      const r = fig.getBoundingClientRect();
      const glide = r.top < 60 || r.bottom > innerHeight;
      // an absolute target (the page may have moved under the smooth scroller's feet, by keyboard or find)
      if (glide) scrollTo(Math.max(0, r.top + window.scrollY - Math.max(84, (innerHeight - r.height) / 2)), { duration: 1.4 });
      // the sky turns to the date once it is back in view; then the strip under it takes the focus, so the keys go on
      // from there (and Shift+Tab is Now), and a screen reader hears the date and the sky
      const focus = () => {
        const a = document.activeElement;
        if (a === btn || a === document.body || !a) range.focus({ preventScroll: true });
      };
      setTimeout(() => goTo(ev.see, { animate: !calm, done: focus }), glide && !calm ? 650 : 0);
    });
  }

  // ── where: our field, or the visitor's own (it stays in the page) ──
  function setPlace(place, say) {
    const t = st.live ? Date.now() : instant();
    st.place = place;
    st.day = null;
    setDay(dayOf(t, place.tz));
    st.mins = (t - st.day.start) / MIN;
    if (say) saying = "jump";
    renderPlace(true);
    renderMoment();
    renderAlmanac();
    chartData = null;
    if (chartDrawn) {
      chartCompute();
      chartRender();
    }
    if (say && statusEl) statusEl.textContent = say;
    if (calm || !visible) draw(performance.now() / 1000);
  }
  locate?.addEventListener("click", () => {
    if (!st.place.own) return setPlace(FIELD, "Back over our field, the Old Station, in its own time.");
    if (!("geolocation" in navigator)) {
      if (statusEl) statusEl.textContent = "This browser can’t say where it is, so the sky stays over our field.";
      return;
    }
    locate.setAttribute("aria-busy", "true");
    if (statusEl) statusEl.textContent = "Asking your device where you are…";
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        locate.removeAttribute("aria-busy");
        const lat = Math.round(pos.coords.latitude * 100) / 100;
        const lon = Math.round(pos.coords.longitude * 100) / 100;
        let tz = "UTC";
        try {
          tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
          fmt(tz, {});
        } catch {
          tz = "UTC";
        }
        setPlace({ own: false, lat, lon, tz }, `Found you, near ${coords(lat, lon, 1)}. The sky and its times are now yours; nothing was sent anywhere.`);
      },
      (err) => {
        locate.removeAttribute("aria-busy");
        const say =
          err.code === 1
            ? "No matter: you said no, so the sky stays over our field."
            : err.code === 3
              ? "Your device took too long to answer. The sky stays over our field; try again in a moment."
              : "Your device couldn’t tell where it is just now. The sky stays over our field.";
        if (statusEl) statusEl.textContent = say;
      },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 10 * 60000 },
    );
  });

  // ── Fig. 1 on paper: the canvas does not print (and its night would print as a black block), so the figure keeps a
  //    line drawing of itself for the printout, on the page's own stock: the altitudes and the twilight limits, the
  //    moor and its thorn, the sun's path with its hours, the sun and the moon where they are, the compass along the
  //    foot. Drawn a moment after the sky settles, and again just before printing. The same sums, at a printed size ──
  const NS = "http://www.w3.org/2000/svg";
  const paper = document.createElementNS(NS, "svg");
  paper.setAttribute("class", "sky__print");
  paper.setAttribute("aria-hidden", "true");
  paper.setAttribute("focusable", "false");
  plate.appendChild(paper);
  const THORN = "M-1.8 0C-1.5 -6 -3 -11 -7 -15.5L-5.2 -16.2C-1.6 -12 0.3 -6 1.8 0ZM-3.5 -14.8C-2 -18.5 -6 -21.5 -10 -21C-13 -23.5 -18 -23 -21 -21.2C-25 -22 -29 -19.5 -31 -17.2C-33 -16.6 -32.5 -14.8 -30 -14.6C-27 -13 -23 -14.2 -20.5 -13.4C-17 -12 -12 -13.2 -9.5 -12.4C-7 -11.6 -4.5 -12.8 -3.5 -14.8Z";
  const f1 = (v) => (Math.round(v * 10) / 10).toString();
  let paperDue = 0;
  function drawPaper() {
    clearTimeout(paperDue);
    if (!st.day || !st.path) return;
    const w = 640;
    const h = 330;
    const hz = Math.round(h * 0.62); // a little more under the horizon than on screen: room for the twilight's names
    const up = hz - 14;
    const down = h - hz - 30;
    const X = (az) => w / 2 + (wrap180(az - st.view.c) / st.view.span) * w;
    const Y = (alt) => (alt >= 0 ? hz - up * Math.pow(Math.min(alt, 90) / 90, 0.6) : hz + down * Math.min(1.2, -alt / DEEP));
    const AZ = (x) => st.view.c + ((x - w / 2) / w) * st.view.span;
    const t = instant();
    const { lat, lon } = st.place;
    const sun = sunAt(t, lat, lon);
    const moon = moonAt(t, lat, lon);
    const near = st.place.own ? moorNear : levelNear;
    const foot = h - 28;
    let o = "";
    const text = (x, y, words, cls, anchor = "start") => (o += `<text class="${cls}" x="${f1(x)}" y="${f1(y)}" text-anchor="${anchor}">${words}</text>`);
    const rule = (y, cls = "p-rule") => (o += `<path class="${cls}" d="M30 ${f1(y)}H${w}"/>`);
    // the moor first (or a level horizon), down to the foot; its thorn
    let ridge = `M-2 ${h}`;
    for (let x = -2; x <= w + 2; x += 4) ridge += `L${x} ${f1(Y(near(AZ(x))))}`;
    o += `<path class="p-moor" d="${ridge}L${w + 2} ${h}Z"/>`;
    if (st.place.own) {
      const x = X(206);
      if (x > -40 && x < w + 40) o += `<g transform="translate(${f1(x)} ${f1(Y(moorNear(206)) + 3)}) scale(0.62)"><path class="p-thorn" d="${THORN}"/><path class="p-twig" d="M-4.5 -15.5L-1.5 -19M-5.5 -14L-2 -15.5"/></g>`;
    }
    // the altitudes over the horizon, and the twilight limits under it
    const pts = st.path.map((q) => ({ x: X(q.az), y: Y(q.alt), alt: q.alt }));
    for (const a of [10, 20, 30, 45, 60]) {
      const y = Y(a);
      if (y < 16) continue;
      rule(y);
      text(4, y, `${a}°`, "p-k");
    }
    rule(hz, "p-rule p-rule--h");
    text(4, hz, "0°", "p-k");
    const limits = [[-6, "civil twilight"], [-12, "nautical"], [-18, "astronomical"]];
    const clear = (x, y) => !pts.some((q) => Math.abs(q.x - x) < 56 && Math.abs(q.y - y) < 14);
    const nameX = [0.5, 0.36, 0.64, 0.24, 0.76].map((f) => w * f).find((x) => limits.every(([a]) => clear(x, Y(a) - 7)));
    for (const [a, name] of limits) {
      const y = Y(a);
      if (y > foot - 6) continue;
      rule(y);
      text(4, y, `${MINUS}${-a}°`, "p-k");
      if (nameX != null) text(nameX, y - 6, name, "p-name", "middle");
    }
    // the sun's path: a line over the horizon, dots under it
    let above = "";
    let under = "";
    let aOn = false;
    let uOn = false;
    pts.forEach((q, i) => {
      const p0 = pts[i - 1];
      const jump = p0 && Math.abs(q.x - p0.x) > w / 2;
      if (jump) aOn = uOn = false;
      const cross = () => `${f1(lerp(p0.x, q.x, p0.alt / (p0.alt - q.alt)))} ${hz}`;
      if (q.alt >= 0) {
        if (!aOn && p0 && !jump && p0.alt < 0) {
          above += `M${cross()}`;
          aOn = true;
        }
        above += `${aOn ? "L" : "M"}${f1(q.x)} ${f1(q.y)}`;
        aOn = true;
      } else if (aOn) {
        above += `L${cross()}`;
        aOn = false;
      }
      if (q.alt < 0 && q.y < foot - 2) {
        under += `${uOn ? "L" : "M"}${f1(q.x)} ${f1(q.y)}`;
        uOn = true;
      } else uOn = false;
    });
    o += `<path class="p-under" d="${under}"/><path class="p-path" d="${above}"/>`;
    // its hours
    let lastX = -1e9;
    for (const hr of st.hours) {
      const x = X(hr.az);
      const y = Y(hr.alt);
      if (x < 26 || x > w - 14) continue;
      const over = hr.alt >= 0;
      if (!over && (y > foot - 6 || y < hz + 6)) continue;
      o += `<circle class="p-hr${over ? "" : " p-hr--under"}" cx="${f1(x)}" cy="${f1(y)}" r="${over ? 1.9 : 1.3}"/>`;
      if (+hr.label % 2 || Math.abs(x - lastX) < 22) continue;
      lastX = x;
      text(x, over ? y - 9 : y + 10, hr.label, "p-h", "middle");
    }
    // the compass along the foot
    for (let az = 0; az < 360; az += 15) {
      const x = X(az);
      if (x < 4 || x > w - 4) continue;
      const big = az % 45 === 0;
      o += `<path class="p-tick" d="M${f1(x)} ${foot + 1}v${big ? 6 : 3}"/>`;
      if (big) text(x, h - 9, POINTS[az / 22.5], "p-k", "middle");
    }
    // the sun (or where it is, under the moor) and the moon at its phase, turned as it hangs; each named beside
    // itself, clear of the path and of the other's name (as on the screen)
    const boxes = [];
    const onPath = (b) => pts.some((q) => q.alt > -1 && q.x > b.l - 4 && q.x < b.r + 4 && q.y > b.t - 4 && q.y < b.b + 4);
    const hits = (b) => boxes.some((a) => a.l < b.r + 4 && b.l < a.r + 4 && a.t < b.b + 3 && b.t < a.b + 3);
    const label = (x, y, r, words, tries) => {
      const tw = words.length * 6.1;
      const box = ([side, dy]) => {
        const l = clamp(side > 0 ? x + r + 6 : x - r - 6 - tw, 2, w - tw - 2);
        const cy = y + dy * (r + 9);
        return { l, r: l + tw, t: cy - 5, b: cy + 5, cy };
      };
      const cost = (c) => (hits(box(c)) ? 2 : 0) + (onPath(box(c)) ? 1 : 0);
      const best = box(tries.reduce((a, c) => (cost(c) < cost(a) ? c : a)));
      boxes.push(best);
      text(best.l, best.cy, words, "p-lab");
    };
    // out of the frame to the left or right: a pointer at that edge, at its height
    const edge = (az, alt, words) => {
      const left = wrap180(az - st.view.c) < 0;
      const x = left ? 34 : w - 3;
      const y = clamp(Y(alt), 18, foot - 10);
      o += `<path class="p-edge" d="M${x} ${f1(y)}l${left ? 6 : -6} -4v8z"/>`;
      text(left ? x + 10 : x - 10, y, words, "p-lab", left ? "start" : "end");
      boxes.push({ l: left ? x : x - 10 - words.length * 6.1, r: left ? x + 10 + words.length * 6.1 : x, t: y - 5, b: y + 5 });
    };
    const sx = X(sun.az);
    const sunIn = sx > 0 && sx < w && sun.app > -88;
    const hidden = sun.app < near(sun.az);
    const sy = hidden ? Math.min(Y(sun.app), foot - 8) : Y(sun.app);
    if (sunIn) {
      if (hidden) o += `<circle class="p-sun-ring" cx="${f1(sx)}" cy="${f1(sy)}" r="5"/><circle class="p-sun" cx="${f1(sx)}" cy="${f1(sy)}" r="1.6"/>`;
      else o += `<circle class="p-sun" cx="${f1(sx)}" cy="${f1(sy)}" r="6"/>`;
      // the path climbs to the right in the morning and falls to the right after noon: under it on its open side if
      // there is room above the moor, else over it on the other
      const am = t < st.sd.noon;
      const room = !hidden && sy + 36 < Y(near(sun.az));
      const side = room === am ? 1 : -1;
      label(sx, sy, hidden ? 5 : 6, `Sun ${degrees(sun.app)}`, hidden ? [[side, 0], [-side, 0]] : [[side, room ? 1 : -1], [-side, room ? 1 : -1], [side, room ? -1 : 1]]);
    } else if (sun.app > -88) edge(sun.az, sun.app, `Sun ${degrees(sun.app, 0)}`);
    const mx = X(moon.az);
    const my = Y(moon.app);
    if (moon.app > -0.6 && mx > 6 && mx < w - 6) {
      const r = 6;
      const tx = r * (1 - 2 * moon.k);
      const rot = Math.atan2(-Math.cos(moon.limb * RAD), -Math.sin(moon.limb * RAD)) * DEG;
      o += `<g transform="translate(${f1(mx)} ${f1(my)})"><circle class="p-moon" r="${r}"/><path class="p-moon-lit" transform="rotate(${rot.toFixed(1)})" d="M0 ${-r}A${r} ${r} 0 0 1 0 ${r}A${Math.max(0.01, Math.abs(tx)).toFixed(2)} ${r} 0 0 ${tx > 0 ? 0 : 1} 0 ${-r}Z"/><circle class="p-moon-edge" r="${r}"/></g>`;
      const first = mx > w - 100 ? -1 : 1;
      label(mx, my, r, `Moon ${Math.round(moon.k * 100)}%`, [[first, -1], [-first, -1], [first, 1], [-first, 1]]);
    } else if (moon.app > -0.6) edge(moon.az, moon.app, `Moon ${degrees(moon.app, 0)}`);
    paper.setAttribute("viewBox", `0 0 ${w} ${h}`);
    paper.innerHTML = o;
  }
  const paperSoon = () => {
    clearTimeout(paperDue);
    paperDue = setTimeout(drawPaper, 600);
  };
  // printing: the paper figure for this very minute, and Fig. 2 set at the printed page's width, so its type prints at
  // its own size; the screen's own again after
  addEventListener("beforeprint", () => {
    drawPaper();
    if (!chart) return;
    if (!chartData) chartCompute();
    chartRender(620);
  });
  addEventListener("afterprint", () => chartData && chartRender());

  // ── start ──
  const now = Date.now();
  setDay(dayOf(now, FIELD.tz));
  st.mins = (now - st.day.start) / MIN;
  renderPlace(false);
  renderMoment();
  renderAlmanac();
  geometry();

  let lastDraw = -1;
  let lastMinute = Math.floor(now / MIN);
  const tick = () => {
    const n = Date.now();
    const minute = Math.floor(n / MIN);
    if (minute === lastMinute) return;
    lastMinute = minute;
    countdown();
    statuses();
    if (st.live && !st.tween) {
      if (n >= st.day.end) {
        setDay(dayOf(n, st.place.tz));
        renderAlmanac();
      }
      st.mins = (n - st.day.start) / MIN;
      renderMoment();
    }
  };
  if (calm) {
    // nothing moves: one still, redrawn on input, brought up to the minute whenever it comes back into view
    const still = () => draw(0);
    onScreen(root, (vis) => {
      visible = vis;
      if (vis) {
        if (st.live) {
          const n = Date.now();
          if (n >= st.day.end) setDay(dayOf(n, st.place.tz));
          st.mins = (n - st.day.start) / MIN;
          renderMoment();
        }
        countdown();
        statuses();
        still();
      }
    });
    document.fonts?.ready.then(still);
    still();
  } else {
    // the sun, the moon, the horizon and the figure's scales are there from the first frame; only the day's path draws
    // itself in, once the plate is a little way into view
    once(plate, () => (introStart = -2), "0px 0px -15% 0px");
    loopWhileVisible(root, tick, "200px 0px");
    loopWhileVisible(plate, (time) => {
      if (st.live && !st.tween) st.mins = (Date.now() - st.day.start) / MIN;
      if (introStart === -2) introStart = time;
      if (introStart >= 0 && intro < 1) {
        const k = clamp((time - introStart) / 1.6);
        intro = 1 - Math.pow(1 - k, 3);
        dirty = true;
      }
      const due = dirty || gustAt >= 0 || meteors.length || (twinkling && time - lastDraw > 1 / 30) || time - lastDraw > 1;
      if (due) {
        draw(time);
        lastDraw = time;
        dirty = false;
      }
    }, "120px 0px");
    onScreen(plate, (vis) => (visible = vis), "120px 0px");
    document.fonts?.ready.then(() => (dirty = true));
    // a gust of the page's wind: the thorn answers it, if the plate is on screen and the tree in it (our field only)
    let plateOn = false;
    onScreen(plate, (vis) => (plateOn = vis), "0px");
    on("wind:gust", ({ strength = 0.6 } = {}) => {
      if (!plateOn || document.hidden || !st.place.own) return;
      const x = xOf(206);
      if (x < 0 || x > W) return;
      gustAt = performance.now();
      gustK = clamp(strength, 0.3, 1);
    });
  }
  let rz = 0;
  const printing = matchMedia("print");
  const ro = new ResizeObserver(() => {
    if (printing.matches) return; // the printout's pages are counted before this could run: nothing may change height
    cancelAnimationFrame(rz);
    rz = requestAnimationFrame(() => {
      if (printing.matches) return;
      geometry();
      if (calm || !visible) draw(0);
      if (chartData) chartRender();
    });
  });
  ro.observe(plate);
  if (chart) ro.observe(chart);
}
