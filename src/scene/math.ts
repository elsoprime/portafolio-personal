/** Small numeric helpers shared by the scene modules (ported from the artboard). */

export type Rgb = readonly [number, number, number];
export type Vec3 = readonly [number, number, number];

export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;

export const lerpRgb = (a: Rgb, b: Rgb, k: number): Rgb => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

export const scaleRgb = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];

export const clamp01 = (x: number): number => Math.min(Math.max(x, 0), 1);

/** Hermite smoothstep between `a` and `b`, clamped. */
export const smoothstep = (a: number, b: number, x: number): number => {
  const k = clamp01((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};

/** Day (t = 0) -> dusk or dawn (t = 0.5) -> night (t = 1). */
export const tri = (t: number, day: number, mid: number, night: number): number =>
  t <= 0.5 ? lerp(day, mid, t / 0.5) : lerp(mid, night, (t - 0.5) / 0.5);

export const triRgb = (t: number, day: Rgb, mid: Rgb, night: Rgb): Rgb =>
  t <= 0.5 ? lerpRgb(day, mid, t / 0.5) : lerpRgb(mid, night, (t - 0.5) / 0.5);
