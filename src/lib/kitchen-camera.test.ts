import { describe, expect, it } from 'vitest';
import {
  CAMERA_START,
  PITCH_MAX,
  PITCH_MIN,
  VIEW_AT,
  ZONE_OF_WALL,
  clampCamera,
  destinationsFor,
  directionLabel,
  dragTurn,
  focalLength,
  glideCamera,
  glideDuration,
  keyTurn,
  normalizeYaw,
  turnCamera,
  turnDistance,
  zoneLabel,
  zoneOf,
} from './kitchen-camera';

/**
 * The camera of the first-person kitchen (M7, cocina definitiva): a fixed point of view that only looks around the four
 * painted walls (window, left, right and exit). Pure geometry: yaw/pitch in degrees; the yaw goes all the way round.
 */

describe('the views and the limits', () => {
  it('looks straight at the window at the start; the four views face the four walls', () => {
    expect(CAMERA_START).toEqual({ yaw: 0, pitch: 0 });
    expect(VIEW_AT).toEqual({ left: -90, center: 0, right: 90, exit: 180 });
    expect([PITCH_MIN, PITCH_MAX]).toEqual([-8, 9]);
  });
});

describe('normalizeYaw', () => {
  it('keeps the yaw in (-180, 180]: the exit wall is 180 whichever way the visitor came', () => {
    expect(normalizeYaw(0)).toBe(0);
    expect(normalizeYaw(180)).toBe(180);
    expect(normalizeYaw(-180)).toBe(180);
    expect(normalizeYaw(184)).toBe(-176);
    expect(normalizeYaw(-184)).toBe(176);
    expect(normalizeYaw(450)).toBe(90);
    expect(normalizeYaw(-90)).toBe(-90);
  });
});

describe('clampCamera / turnCamera', () => {
  it('keeps pitch within -8°…9° and leaves the yaw to wrap', () => {
    expect(clampCamera({ yaw: 500, pitch: 90 })).toEqual({ yaw: 140, pitch: 9 });
    expect(clampCamera({ yaw: -40, pitch: -90 })).toEqual({ yaw: -40, pitch: -8 });
    expect(clampCamera({ yaw: 12, pitch: 3 })).toEqual({ yaw: 12, pitch: 3 });
  });

  it('adds the turn to the camera, wraps the yaw and clamps the pitch, without touching the input', () => {
    const camera = { yaw: 178, pitch: 8 };
    expect(turnCamera(camera, 4, 5)).toEqual({ yaw: -178, pitch: 9 });
    expect(turnCamera({ yaw: 0, pitch: 0 }, -4, -2)).toEqual({ yaw: -4, pitch: -2 });
    expect(camera).toEqual({ yaw: 178, pitch: 8 });
  });
});

describe('zoneOf / directionLabel', () => {
  it('is the wall the view is closest to; the corners belong to the walls on their side of ±45° and ±135°', () => {
    expect(zoneOf(0)).toBe('center');
    expect(zoneOf(45)).toBe('center');
    expect(zoneOf(45.1)).toBe('right');
    expect(zoneOf(90)).toBe('right');
    expect(zoneOf(135)).toBe('right');
    expect(zoneOf(135.1)).toBe('exit');
    expect(zoneOf(180)).toBe('exit');
    expect(zoneOf(-135.1)).toBe('exit');
    expect(zoneOf(-135)).toBe('left');
    expect(zoneOf(-90)).toBe('left');
    expect(zoneOf(-45.1)).toBe('left');
    expect(zoneOf(-45)).toBe('center');
  });

  it('names where the visitor is looking', () => {
    expect(directionLabel(0)).toBe('Frente · ventana');
    expect(directionLabel(-90)).toBe('Pared izquierda · tallas');
    expect(directionLabel(90)).toBe('Pared derecha · telar');
    expect(directionLabel(180)).toBe('Salida · puerta');
    expect(directionLabel(-178)).toBe('Salida · puerta');
    expect(directionLabel(45)).toBe('Esquina');
    expect(directionLabel(-135)).toBe('Esquina');
  });
});

describe('destinationsFor / zoneLabel', () => {
  it('goes round: from every wall there is a way to the left and a way to the right', () => {
    expect(destinationsFor('center')).toEqual(['left', 'right']);
    expect(destinationsFor('right')).toEqual(['center', 'exit']);
    expect(destinationsFor('exit')).toEqual(['right', 'left']);
    expect(destinationsFor('left')).toEqual(['exit', 'center']);
  });

  it('labels each destination', () => {
    expect(zoneLabel('left')).toBe('Ver las tallas');
    expect(zoneLabel('center')).toBe('Volver a la ventana');
    expect(zoneLabel('right')).toBe('Ver el telar');
    expect(zoneLabel('exit')).toBe('Ver la puerta');
  });
});

describe('turnDistance', () => {
  it('is the shortest signed turn to a view, going round the back when that is shorter', () => {
    expect(turnDistance(0, 'right')).toBe(90);
    expect(turnDistance(0, 'left')).toBe(-90);
    expect(turnDistance(170, 'left')).toBe(100);
    expect(turnDistance(-170, 'right')).toBe(-100);
    expect(turnDistance(90, 'exit')).toBe(90);
    expect(turnDistance(-90, 'exit')).toBe(-90);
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
  const from = { yaw: 0, pitch: 6 };

  it('starts where the camera is and lands exactly on the view with the head level', () => {
    expect(glideCamera(from, 'left', 0)).toEqual(from);
    expect(glideCamera(from, 'left', 1)).toEqual({ yaw: -90, pitch: 0 });
    expect(glideCamera(from, 'right', 1)).toEqual({ yaw: 90, pitch: 0 });
    expect(glideCamera({ yaw: 90, pitch: 0 }, 'exit', 1)).toEqual({ yaw: 180, pitch: 0 });
  });

  it('eases with a smoothstep: slow at the ends, half way at the middle', () => {
    const middle = glideCamera(from, 'right', 0.5);
    expect(middle.yaw).toBeCloseTo(45);
    expect(middle.pitch).toBeCloseTo(3);
    expect(glideCamera(from, 'right', 0.1).yaw).toBeLessThan(9);
  });

  it('takes the short way round: from the left wall to the exit the yaw runs through -135, not through the window', () => {
    const middle = glideCamera({ yaw: -90, pitch: 0 }, 'exit', 0.5);
    expect(middle.yaw).toBeCloseTo(-135);
    expect(glideCamera({ yaw: -90, pitch: 0 }, 'exit', 1).yaw).toBe(180);
  });

  it('clamps the progress to 0…1', () => {
    expect(glideCamera(from, 'left', 7)).toEqual({ yaw: -90, pitch: 0 });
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

describe('the words of another room (labels)', () => {
  const labels = {
    direction: { center: 'Frente · escritorio', left: 'Izquierda · cama', right: 'Derecha · libros', exit: 'Salida · vitrina' },
    corner: 'Rincón',
    turn: { left: 'Ver la cama', center: 'Volver al escritorio', right: 'Ver los libros', exit: 'Ver la vitrina' },
  } as const;

  it('names the walls and the corners with the room’s own words, at the same angles as the kitchen', () => {
    expect(directionLabel(0, labels)).toBe('Frente · escritorio');
    expect(directionLabel(-90, labels)).toBe('Izquierda · cama');
    expect(directionLabel(90, labels)).toBe('Derecha · libros');
    expect(directionLabel(-178, labels)).toBe('Salida · vitrina');
    expect(directionLabel(45, labels)).toBe('Rincón');
  });

  it('labels the turn buttons with them; without labels the kitchen’s words stay', () => {
    expect(zoneLabel('right', labels)).toBe('Ver los libros');
    expect(zoneLabel('exit', labels)).toBe('Ver la vitrina');
    expect(zoneLabel('exit')).toBe('Ver la puerta');
  });

  it('maps each wall of the box to the zone that faces it', () => {
    expect(ZONE_OF_WALL).toEqual({ frente: 'center', izquierda: 'left', derecha: 'right', salida: 'exit' });
  });
});
