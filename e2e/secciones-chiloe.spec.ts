import { expect, test, type Locator, type Page } from '@playwright/test';
import { hud, openHero } from './hero-helpers';

// Sections under the Hero in the Chiloé style (odd/tasks/fix-puerta-retrato.md T3, láminas 03/04 v2 and 05/06 v3): A the page follows the
// scene hour with its bands, B carved titles, C stack in tejuelas with burned marks, E trayectoria on a rope, and the entrance of every
// section (owner, 2026-12-26).

test.setTimeout(90_000);

/** 2026-12-21 13:00 in Ancud (UTC-3), the instant the e2e server renders at (HERO_SCENE_NOW): a client clock there sees the server's minute. */
const SERVER_NOW = new Date('2026-12-21T16:00:00Z');

// The page follows the client's clock after hydration: pinned to the server's minute, what the server painted stays (no swap mid-test).
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: SERVER_NOW });
});

const sections = (page: Page) => page.locator('#contenido > section');
const centreTime = (page: Page) => page.locator('.hud-centro .hud-hora');

/** Scroll so the element is whole in the middle of the viewport (its entrance range ends once it has fully entered). */
const bringIntoView = (target: Locator) => target.evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));

/** The final state of an entrance: opaque and in place (no transform, translate, rotate or scale left over). */
async function expectRevealed(target: Locator, timeout = 5_000) {
  await expect
    .poll(
      () =>
        target.evaluate((element) => {
          const style = getComputedStyle(element);
          // A finished rotate or translate may compute to its zero (0deg, 0px) instead of none: the same place.
          const rest = (value: string) => (/^(0deg|0px|0px 0px|1)$/.test(value) ? 'none' : value);
          return [style.opacity, style.transform, rest(style.translate), rest(style.rotate), rest(style.scale)].join(' ');
        }),
      { timeout },
    )
    .toBe('1 none none none none');
}

/**
 * One element per entrance kind on the page: plaques, the tejuela courses, the project cards, a band, the rope's buoys, Contacto, the
 * footer. Trayectoria and Contacto are content (Strapi experiences, the profile's GitHub url): checked when the page has them.
 */
async function revealTargets(page: Page): Promise<Locator[]> {
  const targets = [
    page.locator('#sobre-mi .plaque'),
    page.locator('#sobre-mi .solve > li').last(),
    page.locator('#stack .plaque'),
    page.locator('#stack .course').first(),
    page.locator('#stack .course').last(),
    page.locator('#proyectos .plaque'),
    page.locator('#proyectos .project-grid > *').first(),
    page.locator('[data-banda] > picture img').filter({ visible: true }).first(),
    page.locator('#trayectoria .plaque'),
    page.locator('#trayectoria .knot').last(),
    page.locator('#contacto .plaque'),
    page.locator('#contacto .contact-big'),
    page.locator('footer > span').last(),
  ];
  const present: Locator[] = [];
  for (const target of targets) if ((await target.count()) > 0) present.push(target);
  expect(present.length).toBeGreaterThanOrEqual(9);
  return present;
}

async function expectEverySectionRevealsOnScroll(page: Page) {
  for (const target of await revealTargets(page)) {
    await bringIntoView(target);
    await expectRevealed(target);
  }
}

/** sRGB colour of a computed CSS colour (`rgb()`, `rgba()`, `color(srgb …)` or `#rrggbb`). */
function parseColor(value: string): [number, number, number] {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value.trim());
  if (hex) return [parseInt(hex[1] ?? '0', 16), parseInt(hex[2] ?? '0', 16), parseInt(hex[3] ?? '0', 16)];
  const srgb = /color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/.exec(value);
  if (srgb) return [Number(srgb[1]) * 255, Number(srgb[2]) * 255, Number(srgb[3]) * 255];
  const rgb = /rgba?\(([\d.]+),? ([\d.]+),? ([\d.]+)/.exec(value);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  throw new Error(`unparsed colour ${value}`);
}
const luminance = (rgb: [number, number, number]) => {
  const [r, g, b] = rgb.map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(parseColor(a)), luminance(parseColor(b))].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};
const middle = (a: string, b: string) => {
  const [x, y] = [parseColor(a), parseColor(b)];
  return `rgb(${x.map((v, i) => Math.round((v + (y[i] ?? 0)) / 2)).join(', ')})`;
};

type WalkState = {
  segments: Array<{ id: string; tone: string; from: string; to: string }>;
  bands: Array<{ id: string; version: string; astro: string; night: number }>;
};

/** The walk as the page shows it: each segment's tone and target colours (its inline variables), and each band's version and sky. */
const walkState = (page: Page): Promise<WalkState> =>
  page.evaluate(() => ({
    segments: Array.from(document.querySelectorAll<HTMLElement>('[data-walk]')).map((element) => ({
      id: element.dataset.walk ?? '',
      tone: element.dataset.tone ?? '',
      from: element.style.getPropertyValue('--from'),
      to: element.style.getPropertyValue('--to'),
    })),
    bands: Array.from(document.querySelectorAll<HTMLElement>('[data-banda]')).map((band) => ({
      id: band.dataset.banda ?? '',
      version: band.dataset.version ?? '',
      astro: band.dataset.astro ?? '',
      night: Number(band.style.getPropertyValue('--band-night')),
    })),
  }));

test.describe('B · carved titles', () => {
  test('every section title sits on a wooden plaque with its number on a tejuela: 01 to 04 and «_» for Contacto, as in the navbar', async ({ page }) => {
    await page.goto('/');
    const count = await sections(page).count();
    expect(count).toBeGreaterThanOrEqual(3);
    const numbers = await sections(page).evaluateAll((list) =>
      list.map((section) => [section.id, section.querySelector('.plaque .tejuela-num')?.textContent, section.querySelector('.plaque h2')?.id]),
    );
    // Fixed numbers (L18): they do not move up when Trayectoria is hidden; Contacto is the terminal cursor.
    const NUM: Record<string, string> = { 'sobre-mi': '01', stack: '02', proyectos: '03', trayectoria: '04', contacto: '_' };
    expect(numbers).toEqual(numbers.map(([id]) => [id, NUM[id ?? ''], `t-${id}`]));
    const nav = await page.locator('nav[aria-label="Principal"] a .num').allTextContents();
    expect(nav).toEqual(numbers.map(([, num]) => (num === '_' ? '_' : `${num}.`)));
    if (numbers.some(([id]) => id === 'contacto')) {
      await expect(page.locator('#contacto .plaque .tejuela-num')).toHaveText('_');
      await expect(page.locator('nav[aria-label="Principal"] a[href="/#contacto"]')).toHaveText('_Contacto');
    }
    // The number is decoration: the heading is named by its title alone.
    await expect(page.getByRole('heading', { level: 2, name: 'Proyectos', exact: true })).toBeVisible();
    await expect(page.locator('.tejuela-num').first()).toHaveAttribute('aria-hidden', 'true');
  });
});

test.describe('C · stack in tejuelas', () => {
  test('each technology is a tejuela button that turns to the project count and names on tap and keeps aria-pressed', async ({ page }) => {
    await page.goto('/');
    // The fixed wall is the fallback for a profile without skills; with skills the wall comes from the CMS (e2e/stack-desde-cms.spec.ts).
    test.skip((await page.locator('#g-skills-0').count()) > 0, 'the profile has skills: the Stack comes from the CMS');
    await expect(page.locator('#stack .course')).toHaveCount(5);
    const tejuelas = page.locator('#stack button.tj');
    await expect(tejuelas).toHaveCount(14);
    await expect(page.locator('#stack button.tj[aria-pressed="false"]')).toHaveCount(14);
    const nextjs = tejuelas.first();
    await expect(nextjs).toHaveAccessibleName('Next.js 2 proyectos SaaS, este portafolio');
    await expect(tejuelas.nth(1)).toHaveAccessibleName('TypeScript 1 proyecto SaaS (frontend y API)');
    await expect(page.locator('#stack .course').first().locator('.course-label')).toContainText('Interfaces y sitios · 4');

    await bringIntoView(nextjs);
    await nextjs.click();
    await expect(nextjs).toHaveAttribute('aria-pressed', 'true');
    await page.mouse.move(0, 0);
    await expect.poll(() => nextjs.locator('.tj-in').evaluate((element) => new DOMMatrix(getComputedStyle(element).transform).m11)).toBeCloseTo(-1, 2);
    await expect(nextjs.locator('.back b')).toHaveText('2 proyectos');
    await expect(nextjs.locator('.back small')).toHaveText('SaaS, este portafolio');
    await nextjs.click();
    await expect(nextjs).toHaveAttribute('aria-pressed', 'false');
    await page.mouse.move(0, 0);
    await expect.poll(() => nextjs.locator('.tj-in').evaluate((element) => new DOMMatrix(getComputedStyle(element).transform).m11)).toBeCloseTo(1, 2);
  });

  test('the front carries the official mark burned into the paint (a monogram for Swing and the AI illustration) and the name', async ({ page }) => {
    await page.goto('/');
    // The fixed wall is the fallback for a profile without skills; with skills the wall comes from the CMS (e2e/stack-desde-cms.spec.ts).
    test.skip((await page.locator('#g-skills-0').count()) > 0, 'the profile has skills: the Stack comes from the CMS');
    const fronts = page.locator('#stack button.tj .front');
    await expect(fronts).toHaveCount(14);
    const marks = await fronts.evaluateAll((list) =>
      list.map((front) => {
        const burn = front.querySelector('svg.burn');
        const href = burn?.querySelector('use')?.getAttribute('href') ?? null;
        const defined = href ? Boolean(document.querySelector(`symbol${href} path`)?.getAttribute('d')) : true;
        const g = burn?.querySelector('g');
        return {
          name: front.querySelector('b')?.textContent ?? '',
          mark: href ?? burn?.querySelector('text')?.textContent ?? null,
          defined,
          hidden: burn?.getAttribute('aria-hidden') ?? null,
          // The burn filter of its ink: dark wood on the light paints, pale scorch on the dark ones.
          filter: g ? getComputedStyle(g).filter : '',
        };
      }),
    );
    expect(marks.map(({ name, mark }) => `${name} ${mark}`)).toEqual([
      'Next.js #si-nextjs',
      'TypeScript #si-typescript',
      'Tailwind CSS #si-tailwindcss',
      'Astro #si-astro',
      'Node.js #si-nodejs',
      'Express #si-express',
      'MongoDB #si-mongodb',
      'Strapi #si-strapi',
      'WordPress #si-wordpress',
      'Java #si-openjdk',
      'Swing Sw',
      'Next.js #si-nextjs',
      'Strapi #si-strapi',
      'Ilustración IA IA',
    ]);
    for (const { name, defined, hidden, filter } of marks) {
      expect(defined, name).toBe(true);
      expect(hidden, name).toBe('true');
      expect(filter, name).toMatch(/url\("?#burn-[ld]"?\)/);
    }
    // Each mark is defined once in the sprite.
    await expect(page.locator('#stack symbol[id^="si-"]')).toHaveCount(10);
  });

  test('the tejuelas are reachable with Tab: focus turns one, Space pins it, Tab goes to the next', async ({ page }) => {
    await page.goto('/');
    await page.locator('#t-stack').focus();
    await page.keyboard.press('Tab');
    const first = page.locator('#stack button.tj').first();
    await expect(first).toBeFocused();
    await expect.poll(() => first.locator('.tj-in').evaluate((element) => new DOMMatrix(getComputedStyle(element).transform).m11)).toBeCloseTo(-1, 2);
    await page.keyboard.press('Space');
    await expect(first).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Tab');
    await expect(page.locator('#stack button.tj').nth(1)).toBeFocused();
  });

  test('with reduced motion a tejuela turns at once, without the flip', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const first = page.locator('#stack button.tj').first();
    await expect(first.locator('.tj-in')).toHaveCSS('transition-duration', '0s');
    await bringIntoView(first);
    await first.click();
    await page.mouse.move(0, 0);
    expect(await first.locator('.tj-in').evaluate((element) => new DOMMatrix(getComputedStyle(element).transform).m11)).toBeCloseTo(-1, 2);
  });
});

test.describe('E · trayectoria on a rope', () => {
  test('shows only with Strapi experiences (never invented); with them, buoys on a rope and «actualidad» marks the current one', async ({ page }) => {
    await page.goto('/');
    const section = page.locator('#trayectoria');
    if ((await section.count()) === 0) {
      // Strapi has no experiences: no section, no nav link, no rope anywhere.
      await expect(page.locator('nav[aria-label="Principal"] a[href="/#trayectoria"]')).toHaveCount(0);
      await expect(page.locator('.rope, .knot')).toHaveCount(0);
      return;
    }
    await expect(section.locator('.rope')).toHaveCount(1);
    const knots = section.locator('.knot');
    expect(await knots.count()).toBeGreaterThan(0);
    await expect(section.locator('.knot .buoy')).toHaveCount(await knots.count());
    for (const now of await section.locator('.knot.is-now').all()) await expect(now.locator('.badge')).toContainText('actualidad');
    const rope = (await section.locator('.rope').boundingBox()) ?? { x: 0, width: 0 };
    const ropeX = rope.x + rope.width / 2;
    const sides = await knots.locator('.knot-card').evaluateAll((cards) => cards.map((card) => card.getBoundingClientRect()));
    const wide = (page.viewportSize()?.width ?? 0) > 900;
    sides.forEach((card, index) => {
      // Desktop alternates sides (oldest on the left); a phone keeps one column right of the rope.
      const onLeft = card.right <= ropeX;
      expect(onLeft, `card ${index}`).toBe(wide && index % 2 === 0);
    });
  });
});

/**
 * Hours of lámina v3 and what holds at them whatever the season of Ancud (sunrise 6:00-8:50, sunset 17:40-21:30): the tone of Sobre mí at
 * the top and of the footer 12 h later, and the version of the first band (after Stack).
 */
const HOURS = [
  { hora: '10:00', top: 'light', footer: 'dark', banda1: 'dia' },
  { hora: '18:00', top: null, footer: 'dark', banda1: 'noche' },
  { hora: '22:00', top: 'dark', footer: 'light', banda1: 'noche' },
  { hora: '05:00', top: null, footer: 'light', banda1: 'dia' },
] as const;

test.describe('A · the page follows the scene hour (lámina v3, L25)', () => {
  for (const { hora, top, footer, banda1 } of HOURS) {
    test(`at ${hora} (?hora) the sections take the colours and tone of their hours in AA, and the bands the version and sky of theirs`, async ({ page }) => {
      await page.clock.install({ time: SERVER_NOW });
      await openHero(page, `?hora=${hora}&clima=despejado`);
      await expect(centreTime(page)).toHaveText(hora);
      await expect(page.locator('[data-banda="banda1"]')).toHaveAttribute('data-version', banda1);
      const state = await walkState(page);
      expect(state.segments.map((segment) => segment.id).at(-1)).toBe('pie');
      if (top) expect(state.segments[0]?.tone).toBe(top);
      expect(state.segments.at(-1)?.tone).toBe(footer);
      // A light stretch is painted light and a dark one dark (not just labelled).
      for (const segment of state.segments) {
        const lum = luminance(parseColor(segment.from));
        expect(segment.tone === 'light' ? lum > 0.6 : lum < 0.05, `${segment.id} ${segment.from}`).toBe(true);
      }

      // AA contrast of the text of each stretch on its two colours and its middle.
      const samples = ['.kicker', '.kicker .prompt', ':scope > .lead', '.lead .hl', '.stack-hint', '.more-link', '.contact-big', ':scope > span'];
      const failures: string[] = [];
      for (const segment of state.segments) {
        const colors = await page.locator(`[data-walk="${segment.id}"]`).evaluate(
          (element, selectors) =>
            selectors.flatMap((selector) => {
              const target = element.querySelector(selector);
              return target ? [[selector, getComputedStyle(target).color] as const] : [];
            }),
          samples,
        );
        expect(colors.length, `${segment.id} samples`).toBeGreaterThanOrEqual(1);
        for (const [selector, color] of colors) {
          for (const background of [segment.from, segment.to, middle(segment.from, segment.to)]) {
            const ratio = contrast(color, background);
            if (ratio < 4.5) failures.push(`${segment.id} ${selector} ${color} on ${background}: ${ratio.toFixed(2)}`);
          }
        }
      }
      expect(failures).toEqual([]);

      // The two bands, always, after Stack and after Proyectos; each shows the versions and the sky of its own hour.
      expect(state.bands.map((band) => band.id)).toEqual(['banda1', 'banda2']);
      await expect(page.locator('#stack + [data-banda="banda1"]')).toHaveCount(1);
      await expect(page.locator('#proyectos + [data-banda="banda2"]')).toHaveCount(1);
      for (const band of state.bands) {
        const element = page.locator(`[data-banda="${band.id}"]`);
        await expect(element).toHaveAttribute('aria-hidden', 'true');
        await expect(element.locator('.band-dia')).toBeVisible({ visible: band.version !== 'noche' });
        await expect(element.locator('.band-noche')).toBeVisible({ visible: band.version !== 'dia' });
        if (band.night < 0.5) {
          expect(band.astro, band.id).toBe('sol');
          await expect(element.locator('.band-sol')).toBeVisible();
        } else {
          // L31: no live astro at night, the night painting alone.
          expect(band.astro, band.id).toBe('');
          await expect(element.locator('.band-sol')).toBeHidden();
        }
      }
    });
  }

  // L31 (owner): «Quita la luna no se ve real deja solo el sol», on both bands.
  // 18:00, not 22:00: each band takes the hour of its slot in the walk (secciones-walk.ts), and the number of sections depends on the CMS
  // (Trayectoria only with experiences). At 18:00 both bands fall at night with or without Trayectoria; at 22:00 banda2 is already morning
  // without it (odd/tasks/bandas-noche-prueba.md).
  test('at night neither band shows a moon or stars, even with ?luna=llena, and the band sky code is never loaded', async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (request) => requests.push(request.url()));
    await openHero(page, '?hora=18:00&clima=despejado&luna=llena');
    await expect(centreTime(page)).toHaveText('18:00');
    for (const id of ['banda1', 'banda2']) {
      const band = page.locator(`[data-banda="${id}"]`);
      await expect(band).toHaveAttribute('data-version', 'noche');
      await expect(band).not.toHaveAttribute('data-astro');
      await bringIntoView(band);
      await expect(band.locator('.band-noche img')).toBeVisible();
      // Only the paintings: no moon picture, no starfield, the sun hidden.
      await expect(band.locator('.band-luna, .band-estrellas')).toHaveCount(0);
      expect(await band.locator('img, source').evaluateAll((list) => list.map((item) => item.getAttribute('src') ?? item.getAttribute('srcset') ?? '').filter((url) => !url.startsWith('/secciones/')))).toEqual([]);
      await expect(band.locator('.band-sol')).toBeHidden();
    }
    await page.waitForTimeout(500);
    // No ephemeris chunk for the bands (the Hero keeps its own moon).
    expect(requests.filter((url) => /band-sky/.test(url))).toEqual([]);
  });

  test('at 10:00 both bands show the sun', async ({ page }) => {
    await openHero(page, '?hora=10:00&clima=despejado');
    for (const id of ['banda1', 'banda2']) {
      const band = page.locator(`[data-banda="${id}"]`);
      await expect(band).toHaveAttribute('data-astro', 'sol');
      await bringIntoView(band);
      await expect(band.locator('.band-sol')).toBeVisible();
    }
  });

  // L30: the church band's sun rests on the horizon of its bay, wherever the painting is cropped. The open water between the left
  // islands and the far hills of banda2-dia.jpg / banda2-noche.jpg (2880 x 1235): x 497-595 px, above the water line (395 px).
  const BAY = { x0: 497, x1: 595, y0: 280, y1: 395 };
  test("at 10:00 banda2's sun sits on the horizon of its bay in the painting as rendered", async ({ page }) => {
    await openHero(page, '?hora=10:00&clima=despejado');
    const band = page.locator('[data-banda="banda2"]');
    await expect(band).toHaveAttribute('data-astro', 'sol');
    await bringIntoView(band);
    const disc = band.locator('.band-sol');
    await expect(disc).toBeVisible();
    // The shown painting (lazy) loaded, map the disc's centre into it (object-fit: cover at its object-position).
    const painting = band.locator('picture img').filter({ visible: true }).first();
    await expect.poll(() => painting.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    const point = await band.evaluate((element, selector) => {
      const img = Array.from(element.querySelectorAll<HTMLImageElement>('picture img')).find((item) => item.getBoundingClientRect().width > 0);
      const target = element.querySelector(selector);
      if (!img || !target) throw new Error('no painting or disc');
      const box = img.getBoundingClientRect();
      const scale = Math.max(box.width / img.naturalWidth, box.height / img.naturalHeight);
      const [ox = 50, oy = 50] = getComputedStyle(img).objectPosition.split(' ').map((value) => parseFloat(value));
      const left = box.left + ((box.width - img.naturalWidth * scale) * ox) / 100;
      const top = box.top + ((box.height - img.naturalHeight * scale) * oy) / 100;
      const disc = target.getBoundingClientRect();
      const fraction = { x: (disc.left + disc.width / 2 - left) / (img.naturalWidth * scale), y: (disc.top + disc.height / 2 - top) / (img.naturalHeight * scale) };
      return { x: fraction.x * 2880, y: fraction.y * 1235, inBand: disc.left >= box.left && disc.right <= box.right && disc.top >= box.top };
    }, '.band-sol');
    expect(point.inBand).toBe(true);
    expect(point.x).toBeGreaterThanOrEqual(BAY.x0);
    expect(point.x).toBeLessThanOrEqual(BAY.x1);
    expect(point.y).toBeGreaterThanOrEqual(BAY.y0);
    expect(point.y).toBeLessThanOrEqual(BAY.y1);
    // The client keeps the server's place: no arc position is written on it.
    expect(await band.evaluate((element) => (element as HTMLElement).style.getPropertyValue('--ax'))).toBe('');
  });

  test('dragging the sun in Modo explorador repaints the page and the bands at the new hour, easing the colours', async ({ page }) => {
    await openHero(page);
    const bar = hud(page);
    await expect(page.locator('#sobre-mi')).toHaveAttribute('data-tone', 'light');
    await expect(page.locator('#sobre-mi')).toHaveCSS('transition-duration', '0.8s, 0.8s');
    await expect(page.locator('[data-banda="banda1"]')).toHaveAttribute('data-astro', 'sol');
    const dayFrom = (await walkState(page)).segments[0]?.from ?? '';
    await bar.getByRole('button', { name: 'Modo explorador' }).click();
    await expect(centreTime(page)).toHaveText('13:00');
    // The sun from 13:00 to 23:00 on the rail of the plate (GEO in hud-clock.ts).
    const box = await page.locator('.hud-lamina').boundingBox();
    if (!box) throw new Error('no plate');
    const rail = (minutes: number) => {
      const a = Math.PI * (1 - minutes / 1440);
      return { x: box.x + ((617.5 + 244 * Math.cos(a)) / 1236) * box.width, y: box.y + ((355 - 244 * Math.sin(a)) / 473) * box.height };
    };
    const [from, to] = [rail(13 * 60), rail(23 * 60)];
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move((from.x + to.x) / 2, Math.min(from.y, to.y) - 20, { steps: 5 });
    await page.mouse.move(to.x, to.y, { steps: 5 });
    await page.mouse.up();
    await expect(centreTime(page)).toHaveText('23:00');
    await expect(page.locator('#sobre-mi')).toHaveAttribute('data-tone', 'dark');
    await expect(page.locator('[data-banda="banda1"]')).not.toHaveAttribute('data-astro', 'sol');
    await expect(page.locator('[data-banda="banda1"]')).not.toHaveAttribute('data-version', 'dia');
    const state = await walkState(page);
    expect(state.segments[0]?.from).not.toBe(dayFrom);
    expect(luminance(parseColor(state.segments[0]?.from ?? ''))).toBeLessThan(0.05);
    // The painted colour reaches the new hour (after the 0.8 s ease).
    await expect
      .poll(() => page.locator('#sobre-mi').evaluate((element) => getComputedStyle(element).getPropertyValue('--from').trim()))
      .toBe(`rgb(${parseColor(state.segments[0]?.from ?? '').join(', ')})`);
  });

  test('with reduced motion the colours and the bands change without a transition', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    for (const target of [page.locator('#sobre-mi'), page.locator('footer'), page.locator('[data-banda="banda1"]'), page.locator('[data-banda="banda1"] .band-sol')]) {
      await expect(target).toHaveCSS('transition-duration', '0s');
    }
  });

  test('on load the page keeps what the server painted: no colour, tone, band version or sky changes, and no layout shift (CLS 0)', async ({ page }) => {
    await page.addInitScript(() => {
      const changes: string[] = [];
      const shifts: string[] = [];
      Object.assign(window, { __changes: changes, __shifts: shifts });
      new MutationObserver((records) => {
        for (const record of records) {
          const element = record.target as HTMLElement;
          if (!element.matches('[data-walk], [data-banda]')) continue;
          const now = element.getAttribute(record.attributeName ?? '');
          if (now !== record.oldValue) changes.push(`${element.dataset.walk ?? element.dataset.banda ?? element.tagName} ${record.attributeName}: ${record.oldValue} → ${now}`);
        }
      }).observe(document, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['data-tone', 'data-version', 'data-astro', 'style', 'src', 'srcset'] });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as Array<PerformanceEntry & { value: number; sources: Array<{ node: Node | null }> }>) {
          const inSections = entry.sources.some(({ node }) => node && (document.getElementById('contenido')?.contains(node) || document.querySelector('footer')?.contains(node)));
          if (inSections) shifts.push(`${entry.value} at ${Math.round(entry.startTime)} ms`);
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await openHero(page);
    // The arc clock has read the time and published it: the walk updater has run on the same minute as the server.
    await expect(centreTime(page)).toHaveText('13:00');
    await page.waitForTimeout(800);
    expect(await page.evaluate(() => (window as unknown as { __changes: string[] }).__changes)).toEqual([]);
    // Scrolling through every section moves nothing either (the entrances are transforms and opacity only).
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y <= height; y += 300) {
      await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
      await page.waitForTimeout(60);
    }
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => (window as unknown as { __shifts: string[] }).__shifts)).toEqual([]);
  });

  test('the bands are decorative and lazy: only the versions in use load, and only near the viewport', async ({ page }) => {
    // Every request of a band painting (the Resource Timing buffer fills up under `next dev`, so it would miss some).
    const urls = new Set<string>();
    page.on('request', (request) => {
      if (request.url().includes('/secciones/')) urls.add(request.url());
    });
    await page.goto('/');
    const bands = page.locator('[data-banda]');
    await expect(bands).toHaveCount(2);
    for (const img of await bands.locator('picture img').all()) {
      await expect(img).toHaveAttribute('loading', 'lazy');
      await expect(img).toHaveAttribute('alt', '');
    }
    // Two paintings per band (day and night), nothing else.
    await expect(bands.locator('source[type="image/avif"]')).toHaveCount(4);
    await page.waitForLoadState('load');
    const requested = () => [...urls];
    // Below the fold: nothing yet (banda2 is far down; banda1 too at least on a phone).
    expect(requested().filter((name) => name.includes('banda2'))).toEqual([]);
    if ((page.viewportSize()?.width ?? 0) <= 900) expect(requested()).toEqual([]);
    for (const band of await bands.all()) {
      await bringIntoView(band);
      const shown = band.locator('picture img').filter({ visible: true });
      await expect.poll(() => shown.first().evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth)).toBeGreaterThan(0);
    }
    // One file per version drawn (AVIF or WebP, the width of the screen), never the version that is not.
    const versions = await bands.evaluateAll((list) => list.map((band) => `${(band as HTMLElement).dataset.banda} ${(band as HTMLElement).dataset.version}`));
    const files = [...new Set(requested().map((name) => /\/secciones\/(banda[12]-(?:dia|noche))-(?:780|1200|1440)\.(?:avif|webp)$/.exec(name)?.[1] ?? name))];
    const expected = versions.flatMap((entry) => {
      const [id, version] = entry.split(' ');
      return version === 'mezcla' ? [`${id}-dia`, `${id}-noche`] : [`${id}-${version}`];
    });
    expect(files.sort()).toEqual(expected.sort());
  });

  test('the page never scrolls sideways', async ({ page }) => {
    await page.goto('/');
    for (const target of await revealTargets(page)) {
      await bringIntoView(target);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    }
  });
});

test.describe('entrance of the sections (owner, 2026-12-26)', () => {
  test('after a full reload at the top, scrolling reveals every section completely', async ({ page }) => {
    await page.goto('/');
    await page.reload();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    // Below the fold the entrances wait at their start (hidden by the animation itself, not by script).
    for (const target of [page.locator('#stack .course').last(), page.locator('footer > span').last()]) {
      expect(Number(await target.evaluate((element) => getComputedStyle(element).opacity))).toBeLessThan(0.5);
    }
    await expectEverySectionRevealsOnScroll(page);
  });

  test('a reload in the middle of the page shows what is in view at once, without scrolling', async ({ page }) => {
    await page.goto('/');
    // The last section of the page: Contacto, or Trayectoria, or Proyectos when the content has neither.
    const last = page.locator('#contenido > section').last();
    const lastPiece = last.locator('.contact-big, .knot, .project-grid > *').last();
    const pieces = [last.locator('.plaque'), lastPiece];
    await bringIntoView(lastPiece);
    const before = await page.evaluate(() => window.scrollY);
    await page.reload();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before / 2);
    for (const target of pieces) await expectRevealed(target, 2_000);
    // At the very bottom the footer is whole too.
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    await expectRevealed(page.locator('footer > span').last(), 2_000);
  });

  test('coming back to the home from /proyectos (client navigation), the sections still reveal', async ({ page }) => {
    await page.goto('/proyectos');
    // /proyectos is not part of the walk: no bands, no painted stretch.
    await expect(page.locator('[data-banda], #contenido > section[data-walk]')).toHaveCount(0);
    await page.locator('.brand').click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('#contenido > section').first()).toBeAttached();
    await expectEverySectionRevealsOnScroll(page);
  });

  test('coming back to the home from the kitchen («Volver al muelle»), the sections still reveal', async ({ page }) => {
    await page.goto('/cocina');
    const back = page.getByRole('link', { name: /Volver al muelle/ });
    await expect(back).toBeVisible({ timeout: 30_000 });
    await back.click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('#contenido > section').first()).toBeAttached();
    await expectEverySectionRevealsOnScroll(page);
  });

  test('with reduced motion every section is visible at once, with no entrance', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    for (const target of await revealTargets(page)) {
      await expect(target).toHaveCSS('animation-name', 'none');
      await expectRevealed(target, 1_000);
    }
  });
});
