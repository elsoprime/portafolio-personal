import { describe, expect, it } from 'vitest';
import { litPath, phaseMaskUrl } from './moon-phase-mask';

// The lit part of the disc as an SVG path in a viewBox of -1 -1 2 2 (unit disc, y down), with the lit limb at the top:
// the upper semicircle, closed by the half ellipse of the terminator (semi-axis |1 - 2·fraction| along the limb direction).

describe('litPath (B2: phase shadow of the moon layer)', () => {
  it('is empty at new moon (nothing lit)', () => {
    expect(litPath(0)).toBe('');
    expect(litPath(-0.1)).toBe('');
  });

  it('is the whole disc at full moon', () => {
    expect(litPath(1)).toBe('M-1 0A1 1 0 1 1 1 0A1 1 0 1 1 -1 0Z');
    expect(litPath(1.2)).toBe(litPath(1));
  });

  it('is the upper half disc at a quarter (straight terminator)', () => {
    expect(litPath(0.5)).toBe('M-1 0A1 1 0 0 1 1 0A1 0 0 0 0 -1 0Z');
  });

  it('is a crescent at a fraction below a half: the terminator bulges toward the lit limb (back over the top)', () => {
    // 1 - 2·0.2 = 0.6, swept counterclockwise on screen (flag 0): from the right back over the top.
    expect(litPath(0.2)).toBe('M-1 0A1 1 0 0 1 1 0A1 0.6 0 0 0 -1 0Z');
  });

  it('is gibbous above a half: the terminator bulges away from the lit limb (under the bottom)', () => {
    // 2·0.8 - 1 = 0.6, swept clockwise on screen (flag 1): from the right under the bottom.
    expect(litPath(0.8)).toBe('M-1 0A1 1 0 0 1 1 0A1 0.6 0 0 1 -1 0Z');
  });
});

describe('phaseMaskUrl', () => {
  const decode = (url: string): string => decodeURIComponent(url.replace(/^data:image\/svg\+xml,/, ''));

  it('is an SVG data URL over the unit disc with the lit path', () => {
    const url = phaseMaskUrl(0.2, 0);
    expect(url).toMatch(/^data:image\/svg\+xml,/);
    const svg = decode(url);
    expect(svg).toContain("viewBox='-1 -1 2 2'");
    expect(svg).toContain(`d='${litPath(0.2)}'`);
  });

  it('turns the lit limb to its screen side: limbRotationDeg counts counterclockwise, SVG rotate() clockwise, so it takes the negative', () => {
    // 90 is the left (a waxing moon from Ancud), 270 the right.
    expect(decode(phaseMaskUrl(0.3, 90))).toContain("transform='rotate(-90)'");
    expect(decode(phaseMaskUrl(0.3, 270))).toContain("transform='rotate(-270)'");
  });

  it('is an empty mask at new moon', () => {
    expect(decode(phaseMaskUrl(0, 90))).not.toContain('<path');
  });
});
