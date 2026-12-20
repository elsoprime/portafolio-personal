import { describe, expect, it } from 'vitest';
import { clampNudge, dragNudge, keyNudge, nudgedOverview, overviewCamera } from './camera';

describe('camera nudge (look around)', () => {
  it('clamps the look-around to ±0.3 rad sideways and -0.08..0.1 rad vertically', () => {
    expect(clampNudge({ theta: 5, phi: 5 })).toEqual({ theta: 0.3, phi: 0.1 });
    expect(clampNudge({ theta: -5, phi: -5 })).toEqual({ theta: -0.3, phi: -0.08 });
    expect(clampNudge({ theta: 0.1, phi: 0.02 })).toEqual({ theta: 0.1, phi: 0.02 });
  });

  it('turns a drag into a nudge: dragging right looks left, dragging down looks up', () => {
    const start = { theta: 0, phi: 0 };
    expect(dragNudge(start, 100, 0, 1000, 600).theta).toBeCloseTo(-0.12, 10);
    expect(dragNudge(start, -100, 0, 1000, 600).theta).toBeCloseTo(0.12, 10);
    expect(dragNudge(start, 0, 60, 1000, 600).phi).toBeCloseTo(0.05, 10);
    expect(dragNudge(start, 100000, 100000, 1000, 600)).toEqual({ theta: -0.3, phi: 0.1 });
  });

  it('moves with the arrow keys in steps and stays within the limits; other keys do nothing', () => {
    expect(keyNudge({ theta: 0, phi: 0 }, 'ArrowLeft')).toEqual({ theta: -0.06, phi: 0 });
    expect(keyNudge({ theta: 0, phi: 0 }, 'ArrowRight')).toEqual({ theta: 0.06, phi: 0 });
    expect(keyNudge({ theta: 0, phi: 0 }, 'ArrowUp')).toEqual({ theta: 0, phi: 0.03 });
    expect(keyNudge({ theta: 0, phi: 0 }, 'ArrowDown')).toEqual({ theta: 0, phi: -0.03 });
    expect(keyNudge({ theta: 0.3, phi: 0.1 }, 'ArrowRight')).toEqual({ theta: 0.3, phi: 0.1 });
    expect(keyNudge({ theta: 0, phi: 0 }, 'a')).toBeNull();
  });

  it('adds the nudge to the overview framing and keeps the camera pitch in range', () => {
    const base = overviewCamera(1.6);
    const rig = nudgedOverview(1.6, { theta: 0.1, phi: 0.05 });
    expect(rig.theta).toBeCloseTo(base.theta + 0.1, 10);
    expect(rig.phi).toBeCloseTo(base.phi + 0.05, 10);
    expect(rig.radius).toBe(base.radius);
    expect(nudgedOverview(1.6, { theta: 0, phi: 0 })).toEqual(base);
    expect(nudgedOverview(1.6, { theta: 0, phi: 9 }).phi).toBe(0.32);
  });
});
