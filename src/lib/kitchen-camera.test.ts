import { describe, expect, it } from 'vitest';
import {
  CAMERA_START,
  PITCH_MAX,
  PITCH_MIN,
  VIEW_AT,
  YAW_LIMIT,
  clampCamera,
  destinationsFor,
  directionLabel,
  dragTurn,
  focalLength,
  glideCamera,
  glideDuration,
  keyTurn,
  turnCamera,
  zoneOf,
  zoneLabel,
} from './kitchen-camera';

/**
 * The camera of the first-person kitchen (M7, prototype cocina-pala.html): a fixed point of view that only looks around.
 * Pure geometry: yaw/pitch in degrees, three views (left wall, window, right wall) and the glide between them.
 */

describe('the views and the limits', () => {
  it('looks at the window at the start, and the three views are the prototype ones', () => {
    expect(CAMERA_START).toEqual({ yaw: -3, pitch: 0 });
    expect(VIEW_AT).toEqual({ left: -86, center: -3, right: 87 });
    expect([YAW_LIMIT, PITCH_MIN, PITCH_MAX]).toEqual([105, -8, 9]);
  });
});

describe('clampCamera / turnCamera', () => {
  it('keeps yaw within ±105° and pitch within -8°…9°', () => {
    expect(clampCamera({ yaw: 500, pitch: 90 })).toEqual({ yaw: 105, pitch: 9 });
    expect(clampCamera({ yaw: -500, pitch: -90 })).toEqual({ yaw: -105, pitch: -8 });
    expect(clampCamera({ yaw: 12, pitch: 3 })).toEqual({ yaw: 12, pitch: 3 });
  });

  it('adds the turn to the camera and clamps the result, without touching the input', () => {
    const camera = { yaw: 100, pitch: 8 };
    expect(turnCamera(camera, 10, 5)).toEqual({ yaw: 105, pitch: 9 });
    expect(turnCamera({ yaw: 0, pitch: 0 }, -4, -2)).toEqual({ yaw: -4, pitch: -2 });
    expect(camera).toEqual({ yaw: 100, pitch: 8 });
  });
});

describe('zoneOf / directionLabel', () => {
  it('is left under -47°, right over 47° and the window in between (the edges belong to the window)', () => {
    expect(zoneOf(-86)).toBe('left');
    expect(zoneOf(-47.1)).toBe('left');
    expect(zoneOf(-47)).toBe('center');
    expect(zoneOf(-3)).toBe('center');
    expect(zoneOf(47)).toBe('center');
    expect(zoneOf(47.1)).toBe('right');
    expect(zoneOf(87)).toBe('right');
  });

  it('names where the visitor is looking, with the prototype thresholds', () => {
    expect(directionLabel(-86)).toBe('Pared izquierda · tallas');
    expect(directionLabel(-50)).toBe('Esquina · fogón');
    expect(directionLabel(-3)).toBe('Frente · ventana');
    expect(directionLabel(50)).toBe('Esquina · alacena');
    expect(directionLabel(87)).toBe('Pared derecha · puerta');
  });
});

describe('destinationsFor / zoneLabel', () => {
  it('offers the left and right destinations from the window, only the way back from a wall', () => {
    expect(destinationsFor('center')).toEqual(['left', 'right']);
    expect(destinationsFor('left')).toEqual([null, 'center']);
    expect(destinationsFor('right')).toEqual(['center', null]);
  });

  it('labels each destination with the prototype text', () => {
    expect(zoneLabel('left')).toBe('Ver las tallas');
    expect(zoneLabel('center')).toBe('Volver a la ventana');
    expect(zoneLabel('right')).toBe('Ver puerta');
  });
});

describe('glideDuration', () => {
  it('scales with the angle between 340 and 830 ms', () => {
    expect(glideDuration(10, false)).toBe(340);
    expect(glideDuration(-50, false)).toBeCloseTo(425);
    expect(glideDuration(90, false)).toBe(765);
    expect(glideDuration(173, false)).toBe(830);
  });

  it('is instant with reduced motion', () => {
    expect(glideDuration(173, true)).toBe(0);
  });
});

describe('glideCamera', () => {
  const from = { yaw: -3, pitch: 6 };

  it('starts where the camera is and lands exactly on the view with the head level', () => {
    expect(glideCamera(from, 'left', 0)).toEqual(from);
    expect(glideCamera(from, 'left', 1)).toEqual({ yaw: -86, pitch: 0 });
    expect(glideCamera(from, 'right', 1)).toEqual({ yaw: 87, pitch: 0 });
  });

  it('eases with a smoothstep: slow at the ends, half way at the middle', () => {
    const middle = glideCamera(from, 'right', 0.5);
    expect(middle.yaw).toBeCloseTo(-3 + (87 + 3) / 2);
    expect(middle.pitch).toBeCloseTo(3);
    expect(glideCamera(from, 'right', 0.1).yaw).toBeLessThan(-3 + 90 * 0.1);
  });

  it('clamps the progress to 0…1', () => {
    expect(glideCamera(from, 'left', 7)).toEqual({ yaw: -86, pitch: 0 });
    expect(glideCamera(from, 'left', -2)).toEqual(from);
  });
});

describe('keyTurn', () => {
  it('maps the arrows to yaw (4°) and pitch (2°) and ignores other keys', () => {
    expect(keyTurn('ArrowLeft')).toEqual([-4, 0]);
    expect(keyTurn('ArrowRight')).toEqual([4, 0]);
    expect(keyTurn('ArrowUp')).toEqual([0, 2]);
    expect(keyTurn('ArrowDown')).toEqual([0, -2]);
    expect(keyTurn('a')).toBeNull();
    expect(keyTurn('Home')).toBeNull();
  });
});

describe('dragTurn', () => {
  it('turns 100° per room width, with the width kept between 360 and 900 px, and pitch at 0.6 of the yaw rate', () => {
    expect(dragTurn(90, 0, 900)).toEqual([10, 0]);
    expect(dragTurn(100, 50, 1440)).toEqual([100 * (100 / 900), 50 * (100 / 900) * 0.6]);
    const [yaw, pitch] = dragTurn(36, 36, 300);
    expect(yaw).toBeCloseTo(10);
    expect(pitch).toBeCloseTo(6);
  });
});

describe('focalLength', () => {
  it('fits a 76° horizontal view in a wide room and the full height in a tall one', () => {
    expect(focalLength(1440, 900)).toBeCloseTo(1440 / (2 * Math.tan((38 * Math.PI) / 180)));
    expect(focalLength(390, 844)).toBeCloseTo(844 / 1.08);
  });
});
