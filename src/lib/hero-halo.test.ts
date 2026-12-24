import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { HERO_FILES } from '@/lib/hero-assets';
import { FRAME_WIDTH, OLD_RECT, edgeSteps, readFrame } from '../../scripts/marea/halo.mjs';

const WIDTH = 1921;
const HEIGHT = 819;

/** A frame of one blue colour (air or water to the check), with `lift` levels added to every channel inside the old rectangle. */
function frame(lift: number) {
  const data = new Uint8Array(WIDTH * HEIGHT * 4);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const inside = x >= OLD_RECT.left && x <= OLD_RECT.right && y >= OLD_RECT.top && y <= OLD_RECT.bottom;
      const i = (y * WIDTH + x) * 4;
      data.set([60, 120, 200, 255].map((v, c) => (c < 3 && inside ? v + lift : v)), i);
    }
  }
  return { data, width: WIDTH, height: HEIGHT };
}

describe('edgeSteps (halo check around the old houses rectangle)', () => {
  const day = frame(0);

  it('a picture without a box sees no step on any edge', () => {
    for (const edge of Object.values(edgeSteps(frame(0), day))) {
      expect(edge.samples).toBeGreaterThan(100);
      expect(edge.median).toBe(0);
      expect(edge.signed).toBe(0);
    }
  });

  it('a lighter box shows on the left, right and top edges with its size and sign', () => {
    const steps = edgeSteps(frame(12), day);
    expect(steps.left.signed).toBeCloseTo(12, 0);
    expect(steps.top.signed).toBeCloseTo(12, 0);
    // The right edge is crossed from the box to the outside, so the same lift reads with the opposite sign.
    expect(steps.right.signed).toBeCloseTo(-12, 0);
    expect(steps.top.median).toBeGreaterThan(8);
  });

  it('skips points that are not air or water in the untouched picture (houses are real edges)', () => {
    const warm = { ...day, data: new Uint8Array(day.data.length).fill(200) };
    expect(edgeSteps(frame(12), warm).left.samples).toBe(0);
  });
});

describe('published tarde and night backgrounds', () => {
  const root = process.cwd();
  /** The measured steps of the owner's original shader at these edges were 4 (left/right) and 16 (top) levels in tarde; a clean picture reads like day.webp itself. */
  const CLEAN = { medianOverControl: 2, signed: 3 };

  for (const phase of ['tarde', 'night'] as const) {
    for (const format of ['webp']) {
      it(`${phase}-1921.${format} has no lighter box around the houses: its steps on the old rectangle's edges are those of the day picture`, async () => {
        // The source is the 3842 px master (M6.3): the control is read in the picture's own 1921 px space, like the published background.
        const day = await readFrame(path.join(root, 'scripts', 'marea', 'source', 'day.webp'), FRAME_WIDTH);
        const control = edgeSteps(day, day);
        const steps = edgeSteps(await readFrame(path.join(root, 'public', 'hero', 'marea', HERO_FILES[phase][1921])), day);
        for (const edge of ['left', 'right', 'top'] as const) {
          expect(steps[edge].samples, edge).toBeGreaterThan(100);
          expect(steps[edge].median, `${edge} median`).toBeLessThanOrEqual(control[edge].median + CLEAN.medianOverControl);
          expect(Math.abs(steps[edge].signed), `${edge} signed`).toBeLessThanOrEqual(CLEAN.signed);
        }
      });
    }
  }
});
