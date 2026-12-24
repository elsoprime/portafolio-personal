import { describe, expect, it } from 'vitest';
import { HERO_ASSETS, HERO_FILES } from '@/lib/hero-assets';
import { HERO_MEDIA, heroImage, heroSizes } from '@/lib/hero-image';

const FILES: Readonly<Record<string, Readonly<Record<number, string>>>> = HERO_FILES;
const HASHED = (phase: string, width: number): RegExp => new RegExp(`^/hero/marea/${phase}-${width}\\.[0-9a-f]{8}\\.webp$`);

describe('heroImage', () => {
  it('offers every width (960, 1921, 2560, 3840) to screens wider than a phone, only 960 and 1921 to phones, and the 1921 picture as the src', () => {
    const image = heroImage('day');
    expect(image.srcSet).toBe([960, 1921, 2560, 3840].map((w) => `/hero/marea/${FILES.day?.[w] ?? ''} ${w}w`).join(', '));
    expect(image.phoneSrcSet).toBe([960, 1921].map((w) => `/hero/marea/${FILES.day?.[w] ?? ''} ${w}w`).join(', '));
    expect(image.src).toMatch(HASHED('day', 1921));
    expect(image.phoneSrcSet).not.toMatch(/-(2560|3840)\./);
    expect(image).toMatchObject({ width: HERO_ASSETS.width, height: HERO_ASSETS.height });
  });

  it('names the backgrounds by time of day, with the content hash of the manifest', () => {
    expect(heroImage('tarde').src).toMatch(HASHED('tarde', 1921));
    expect(heroImage('night').srcSet).toContain(`/hero/marea/${FILES.night?.[3840] ?? 'missing'} 3840w`);
    for (const w of [960, 1921, 2560, 3840]) expect(heroImage('night').srcSet.split(', ').find((c) => c.endsWith(` ${w}w`))).toMatch(new RegExp(`^/hero/marea/night-${w}\\.[0-9a-f]{8}\\.webp ${w}w$`));
  });

  it('splits the screens at 900 px with two complementary media queries (the <source> and the preloads share them)', () => {
    expect(HERO_MEDIA).toEqual({ wide: '(min-width: 901px)', phone: '(max-width: 900px)' });
  });
});

describe('heroSizes', () => {
  it('is the picture width of artLayout: cover capped at the width that fits the houses, and the aspect term floored like the hero container (`.hero` is max(700px, 100vh) tall and container-type: size), so a short viewport is not offered a smaller picture than it renders', () => {
    // On a 537x334 window (hero height floored to 700px) the box is about 1115px wide: the old sizes resolved to 783px there and the browser picked day-960.webp for it (the pixelated palafitos).
    expect(heroSizes()).toMatch(/^max\(100vw, min\(max\(100vw, max\(1641\.9px, 234\.6vh\)\), 2\d\d\.\dvw\)\)$/);
  });
});
