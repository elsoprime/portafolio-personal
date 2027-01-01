import { ANCUD } from './ancud-time';
import { moonPosition, sunPosition } from './astro';
import { coastVars } from './hero-fx';
import { HERO_V2_ASSETS, type HeroV2Scene } from './hero-v2-assets';
import { HERO_V2_RELIEF, reliefAt } from './hero-v2-relief';
import { moonSky, moonVisibility, phaseFraction } from './moon-sky';
import { ancudInstant, discBrightness, haloBrightness, haloRamp, sunWarmth, type TextBox } from './sun-sky';
import type { WeatherStateName } from './weather-states';

/**
 * The sun, the moon and the shooting stars of the new desktop hero (Cielo Vivo V2, PR 02d): where they are in the 4637 x 2608 master, how bright, and what the
 * water under them does. Pure: the caller passes the instant. Positions are master pixels (the frame of hero-v2-layout.ts); the components turn them into percentages.
 *
 * THE MAP is the one of production (the G-1 projection module, G-1: the hour angle gives the x column, the real altitude the height through an exponential lift, one map for both
 * bodies), with its constants measured on the V2 masters instead of the old 1921 x 819 picture. the G-1 projection module keeps its constants private, so its two formulas are
 * written again here (the test compares both maps on a grid, so they cannot drift apart):
 *  - horizon y 1685: the measured horizon of the six masters (hero-v2-relief.ts, point 4 of its header).
 *  - RISE_X 4350: where the sun and the moon cross the horizon line (y 1685), on the east shore behind the Corcovado (summit (4085, 1138)). It is NOT the summit's column: the map sweeps 3.4 px left per
 *    minute while it climbs 8, so a path that starts at 4085 leaves the silhouette at its left foot (x 3846, y 1263 on 21 December), beside the mountain and not behind it (owner, L3: «el sol al amanecer no
 *    pasa por detras del corcovado»). Measured with the silhouette of SKY_RELIEF, minute by minute over the four USNO days (.atl/cielo-vivo-v2-pr02d/l3/candidatos.mjs): 4350 makes the centre come out of the
 *    Corcovado's upper-left slope (December (4032, 1176), equinoxes (4005, 1193): 40-60 px under the summit) with its disc cut for 12-14 minutes; June's flat arc passes behind the last house instead (3675, 1148).
 *  - SET_X 950: left of the frame, over the west shore (production: x .205 of the picture, under the kicker; .205 * 4637). The noon column is their midpoint (2517.5).
 *  - TOP_Y 440: the highest the sun gets in the year (December noon, altitude 71.57 degrees). Measured as the height of the painted sun of `dia-parcial` (see PAINTED_LIGHT), the
 *    way production measured its own (271/1638 of the old picture); the altitude curve (TAU, ALT_MAX) is production's, so June noon (24.7 degrees) lands at y 899.
 *
 * THE PAINTED LIGHT (D1). The six masters carry light but no disc: a flare in the clouds by day, a glow on the western horizon at dusk, the moonlight behind the clouds of the
 * covered night. Where the real sun would sit on it, a second disc would double it, so the disc fades to nothing inside the painted zone (and keeps only its halo); in free
 * sky it is drawn whole, so the visitor sees the real sun cross the sky as in production.
 */

export { FULL_MOON_FRACTION, parseMoonPhase } from './full-moon';

const { width: W, height: H } = HERO_V2_ASSETS;
const RAD = Math.PI / 180;
/** Altitude of the horizon h0 for the half-arc and for `above`, degrees (as the G-1 projection). */
const H0_DEG = -0.833;
const MIN_ALTITUDE = -18;
const MAX_U = 1.25;
const ALT_MAX = 71.57;
const TAU = 28.476;
/** The sun is not drawn from this altitude down, degrees (sun-sky.ts). */
const NIGHT = -6;
/** The altitude at which `?luna` puts the moon, the apex of its arc, degrees. */
const MOON_APEX_ALT = 60;

export const V2_SKY = { horizon: 1685, riseX: 4350, setX: 950, topY: 440 } as const;
const NOON_X = (V2_SKY.riseX + V2_SKY.setX) / 2;
const SPAN = (V2_SKY.riseX - V2_SKY.setX) / 2;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export type SkyPlace = { latitude: number; longitude: number };

/** Hour angle over the half-arc (-1 rising, 0 culminating, +1 setting) from altitude and azimuth in degrees (G-1 projection: `normalisedHourAngle`). */
function normalisedHourAngle(altitude: number, azimuth: number, latitude: number): number {
  const a = altitude * RAD;
  const z = azimuth * RAD;
  const p = latitude * RAD;
  const sinDec = Math.sin(p) * Math.sin(a) + Math.cos(p) * Math.cos(a) * Math.cos(z);
  const cosDec = Math.sqrt(1 - sinDec * sinDec);
  const hour = Math.atan2((-Math.sin(z) * Math.cos(a)) / cosDec, (Math.sin(a) - Math.sin(p) * sinDec) / (Math.cos(p) * cosDec));
  const cosH0 = (Math.sin(H0_DEG * RAD) - Math.sin(p) * sinDec) / (Math.cos(p) * cosDec);
  return clamp(hour / Math.acos(clamp(cosH0, -1, 1)), -MAX_U, MAX_U);
}

/** 0 at the horizon, 1 at the sun's highest altitude (G-1 projection: `lift`). */
const lift = (altitude: number): number => (1 - Math.exp(-altitude / TAU)) / (1 - Math.exp(-ALT_MAX / TAU));

/** Altitude and azimuth (degrees, from the north through the east) to master pixels. */
export function v2ProjectSky(altitude: number, azimuth: number, place: SkyPlace = ANCUD): { x: number; y: number } {
  const alt = Math.max(altitude, MIN_ALTITUDE);
  return { x: NOON_X - SPAN * normalisedHourAngle(alt, azimuth, place.latitude), y: V2_SKY.horizon - (V2_SKY.horizon - V2_SKY.topY) * lift(alt) };
}

/**
 * THE SILHOUETTE THE SUN AND THE MOON GO BEHIND. The six masters paint one landscape, but each was measured alone (hero-v2-relief.ts, LIMITS): where a far ridge is hazy or as dark as the sky the
 * measure lies on the nearer forest, up to 150 px under the ridge (x 1100: dia-parcial 1498, atardecer-parcial 1355). A body cut by such a line is drawn in front of the hills it should set behind (L3,
 * owner: «al atardecer no pasa por atras de las montañas»). So the body is cut by the highest ridge measured in any scene: per column, the smallest row of the six. Its vertices are the union of the six
 * polylines'; `skyReliefAt` reads it by linear interpolation, as `reliefAt` reads a scene's, and `v2SkyClip` draws the same line.
 */
const SKY_RELIEF: readonly (readonly [number, number])[] = ((): readonly (readonly [number, number])[] => {
  const scenes = Object.keys(HERO_V2_RELIEF) as HeroV2Scene[];
  const columns = [...new Set(scenes.flatMap((scene) => HERO_V2_RELIEF[scene].polyline.map(([x]) => x)))].sort((a, b) => a - b);
  return columns.map((x): readonly [number, number] => [x, Math.min(...scenes.map((scene) => reliefAt(scene, x)))]);
})();

/** The row of the highest measured ridge at column `x` (linear between vertices, clamped to the master's columns): the line the sun and the moon are cut by. */
export function skyReliefAt(x: number): number {
  const first = SKY_RELIEF[0];
  const last = SKY_RELIEF[SKY_RELIEF.length - 1];
  if (!first || !last) throw new Error('empty relief');
  if (x <= first[0]) return first[1];
  if (x >= last[0]) return last[1];
  let low = 0;
  let high = SKY_RELIEF.length - 1;
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if ((SKY_RELIEF[mid]?.[0] ?? 0) <= x) low = mid;
    else high = mid;
  }
  const a = SKY_RELIEF[low] ?? first;
  const b = SKY_RELIEF[high] ?? last;
  return a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
}

export type V2SkyPoint = {
  /** Altitude at or above h0 (-0.833 degrees). */
  above: boolean;
  /** Altitude in degrees, floored at -18. */
  altitude: number;
  x: number;
  y: number;
  /** The centre is behind the silhouette (`y > skyReliefAt(x)`): the body is cut by it. */
  hidden: boolean;
};

/** Where `body` is at `date` in the master, and whether the silhouette hides its centre. `scene` is kept for the callers: the silhouette is the same on the six. */
export function v2SkyPoint(_scene: HeroV2Scene, body: 'sun' | 'moon', date: Date, place: SkyPlace = ANCUD): V2SkyPoint {
  const { altitude, azimuth } = body === 'sun' ? sunPosition(date, place.latitude, place.longitude) : moonPosition(date, place.latitude, place.longitude);
  const { x, y } = v2ProjectSky(altitude, azimuth, place);
  return { above: altitude >= H0_DEG, altitude: Math.max(altitude, MIN_ALTITUDE), x, y, hidden: y > skyReliefAt(x) };
}

/**
 * The relief of the scene as a CSS `clip-path` polygon in frame percentages: the top of the frame (and 100 % above it, for what climbs higher), then the silhouette from right to left.
 * What is inside is the sky, so a layer clipped by it goes behind the hills, the houses and the mountain.
 */
export function v2ReliefClip(scene: HeroV2Scene): string {
  const pct = (value: number, total: number): string => (((value / total) * 100)).toFixed(2);
  const line = [...HERO_V2_RELIEF[scene].polyline].reverse().map(([x, y]) => `${pct(x, W)}% ${pct(y, H)}%`);
  const last = HERO_V2_RELIEF[scene].polyline[HERO_V2_RELIEF[scene].polyline.length - 1];
  const first = HERO_V2_RELIEF[scene].polyline[0];
  return `polygon(0% -100%,100% -100%,100% ${pct(last?.[1] ?? 0, H)}%,${line.join(',')},0% ${pct(first?.[1] ?? 0, H)}%)`;
}

/**
 * The silhouette of `skyReliefAt` as a CSS `clip-path` polygon in frame percentages, closed over the top of the frame (and 100 % above it): what is inside is the sky, so the sun and the moon, clipped by it,
 * go behind the Corcovado, the hills and the houses (their disc and their halo are cut by the line, not just hidden when the centre goes under it).
 */
export function v2SkyClip(): string {
  const pct = (value: number, total: number): string => ((value / total) * 100).toFixed(2);
  const first = SKY_RELIEF[0];
  const last = SKY_RELIEF[SKY_RELIEF.length - 1];
  const line = [...SKY_RELIEF].reverse().map(([x, y]) => `${pct(x, W)}% ${pct(y, H)}%`);
  return `polygon(0% -100%,100% -100%,100% ${pct(last?.[1] ?? 0, H)}%,${line.join(',')},0% ${pct(first?.[1] ?? 0, H)}%)`;
}

/**
 * The painted light of each master, an ellipse in master pixels. MEASURED on the six lab masters (read only: .atl/cielo-vivo-v2/encaje-estatico/prueba-02/panorama/alejamiento-10/escritorio/<scene>.png
 * of the plan worktree), method: (1) each master reduced to 1400 px and looked at in full to find where it paints light (a flare in the clouds, a horizon glow, moonlight);
 * (2) the centre refined to the local maximum of the luminance (Rec. 709) blurred 60 px, searched in a +-500 px window around the visual pick, over sky pixels only (above `reliefAt`);
 * (3) the radii from the distance at which that blurred luminance falls half way between its peak and the window's median along eight rays, widened to cover the visible halo on the
 * reduction (the glow of the covered day goes far down, hence its ry). They are conservative on purpose: they only decide where the disc is not drawn (the halo is).
 * `noche-parcial` paints no light (stars and clouds only).
 */
export type Ellipse = { cx: number; cy: number; rx: number; ry: number };
export const PAINTED_LIGHT: Readonly<Record<HeroV2Scene, Ellipse | null>> = {
  'dia-parcial': { cx: 3330, cy: 450, rx: 520, ry: 380 },
  'dia-cubierto': { cx: 3300, cy: 600, rx: 450, ry: 450 },
  'atardecer-parcial': { cx: 520, cy: 1280, rx: 950, ry: 380 },
  'atardecer-cubierto': { cx: 520, cy: 1280, rx: 950, ry: 380 },
  'noche-parcial': null,
  'noche-cubierto': { cx: 3700, cy: 350, rx: 520, ry: 300 },
};

/** Distance of (x, y) to the painted light in its own radii: below 1 is inside; Infinity when the scene paints none. */
export function paintedRho(scene: HeroV2Scene, x: number, y: number): number {
  const zone = PAINTED_LIGHT[scene];
  return zone ? Math.hypot((x - zone.cx) / zone.rx, (y - zone.cy) / zone.ry) : Infinity;
}

/** D1: how much of a disc may be drawn at (x, y): 0 inside the painted light, 1 from 1.5 radii out, smooth between. */
export const discFree = (scene: HeroV2Scene, x: number, y: number): number => smooth(1, 1.5, paintedRho(scene, x, y));

/** Disc and halo sizes as shares of the frame width: production's (hero-sun.tsx, hero-moon.tsx: .026, and 4.2 disc diameters for the sun's halo). */
export const BODY = { moon: 0.026 } as const;

export type V2Sun = {
  x: number;
  y: number;
  altitude: number;
  hidden: boolean;
  /** 0 neutral, 1 the colour at the horizon. */
  warmth: number;
  /** Factor of the halo: ramp to -6 degrees, dimming near the copy, the clouds. */
  halo: number;
  /** Factor of the disc: 0 below the horizon, near the copy and inside the painted light, times the clouds. */
  disc: number;
  /** Brightness of the glint on the water (0 while the sun is behind the relief, low or gone). */
  glint: number;
};

/** The sun's glint on the water by altitude: from 0 at -1 degree, strongest low (the path at dusk), less overhead. */
const glintLevel = (altitude: number): number => smooth(-1, 3, altitude) * (0.6 + 0.4 * (1 - smooth(8, 50, altitude)));
/** Strongest glint (the shader adds it to the water's colour). */
const GLINT = 0.62;
/** How much of a body the silhouette lets be seen: nothing with its centre 80 px under the silhouette, all of it 40 px above (a smooth edge for what rides on the water). */
const seenAbove = (x: number, y: number): number => smooth(-80, 40, skyReliefAt(x) - y);

/**
 * The sun at `date`, or null when nothing is drawn: below -6 degrees or with a sky that lets none through (lluvia, niebla). `boxes` are the copy's boxes in master widths
 * (x / 4637 and y / 4637, the same unit on both axes); none means no copy to dim for.
 */
export function v2Sun(date: Date, { scene, weather, boxes = [] }: { scene: HeroV2Scene; weather: WeatherStateName; boxes?: readonly TextBox[] }): V2Sun | null {
  const { x, y, altitude, above, hidden } = v2SkyPoint(scene, 'sun', date);
  const through = moonVisibility(weather);
  if (altitude <= NIGHT || through <= 0) return null;
  let distance = Infinity;
  for (const b of boxes) distance = Math.min(distance, Math.hypot(x / W - clamp(x / W, b.x0, b.x1), y / W - clamp(y / W, b.y0, b.y1)));
  return {
    x,
    y,
    altitude,
    hidden,
    warmth: sunWarmth(altitude),
    halo: haloRamp(altitude) * haloBrightness(distance) * through,
    disc: above ? discBrightness(distance) * through * discFree(scene, x, y) : 0,
    glint: GLINT * glintLevel(altitude) * through * seenAbove(x, y),
  };
}

/** What the air does to the moon's light: nothing at the zenith, more the lower it is (0 at the horizon), and the sun's twilight washes it out (0.35 in daylight, whole in the dark below -12). */
export function moonAtmosphere(altitude: number, sunAltitude: number): number {
  const low = smooth(H0_DEG, 4, altitude) * (0.6 + 0.4 * smooth(0, 35, altitude));
  return low * (0.35 + 0.65 * smooth(0, -12, sunAltitude));
}

/** Intensity 0..1 of the moon's light: its lit fraction (a fuller moon is more than proportionally brighter) times `moonAtmosphere`. 0 below the horizon and for the new moon. */
export const moonLight = (fraction: number, altitude: number, sunAltitude: number): number => Math.pow(clamp(fraction, 0, 1), 1.4) * moonAtmosphere(altitude, sunAltitude);

/** The moon is not drawn below this lit fraction: a sliver around the new moon. */
const MIN_FRACTION = 0.02;

export type V2Moon = {
  x: number;
  y: number;
  altitude: number;
  hidden: boolean;
  fraction: number;
  waxing: boolean;
  /** Degrees counterclockwise from up of the lit limb's midpoint (moon-sky.ts). */
  limbRotationDeg: number;
  /** What the weather lets through (production's table). */
  visibility: number;
  /** Intensity of the glow and of the path on the water: `moonLight` times the weather. */
  lit: number;
  /** 0..1 of the body the relief lets be seen, for the light on the water. */
  seen: number;
  /** Opacity of the disc: the weather, the painted light (no second moon) and a little less when it is low or in twilight. */
  sight: number;
};

/**
 * The moon at `date`, or null when nothing is drawn: below the horizon, new, or a sky that lets none through. `sunAltitude` is that of the scene's instant (twilight). `phase`
 * (0 new, 0.5 full; the development `?luna`) puts it at the apex of the arc with that phase, lit on the left when waxing and on the right when waning, as production does.
 */
export function v2Moon(date: Date, { scene, weather, sunAltitude, phase }: { scene: HeroV2Scene; weather: WeatherStateName; sunAltitude: number; phase?: number }): V2Moon | null {
  const visibility = moonVisibility(weather);
  let point: { x: number; y: number; altitude: number; above: boolean };
  let shape: { fraction: number; waxing: boolean; limbRotationDeg: number };
  if (phase === undefined) {
    const real = moonSky(date);
    point = v2SkyPoint(scene, 'moon', date);
    shape = { fraction: real.fraction, waxing: real.waxing, limbRotationDeg: real.limbRotationDeg };
  } else {
    const waxing = phase < 0.5;
    point = { ...v2ProjectSky(MOON_APEX_ALT, 0), altitude: MOON_APEX_ALT, above: true };
    shape = { fraction: (1 - Math.cos(2 * Math.PI * phase)) / 2, waxing, limbRotationDeg: waxing ? 90 : 270 };
  }
  if (!point.above || visibility <= 0 || shape.fraction < MIN_FRACTION) return null;
  const air = moonAtmosphere(point.altitude, sunAltitude);
  return {
    x: point.x,
    y: point.y,
    altitude: point.altitude,
    hidden: point.y > skyReliefAt(point.x),
    seen: seenAbove(point.x, point.y),
    ...shape,
    visibility,
    lit: moonLight(shape.fraction, point.altitude, sunAltitude) * visibility,
    sight: visibility * discFree(scene, point.x, point.y) * (0.5 + 0.5 * air),
  };
}

/** Development `?minuto`: minutes the sky's instant is moved from the one the HUD (or the real clock) gives. `hero-v2.tsx` sets it from the override; production never does, so it stays 0. */
let skyShift = 0;
export function setSkyShift(minutes: number): void {
  skyShift = minutes;
}

/**
 * The raw sky of the night layer (PR 05): the sun's altitude and the moon's lit fraction and altitude, in degrees, of the instants the sun and the moon use, NOT cut at the horizon or at the drawn floor of -18
 * (`V2Sun` and `V2Moon` are null or floored there, and the Milky Way's attenuation needs the real sign and the twilight's depth).
 */
export type V2NightSky = { sunAltitude: number; moonFraction: number; moonAltitude: number };

/**
 * The sun and the moon the hero shows, from what the HUD publishes (`t`, `weather`, and `minutes` in explorer mode) and the development `?luna` (`phase`): the one function the sun, the moon and the
 * water read, so the three agree. As in production the sun is the one of the scene minute (none from t = 1), the moon is the real one and only in the night cast (`myth` > 0, t > 0.75), weighed by it.
 * `night` is the raw sky of the same instants (`V2NightSky`); with a forced `phase` the moon's fraction is its own and its altitude the apex of its arc, or the development `moonAltitude` (`?alturaluna`), which moves nothing drawn.
 */
export function v2SkyState(
  now: Date,
  { scene, weather, t, minutes, phase, boxes, moonAltitude }: { scene: HeroV2Scene; weather: WeatherStateName; t: number; minutes?: number; phase?: number; boxes?: readonly TextBox[]; moonAltitude?: number },
): { sun: V2Sun | null; moon: V2Moon | null; night: V2NightSky } {
  const instant = new Date((minutes === undefined ? now : ancudInstant(now, minutes)).getTime() + skyShift * 6e4);
  const moonInstant = new Date(now.getTime() + skyShift * 6e4);
  const sun = t >= 1 ? null : v2Sun(instant, { scene, weather, boxes });
  const { myth } = coastVars(t);
  const sunAltitude = sunPosition(instant, ANCUD.latitude, ANCUD.longitude).altitude;
  const moon = myth > 0 ? v2Moon(moonInstant, { scene, weather, sunAltitude, phase }) : null;
  const night: V2NightSky =
    phase === undefined
      ? { sunAltitude, moonFraction: moonSky(moonInstant).fraction, moonAltitude: moonPosition(moonInstant, ANCUD.latitude, ANCUD.longitude).altitude }
      : { sunAltitude, moonFraction: phaseFraction(phase), moonAltitude: moonAltitude ?? MOON_APEX_ALT };
  return { sun, moon: moon && { ...moon, sight: moon.sight * myth, lit: moon.lit * myth }, night };
}

/** The values of the 02c water uniforms (x in band uv, brightness, width in band uv) for the sun and the moon; zeros while nothing shines. `sunWarm` tints the glint like the halo. */
export function v2WaterLight({ sun, moon, energy }: { sun: V2Sun | null; moon: V2Moon | null; energy: number }): { sunGlint: [number, number, number]; moonPath: [number, number, number]; sunWarm: number } {
  // The path is 2.6 moon diameters wide at rest, like production's column; the wave scatters it wider, and the sun's glint the same.
  const width = (rest: number): number => rest * (1 + 0.8 * clamp(energy, 0, 2));
  const moonShown = moon ? moon.lit * 0.55 * moon.seen : 0;
  return {
    sunGlint: sun && sun.glint > 0 ? [sun.x / W, sun.glint, width(0.03)] : [0, 0, 0],
    moonPath: moon && moonShown > 0 ? [moon.x / W, moonShown, width(BODY.moon * 2.6 * 0.5)] : [0, 0, 0],
    sunWarm: sun?.warmth ?? 0,
  };
}

/**
 * Shooting stars: production's two streaks of the 420 s cycle (globals.css `.meteors`), re-laid in the master. Each starts at (x, y) master pixels, heads along `angle` degrees
 * (CSS rotate, clockwise from +x), is `length` long and crosses 2 lengths, so its head ends 3 lengths from the origin. `delay` is the animation delay in seconds (the first at 30 s, the
 * second 3 minutes later). Both lie in free sky: the highest relief of any scene is y ~1110 and the test keeps every lane 40 px above all of them.
 */
export const METEOR_LANES = [
  { x: 4400, y: 330, angle: 145, length: 325, delay: 30, cycle: 420 },
  { x: 3000, y: 300, angle: 35, length: 278, delay: 210, cycle: 420 },
] as const;

/** The head of a streak after `share` (0..1) of its run. */
export function meteorExtent(lane: (typeof METEOR_LANES)[number], share: number): { x: number; y: number } {
  const distance = 3 * lane.length * share;
  return { x: lane.x + Math.cos(lane.angle * RAD) * distance, y: lane.y + Math.sin(lane.angle * RAD) * distance };
}
