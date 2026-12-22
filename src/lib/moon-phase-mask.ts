/**
 * Phase shadow of the moon layer (stage B2, odd/tasks/b-luna-real.md): the lit part of the disc as an SVG path, used as a CSS mask over
 * the full-moon picture. Pure. The path lives in a viewBox of -1 -1 2 2 (unit disc, y down) with the lit limb at the top: the upper
 * semicircle, closed by the half ellipse of the terminator, whose semi-axis along the limb direction is |1 − 2·fraction|.
 */

const round = (n: number): number => Number(n.toFixed(4));

/** Lit region for an illuminated `fraction` (0 new, 0.5 quarter, 1 full), lit limb up. Empty when nothing is lit. */
export function litPath(fraction: number): string {
  if (fraction <= 0) return '';
  if (fraction >= 1) return 'M-1 0A1 1 0 1 1 1 0A1 1 0 1 1 -1 0Z';
  // Crescent: the terminator runs back over the top (counterclockwise on screen, flag 0); gibbous: under the bottom (flag 1).
  const gibbous = fraction > 0.5 ? 1 : 0;
  return `M-1 0A1 1 0 0 1 1 0A1 ${round(Math.abs(1 - 2 * fraction))} 0 0 ${gibbous} -1 0Z`;
}

/**
 * The mask as an SVG data URL, the lit limb turned to its side of the screen. `limbRotationDeg` counts counterclockwise from up
 * (moonSky); SVG `rotate()` turns clockwise, so it takes the negative.
 */
export function phaseMaskUrl(fraction: number, limbRotationDeg: number): string {
  const d = litPath(fraction);
  const path = d ? `<path transform='rotate(${round(-limbRotationDeg)})' d='${d}'/>` : '';
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='-1 -1 2 2'>${path}</svg>`)}`;
}
