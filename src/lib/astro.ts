/**
 * Low-precision sun and moon ephemeris (Jean Meeus, *Astronomical Algorithms*, 2nd ed.). Pure: no DOM,
 * no network. Angles in degrees; latitude north positive, longitude east positive (Ancud is negative).
 * Azimuth is measured from north through east. Altitudes are geometric (no refraction); the rise and set
 * searches use the standard altitudes that include refraction. UT is used for TT (ΔT ≈ 69 s ignored).
 * Checked against USNO tables in astro.test.ts.
 */

const RAD = Math.PI / 180;
const sin = (deg: number): number => Math.sin(deg * RAD);
const cos = (deg: number): number => Math.cos(deg * RAD);
const atan2 = (y: number, x: number): number => Math.atan2(y, x) / RAD;
const asin = (x: number): number => Math.asin(x) / RAD;
const norm = (deg: number): number => ((deg % 360) + 360) % 360;
/** Degrees wrapped to (-180, 180]. */
const wrap = (deg: number): number => 180 - norm(180 - deg);

type Equatorial = { ra: number; dec: number; lambda: number; distanceKm: number };

const julianCenturies = (date: Date): number => (date.getTime() / 864e5 + 2440587.5 - 2451545) / 36525;

/** Longitude of the Moon's ascending node and true obliquity (ch. 22 and 25, low precision). */
function nutation(T: number): { omega: number; epsilon: number } {
  const omega = 125.04452 - 1934.136261 * T;
  return { omega, epsilon: 23.4392911 - 0.0130042 * T + 0.00256 * cos(omega) };
}

function toEquatorial(lambda: number, beta: number, epsilon: number): { ra: number; dec: number } {
  return {
    ra: norm(atan2(sin(lambda) * cos(epsilon) - (sin(beta) / cos(beta)) * sin(epsilon), cos(lambda))),
    dec: asin(sin(beta) * cos(epsilon) + cos(beta) * sin(epsilon) * sin(lambda)),
  };
}

/** Sun, ch. 25 (≈0.01°): apparent longitude with aberration and nutation in longitude. */
function sunEquatorial(date: Date): Equatorial {
  const T = julianCenturies(date);
  const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
  const M = 357.52911 + 35999.05029 * T - 0.0001537 * T * T;
  const e = 0.016708634 - 0.000042037 * T;
  const C = (1.914602 - 0.004817 * T) * sin(M) + (0.019993 - 0.000101 * T) * sin(2 * M) + 0.000289 * sin(3 * M);
  const { omega, epsilon } = nutation(T);
  const lambda = L0 + C - 0.00569 - 0.00478 * sin(omega);
  const distanceKm = (149597870.7 * 1.000001018 * (1 - e * e)) / (1 + e * cos(M + C));
  return { ...toEquatorial(lambda, 0, epsilon), lambda: norm(lambda), distanceKm };
}

/**
 * Moon, ch. 47 truncated: the 26 largest longitude/distance terms of table 47.A (|Σl| ≥ 0.0036°) and the
 * 12 largest latitude terms of table 47.B (|Σb| ≥ 0.0042°); the A1-A3 additive terms are dropped.
 * Rows are [D, M, M′, F, Σl, Σr] in 1e-6 degrees and 1e-3 km; terms with M are scaled by E^|M|.
 */
const LR: readonly (readonly [number, number, number, number, number, number])[] = [
  [0, 0, 1, 0, 6288774, -20905355], [2, 0, -1, 0, 1274027, -3699111], [2, 0, 0, 0, 658314, -2955968],
  [0, 0, 2, 0, 213618, -569925], [0, 1, 0, 0, -185116, 48888], [0, 0, 0, 2, -114332, -3149],
  [2, 0, -2, 0, 58793, 246158], [2, -1, -1, 0, 57066, -152138], [2, 0, 1, 0, 53322, -170733],
  [2, -1, 0, 0, 45758, -204586], [0, 1, -1, 0, -40923, -129620], [1, 0, 0, 0, -34720, 108743],
  [0, 1, 1, 0, -30383, 104755], [2, 0, 0, -2, 15327, 10321], [0, 0, 1, 2, -12528, 0],
  [0, 0, 1, -2, 10980, 79661], [4, 0, -1, 0, 10675, -34782], [0, 0, 3, 0, 10034, -23210],
  [4, 0, -2, 0, 8548, -21636], [2, 1, -1, 0, -7888, 24208], [2, 1, 0, 0, -6766, 30824],
  [1, 0, -1, 0, -5163, -8379], [1, 1, 0, 0, 4987, -16675], [2, -1, 1, 0, 4036, -12831],
  [2, 0, 2, 0, 3994, -10445], [4, 0, 0, 0, 3861, -11650],
];
/** Rows are [D, M, M′, F, Σb] in 1e-6 degrees. */
const B: readonly (readonly [number, number, number, number, number])[] = [
  [0, 0, 0, 1, 5128122], [0, 0, 1, 1, 280602], [0, 0, 1, -1, 277693], [2, 0, 0, -1, 173237],
  [2, 0, -1, 1, 55413], [2, 0, -1, -1, 46271], [2, 0, 0, 1, 32573], [0, 0, 2, 1, 17198],
  [2, 0, 1, -1, 9266], [0, 0, 2, -1, 8822], [2, -1, 0, -1, 8216], [2, 0, -2, -1, 4324],
];

function moonEquatorial(date: Date): Equatorial {
  const T = julianCenturies(date);
  const Lp = 218.3164477 + 481267.88123421 * T;
  const D = 297.8501921 + 445267.1114034 * T;
  const M = 357.5291092 + 35999.0502909 * T;
  const Mp = 134.9633964 + 477198.8675055 * T;
  const F = 93.272095 + 483202.0175233 * T;
  const E = 1 - 0.002516 * T;
  let l = 0;
  let r = 0;
  let b = 0;
  for (const [d, m, mp, f, sl, sr] of LR) {
    const arg = d * D + m * M + mp * Mp + f * F;
    const scale = E ** Math.abs(m);
    l += sl * scale * sin(arg);
    r += sr * scale * cos(arg);
  }
  for (const [d, m, mp, f, sb] of B) b += sb * E ** Math.abs(m) * sin(d * D + m * M + mp * Mp + f * F);
  const { omega, epsilon } = nutation(T);
  const lambda = Lp + l / 1e6 - 0.00478 * sin(omega);
  const beta = b / 1e6;
  return { ...toEquatorial(lambda, beta, epsilon), lambda: norm(lambda), distanceKm: 385000.56 + r / 1000 };
}

/** Geometric horizontal coordinates and parallactic angle (ch. 12, 13 and 14) for an observer. */
function horizontal({ ra, dec }: Equatorial, date: Date, lat: number, lon: number) {
  const days = date.getTime() / 864e5 + 2440587.5 - 2451545;
  const T = days / 36525;
  const H = 280.46061837 + 360.98564736629 * days + 0.000387933 * T * T + lon - ra;
  const altitude = asin(sin(lat) * sin(dec) + cos(lat) * cos(dec) * cos(H));
  const azimuth = norm(atan2(sin(H), cos(H) * sin(lat) - (sin(dec) / cos(dec)) * cos(lat)) + 180);
  const parallacticAngle = atan2(sin(H), (sin(lat) / cos(lat)) * cos(dec) - sin(dec) * cos(H));
  return { altitude, azimuth, hourAngle: wrap(H), parallacticAngle };
}

export function sunPosition(date: Date, lat: number, lon: number): { altitude: number; azimuth: number } {
  const { altitude, azimuth } = horizontal(sunEquatorial(date), date, lat, lon);
  return { altitude, azimuth };
}

/** Horizontal parallax of the Moon from its distance. */
const moonParallax = (distanceKm: number): number => asin(6378.14 / distanceKm);

/**
 * Topocentric altitude (geocentric altitude lowered by the parallax in altitude, no refraction), azimuth,
 * distance from the Earth's centre and parallactic angle (the position angle of the zenith on the disc,
 * from north through east), which turns `brightLimbAngle` into the observer's up/left/right.
 */
export function moonPosition(date: Date, lat: number, lon: number) {
  const moon = moonEquatorial(date);
  const { altitude, azimuth, parallacticAngle } = horizontal(moon, date, lat, lon);
  const topocentric = altitude - asin(sin(moonParallax(moon.distanceKm)) * cos(altitude));
  return { altitude: topocentric, azimuth, distanceKm: moon.distanceKm, parallacticAngle };
}

/**
 * Illuminated fraction and bright-limb position angle (ch. 48, geocentric). `phase` is the elongation in
 * ecliptic longitude over 360: 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter.
 */
export function moonIllumination(date: Date) {
  const sun = sunEquatorial(date);
  const moon = moonEquatorial(date);
  const elongation = norm(moon.lambda - sun.lambda);
  const psi = Math.acos(sin(sun.dec) * sin(moon.dec) + cos(sun.dec) * cos(moon.dec) * cos(sun.ra - moon.ra)) / RAD;
  const i = atan2(sun.distanceKm * sin(psi), moon.distanceKm - sun.distanceKm * cos(psi));
  const brightLimbAngle = norm(
    atan2(
      cos(sun.dec) * sin(sun.ra - moon.ra),
      sin(sun.dec) * cos(moon.dec) - cos(sun.dec) * sin(moon.dec) * cos(sun.ra - moon.ra),
    ),
  );
  return { fraction: (1 + cos(i)) / 2, phase: elongation / 360, waxing: elongation < 180, brightLimbAngle };
}

/**
 * First instant in the 24 h from `start` where `f` crosses zero going up (`rising`) or down; null if none.
 * Samples every 10 minutes, then bisects to one second.
 */
function crossing(start: Date, f: (date: Date) => number, rising: boolean): Date | null {
  const step = 6e5;
  const t0 = start.getTime();
  let previous = f(start);
  for (let t = t0 + step; t <= t0 + 864e5; t += step) {
    const current = f(new Date(t));
    if (rising ? previous < 0 && current >= 0 : previous >= 0 && current < 0) {
      let lo = t - step;
      let hi = t;
      while (hi - lo > 1000) {
        const mid = (lo + hi) / 2;
        if (f(new Date(mid)) < 0 === rising) lo = mid;
        else hi = mid;
      }
      return new Date(hi);
    }
    previous = current;
  }
  return null;
}

/** Sun events in the 24 h from `start` (pass 00:00 UTC for a UTC day): -0.833° rise/set, -6° civil twilight. */
export function sunTimes(start: Date, lat: number, lon: number) {
  const altitude = (date: Date): number => sunPosition(date, lat, lon).altitude;
  // The hour angle jumps from +180 to -180 going "down", so the only upward zero is the transit.
  const hourAngle = (date: Date): number => horizontal(sunEquatorial(date), date, lat, lon).hourAngle;
  return {
    civilDawn: crossing(start, (d) => altitude(d) + 6, true),
    rise: crossing(start, (d) => altitude(d) + 0.833, true),
    transit: crossing(start, hourAngle, true),
    set: crossing(start, (d) => altitude(d) + 0.833, false),
    civilDusk: crossing(start, (d) => altitude(d) + 6, false),
  };
}

/** Moon rise and set in the 24 h from `start`, at the standard altitude h0 = 0.7275π − 0.5667° (ch. 15). */
export function moonTimes(start: Date, lat: number, lon: number): { rise: Date | null; set: Date | null } {
  const above = (date: Date): number => {
    const moon = moonEquatorial(date);
    return horizontal(moon, date, lat, lon).altitude - (0.7275 * moonParallax(moon.distanceKm) - 0.5667);
  };
  return { rise: crossing(start, above, true), set: crossing(start, above, false) };
}
