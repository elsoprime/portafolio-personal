import { describe, expect, it } from 'vitest';
import { REST_RELIEF, RELIEF, TAP_POSES, nextTapPose, reliefFromPointer } from '@/lib/kitchen-relief';

const BOX = { width: 200, height: 300 };

describe('reliefFromPointer', () => {
  it('is flat at the centre of the figure, with the shadow at rest', () => {
    const relief = reliefFromPointer({ x: 100, y: 150 }, BOX);
    expect(relief.rotateX).toBeCloseTo(0);
    expect(relief.rotateY).toBeCloseTo(0);
    expect(relief.shadowX).toBeCloseTo(0);
    expect(relief.shadowY).toBeCloseTo(REST_RELIEF.shadowY);
  });

  it('tilts toward the pointer: right turns the right side away, top lifts the top away', () => {
    const right = reliefFromPointer({ x: 200, y: 150 }, BOX);
    expect(right.rotateY).toBeCloseTo(RELIEF.maxTilt);
    const top = reliefFromPointer({ x: 100, y: 0 }, BOX);
    expect(top.rotateX).toBeCloseTo(RELIEF.maxTilt);
  });

  it('moves the shadow the other way and by its own amount, not the figure tilt', () => {
    const right = reliefFromPointer({ x: 200, y: 150 }, BOX);
    expect(right.shadowX).toBeLessThan(0);
    expect(Math.abs(right.shadowX)).not.toBeCloseTo(right.rotateY);
    const top = reliefFromPointer({ x: 100, y: 0 }, BOX);
    expect(top.shadowY).toBeGreaterThan(REST_RELIEF.shadowY);
  });

  it('clamps a pointer outside the box and survives an empty box', () => {
    expect(reliefFromPointer({ x: 9000, y: -9000 }, BOX).rotateY).toBeCloseTo(RELIEF.maxTilt);
    expect(reliefFromPointer({ x: 9000, y: -9000 }, BOX).rotateX).toBeCloseTo(RELIEF.maxTilt);
    expect(reliefFromPointer({ x: 5, y: 5 }, { width: 0, height: 0 })).toEqual(REST_RELIEF);
  });
});

describe('nextTapPose', () => {
  it('cycles through the preset poses and wraps, always inside the tilt limit', () => {
    expect(TAP_POSES.length).toBeGreaterThan(1);
    let index = -1;
    const seen: number[] = [];
    for (let step = 0; step < TAP_POSES.length + 1; step++) {
      const next = nextTapPose(index);
      index = next.index;
      seen.push(index);
      expect(Math.abs(next.relief.rotateX)).toBeLessThanOrEqual(RELIEF.maxTilt);
      expect(Math.abs(next.relief.rotateY)).toBeLessThanOrEqual(RELIEF.maxTilt);
    }
    expect(seen[0]).toBe(0);
    expect(seen[TAP_POSES.length]).toBe(0);
  });
});
