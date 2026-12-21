// The real sun over Zermatt (NOAA's formulas), for four days of the year.

const LAT = (46.0207 * Math.PI) / 180, LON = 7.7491, D = Math.PI / 180;

/** The four days: the season they stand for, their day of the year, their offset from UTC in hours. */
export const DAYS = {
  winter: { doy: 20, tz: 1, month: 1, day: 20 },
  spring: { doy: 125, tz: 2, month: 5, day: 5 },
  summer: { doy: 195, tz: 2, month: 7, day: 14 },
  autumn: { doy: 285, tz: 2, month: 10, day: 12 },
};
export const SEASONS = ["spring", "summer", "autumn", "winter"];
export const seasonOf = (month) => SEASONS[Math.floor(((month + 10) % 12) / 3)]; // month 0..11: March starts spring

/** { az, el } in degrees at `min` minutes after midnight, local time. */
export const sunAt = (season, min) => {
  const { doy, tz } = DAYS[season];
  const g = ((2 * Math.PI) / 365) * (doy - 1 + (min / 60 - 12) / 24);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const ha = ((min + eq + 4 * LON - 60 * tz) / 4 - 180) * D;
  const s = Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(ha), el = Math.asin(s);
  const az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(LAT) - Math.sin(LAT) * Math.cos(ha));
  return { az: ((az / D) + 360) % 360, el: el / D + (el / D > -1 ? 0.3 : 0) };
};

/** The minute the sun comes up over a flat horizon, and the minute it goes. */
export const sunTimes = (season) => {
  let rise = 0, set = 0;
  for (let m = 1; m < 1440; m++) {
    const a = sunAt(season, m - 1).el, b = sunAt(season, m).el;
    if (a < -0.5 && b >= -0.5) rise = m;
    if (a >= -0.5 && b < -0.5) set = m;
  }
  return { rise, set };
};
