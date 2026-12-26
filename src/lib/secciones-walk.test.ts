import { describe, expect, it } from 'vitest';
import { bandInstant, nightSky } from '@/components/secciones/band-sky';
import { approximateSunHours, moonPhase } from './ancud-time';
import { moonSky } from './moon-sky';
import { skyArc, walkLayout, type SunHours, type WalkLayout } from './secciones-walk';

// The page walk of lámina v3 (odd/tasks/fix-puerta-retrato.md L18, L25): the top of the page is the scene hour and the footer 12 h later;
// two fixed bands, each at the hour of its gap, with the sun by day and the real moon or the stars by night.

/** Sun hours of the solstices and an equinox (the artboard's seasonal approximation, the same the HUD falls back to). */
const DECEMBER = approximateSunHours({ year: 2026, month: 12, day: 21 });
const JUNE = approximateSunHours({ year: 2026, month: 6, day: 21 });
const MARCH = approximateSunHours({ year: 2026, month: 3, day: 20 });

const ALL = ['sobre-mi', 'stack', 'proyectos', 'trayectoria', 'contacto', 'pie'];
/** Today's content: no experiences in Strapi, so no Trayectoria. */
const NO_TRAYECTORIA = ['sobre-mi', 'stack', 'proyectos', 'contacto', 'pie'];

const at = (clock: string, sun: SunHours = DECEMBER, ids = ALL): WalkLayout => {
  const [h = 0, m = 0] = clock.split(':').map(Number);
  return walkLayout(h + m / 60, sun, ids);
};
const tones = (layout: WalkLayout) => layout.segments.map((segment) => segment.tone);
const versions = (layout: WalkLayout) => layout.bands.map((band) => `${band.id} ${band.version} ${band.sun ? 'sol' : 'noche'}`);

describe('walkLayout: the sections follow the scene hour', () => {
  it('10:00 in December: light all the way down to the footer, which is past the sunset', () => {
    const layout = at('10:00');
    expect(layout.segments.map((segment) => segment.id)).toEqual(ALL);
    expect(tones(layout)).toEqual(['light', 'light', 'light', 'light', 'light', 'dark']);
  });

  it('18:00: Sobre mí in the evening light, night from Stack down', () => {
    expect(tones(at('18:00'))).toEqual(['light', 'dark', 'dark', 'dark', 'dark', 'dark']);
  });

  it('22:00: night at the top, the morning from Trayectoria down', () => {
    expect(tones(at('22:00'))).toEqual(['dark', 'dark', 'dark', 'light', 'light', 'light']);
  });

  it('05:00: Sobre mí already spans the sunrise, so the whole page is light', () => {
    expect(tones(at('05:00'))).toEqual(['light', 'light', 'light', 'light', 'light', 'light']);
  });

  it('without Trayectoria the stretches are those of the rendered sections', () => {
    const layout = at('10:00', DECEMBER, NO_TRAYECTORIA);
    expect(layout.segments.map((segment) => segment.id)).toEqual(NO_TRAYECTORIA);
    expect(tones(layout)).toEqual(['light', 'light', 'light', 'light', 'dark']);
  });

  it('each segment covers its share of the 12 h, in order and without holes', () => {
    const layout = at('10:00');
    expect(layout.segments[0]?.h0).toBe(10);
    expect(layout.segments.at(-1)?.h1).toBe(22);
    layout.segments.slice(1).forEach((segment, index) => expect(segment.h0).toBe(layout.segments[index]?.h1));
  });

  it('is deterministic: the server and the client get the same colours for the same minute', () => {
    expect(at('13:07')).toEqual(at('13:07'));
    expect(at('13:07').segments[0]?.from).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe('walkLayout: the two bands (L25)', () => {
  it('sit after Stack and after Proyectos, at the hour of their gap, and fade into the colours of the sections around them', () => {
    const layout = at('10:00');
    const [stack, proyectos, next] = [1, 2, 3].map((i) => layout.segments[i]);
    expect(layout.bands.map(({ id, after, hour }) => [id, after, hour])).toEqual([
      ['banda1', 'stack', stack?.h1],
      ['banda2', 'proyectos', proyectos?.h1],
    ]);
    expect(layout.bands[0]).toMatchObject({ above: stack?.to, below: proyectos?.from });
    expect(layout.bands[1]).toMatchObject({ above: proyectos?.to, below: next?.from });
  });

  it('at 10:00 both are the day version; banda1 has the sun on its arc for its hour', () => {
    const layout = at('10:00');
    expect(versions(layout)).toEqual(['banda1 dia sol', 'banda2 dia sol']);
    const hour = layout.bands[0]?.hour ?? 0;
    const expected = skyArc((hour - DECEMBER.sunrise) / (DECEMBER.sunset - DECEMBER.sunrise));
    expect(layout.bands[0]?.sun?.x).toBeCloseTo(expected.x, 9);
    expect(layout.bands[0]?.sun?.y).toBeCloseTo(expected.y, 9);
    expect(layout.bands[0]?.anchor).toBeNull();
  });

  it('banda2 (L30) rests its sun by day and its moon by night on the horizon of its bay, a fixed point of its painting, at any hour', () => {
    // The open water between the left islands and the far hills of banda2-dia.jpg / banda2-noche.jpg (2880 x 1235): x 547 px, y 383 px.
    const BAY = { x: 0.19, y: 0.31 };
    for (const clock of ['05:00', '07:00', '10:00']) {
      const band = at(clock).bands[1];
      expect(band?.version, clock).toBe('dia');
      expect(band?.sun, clock).toEqual(BAY);
      expect(band?.anchor, clock).toEqual(BAY);
    }
    for (const clock of ['18:00', '22:00']) {
      const band = at(clock).bands[1];
      expect(band?.sun, clock).toBeNull();
      expect(band?.anchor, clock).toEqual(BAY);
    }
    // banda1 keeps the arc: its sun moves with the hour.
    expect(at('07:00').bands[0]?.sun).not.toEqual(at('10:00').bands[0]?.sun);
  });

  it('at 18:00 and 22:00 they are at night; near the dawn the two versions blend, as the Hero crossfades its pictures', () => {
    expect(versions(at('18:00'))).toEqual(['banda1 noche noche', 'banda2 noche noche']);
    const late = at('22:00');
    expect(versions(late)).toEqual(['banda1 noche noche', 'banda2 mezcla noche']);
    expect(late.bands[1]?.night).toBeGreaterThan(0.5);
    expect(late.bands[1]?.night).toBeLessThan(1);
    expect(versions(at('05:00'))).toEqual(['banda1 dia sol', 'banda2 dia sol']);
  });

  it('without Trayectoria they are still two, after Stack and after Proyectos', () => {
    expect(at('10:00', DECEMBER, NO_TRAYECTORIA).bands.map((band) => band.after)).toEqual(['stack', 'proyectos']);
  });
});

/** Every quarter of an hour of a day. */
const QUARTERS = Array.from({ length: 96 }, (_, index) => index / 4);
const SEASONS: Array<[string, SunHours]> = [
  ['December', DECEMBER],
  ['June', JUNE],
  ['March', MARCH],
];

describe('walkLayout: rules at every hour', () => {
  for (const [season, sun] of SEASONS) {
    for (const ids of [ALL, NO_TRAYECTORIA]) {
      it(`${season}, ${ids.length} segments: always the two bands, their version matches their night weight, the sun only by day`, () => {
        for (const hour of QUARTERS) {
          const layout = walkLayout(hour, sun, ids);
          expect(layout.bands.map((band) => band.id)).toEqual(['banda1', 'banda2']);
          for (const band of layout.bands) {
            expect(band.night).toBeGreaterThanOrEqual(0);
            expect(band.night).toBeLessThanOrEqual(1);
            expect(band.version, `${hour} h ${band.id}`).toBe(band.night === 0 ? 'dia' : band.night === 1 ? 'noche' : 'mezcla');
            expect(band.sun === null, `${hour} h ${band.id}`).toBe(band.night >= 0.5);
          }
        }
      });
    }
  }
});

// Contrast of the text tokens of each tone (globals.css, design/system.md) on every colour a section paints: its two stops and its middle.
const INK = {
  light: { text: '#0f172a', strong: '#020617', muted: '#475569', accent: '#0a7a61', primary: '#5b44d9' },
  dark: { text: '#e2e8f0', strong: '#f8fafc', muted: '#7f8da0', accent: '#06d6a0', primary: '#a78bfa' },
} as const;
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminance = (hex: string) =>
  rgb(hex)
    .map((v) => v / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * ([0.2126, 0.7152, 0.0722][i] ?? 0), 0);
const ratio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};
const middle = (a: string, b: string) => `#${rgb(a).map((v, i) => Math.round((v + (rgb(b)[i] ?? 0)) / 2).toString(16).padStart(2, '0')).join('')}`;

describe('walkLayout: AA contrast (4.5 : 1) at every hour', () => {
  for (const [season, sun] of SEASONS) {
    for (const ids of [ALL, NO_TRAYECTORIA]) {
      it(`${season}, ${ids.length} segments`, () => {
        let worst = { r: 99, where: '' };
        for (const hour of QUARTERS) {
          for (const segment of walkLayout(hour, sun, ids).segments) {
            for (const background of [segment.from, segment.to, middle(segment.from, segment.to)]) {
              for (const [name, ink] of Object.entries(INK[segment.tone])) {
                const r = ratio(ink, background);
                if (r < worst.r) worst = { r, where: `${hour} h ${segment.id} ${name} on ${background}` };
              }
            }
          }
        }
        expect(worst.r, worst.where).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});

describe('nightSky: the real moon over a night band, or the stars', () => {
  const HOUR = 3_600_000;
  /** Every hour of December 2026. */
  const hours = Array.from({ length: 31 * 24 }, (_, i) => new Date(Date.UTC(2026, 11, 1) + i * HOUR));

  it('the moon above the horizon: its phase sprite, mirrored for Ancud, on its arc between rise and set', () => {
    const full = hours.find((date) => Math.abs(moonPhase(date) - 0.5) < 0.03 && moonSky(date).above && Math.abs(moonSky(date).progress - 0.5) < 0.2);
    if (!full) throw new Error('no full moon up in December 2026');
    const sky = nightSky(full);
    expect(sky).toMatchObject({ kind: 'luna', mirror: true, image: { webp: '/hero/hud/luna-4.webp' } });
    if (sky.kind === 'luna') expect({ x: sky.x, y: sky.y }).toEqual(skyArc(moonSky(full).progress));
  });

  it('the stars when the moon is below the horizon', () => {
    const below = hours.find((date) => Math.abs(moonPhase(date) - 0.5) < 0.03 && !moonSky(date).above);
    if (!below) throw new Error('no full moon down in December 2026');
    expect(nightSky(below)).toEqual({ kind: 'estrellas' });
  });

  it('the stars on a nearly new moon, even with the moon up', () => {
    const nearlyNew = hours.find((date) => Math.min(moonPhase(date), 1 - moonPhase(date)) < 0.02 && moonSky(date).above);
    if (!nearlyNew) throw new Error('no new moon up in December 2026');
    expect(nightSky(nearlyNew)).toEqual({ kind: 'estrellas' });
  });

  it('the development ?luna forces the phase at the apex: 0 (new) gives the stars, 0.25 the first quarter lit on the left', () => {
    const any = new Date('2026-12-22T06:00:00Z');
    expect(nightSky(any, 0)).toEqual({ kind: 'estrellas' });
    expect(nightSky(any, 0.25)).toMatchObject({ kind: 'luna', image: { webp: '/hero/hud/luna-2.webp' }, mirror: true, ...skyArc(0.5) });
  });

  it('bandInstant: the band hour on the Ancud day of the visit (27.5 h at 13:00 on the 21st is 03:30 on the 22nd)', () => {
    expect(bandInstant(new Date('2026-12-21T16:00:00Z'), 27.5).toISOString()).toBe('2026-12-22T06:30:00.000Z');
    // Seconds into the minute do not move it: server and client agree within a minute.
    expect(bandInstant(new Date('2026-12-21T16:00:41Z'), 27.5).toISOString()).toBe('2026-12-22T06:30:00.000Z');
  });
});
