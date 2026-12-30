import { describe, expect, it } from 'vitest';
import { parseSceneOverride } from './scene-override';

describe('?hud (development only)', () => {
  it('starts the clock open or folded', () => {
    expect(parseSceneOverride('?hud=abierto', true).hud).toBe('abierto');
    expect(parseSceneOverride('?hud=Plegado', true).hud).toBe('plegado');
  });

  it('ignores an unknown value without dropping the rest of the override', () => {
    const override = parseSceneOverride('?hud=raro&hora=noche', true);
    expect(override.hud).toBeUndefined();
    expect(override.time?.phase).toBe('noche');
  });

  it('reads the forced moon phase, as the moon layer does', () => {
    expect(parseSceneOverride('?luna=llena', true).moon).toBe(0.5);
    expect(parseSceneOverride('?luna=0.25', true).moon).toBe(0.25);
    expect(parseSceneOverride('?luna=x', true).moon).toBeUndefined();
  });

  it('is empty outside development', () => {
    expect(parseSceneOverride('?hud=abierto&luna=llena', false)).toEqual({});
  });
});

describe('?hero=v2 (development only)', () => {
  it('selects the new desktop hero', () => {
    expect(parseSceneOverride('?hero=v2', true).hero).toBe('v2');
    expect(parseSceneOverride('?hero=V2&hora=noche', true)).toMatchObject({ hero: 'v2', time: { phase: 'noche' } });
  });

  it('ignores any other value, and leaves the rest of the override alone', () => {
    expect(parseSceneOverride('?hero=v3', true).hero).toBeUndefined();
    expect(parseSceneOverride('?hero=', true).hero).toBeUndefined();
    expect(parseSceneOverride('?hero=v3&hud=abierto', true).hud).toBe('abierto');
    expect(parseSceneOverride('?hora=noche', true).hero).toBeUndefined();
  });

  it('is ignored in production', () => {
    expect(parseSceneOverride('?hero=v2', false)).toEqual({});
  });
});
