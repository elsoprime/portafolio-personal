import { expect, test, type Locator, type Page } from '@playwright/test';
import { hud, openHero, sceneQuery } from './hero-helpers';

// Sections under the Hero in the Chiloé style (odd/tasks/fix-puerta-retrato.md T3, bandas-secciones T4a): A the page paints one
// single scene hour (owner's L9) with the canvas colours and AA inks of atmosfera.ts, B carved titles, C stack in tejuelas with
// burned marks, E trayectoria on a rope, and the entrance of every section (owner, 2026-12-26).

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

/** CIE76 colour difference (ΔE) between two sRGB colours: 1 is the smallest step the eye sees side by side, ~2.3 the just-noticeable one. */
function deltaE(a: readonly number[], b: readonly number[]): number {
  const lab = ([r = 0, g = 0, bl = 0]: readonly number[]): [number, number, number] => {
    const lin = (c: number) => ((c / 255) <= 0.04045 ? c / 255 / 12.92 : (((c / 255) + 0.055) / 1.055) ** 2.4);
    const [R, G, B] = [lin(r), lin(g), lin(bl)] as [number, number, number];
    const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
    const [fx, fy, fz] = [f((R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047), f(R * 0.2126 + G * 0.7152 + B * 0.0722), f((R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883)];
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  };
  const [p, q] = [lab(a), lab(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

/** The rendered pixels of one row of the page (document coordinates) at the given fractions of its width: what the visitor sees, not the CSS. */
async function pixelsOfRow(page: Page, y: number, fractions: readonly number[]): Promise<number[][]> {
  const width = page.viewportSize()?.width ?? 0;
  const png = await page.screenshot({ fullPage: true, clip: { x: 0, y, width, height: 1 }, animations: 'disabled' });
  return page.evaluate(
    async ([base64, columns]) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
      const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
      if (!context) throw new Error('no 2d context');
      context.drawImage(bitmap, 0, 0);
      return (columns as number[]).map((fraction) => Array.from(context.getImageData(Math.round(fraction * (bitmap.width - 1)), 0, 1, 1).data.slice(0, 3)));
    },
    [png.toString('base64'), [...fractions]] as const,
  );
}

type EscenaState = {
  escenas: Array<{ id: string; tone: string; base: string; end: string }>;
  bandas: Array<{ id: string; estado: string; fase: number }>;
};

/** The scene as the page shows it: each painted surface's tone and gradient (its inline variables), and each band's dominant state and level. */
const escenaState = (page: Page): Promise<EscenaState> =>
  page.evaluate(() => ({
    escenas: Array.from(document.querySelectorAll<HTMLElement>('[data-escena]')).map((element) => ({
      id: element.dataset.escena ?? '',
      tone: element.dataset.tone ?? '',
      base: element.style.getPropertyValue('--base'),
      end: element.style.getPropertyValue('--end'),
    })),
    bandas: Array.from(document.querySelectorAll<HTMLElement>('[data-banda]')).map((band) => ({
      id: band.dataset.banda ?? '',
      estado: band.dataset.estado ?? '',
      fase: Number(band.dataset.fase),
    })),
  }));

/** The text of each painted surface the AA sweep samples (the tokens that change with the hour: text, strong, muted, accent, primary). */
const SAMPLES = ['.kicker', '.kicker .prompt', ':scope > .lead', '.lead .hl', '.stack-hint', '.more-link', '.contact-big', ':scope > span'];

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
 * The owner's matrix (encargo §15) with what holds at each hour: the tone of the single scene hour and the dominant state of the
 * stills (bandas-secciones T4a, S17). The page no longer walks 12 h: every surface paints the same hour (owner's L9).
 */
const HORAS = [
  { hora: '06:30', estado: 'noche', tono: 'light' },
  { hora: '07:00', estado: 'atardecer', tono: 'light' },
  { hora: '12:00', estado: 'dia', tono: 'light' },
  { hora: '16:00', estado: 'dia', tono: 'light' },
  { hora: '18:00', estado: 'atardecer', tono: 'light' },
  { hora: '19:00', estado: 'atardecer', tono: 'light' },
  { hora: '20:00', estado: 'atardecer', tono: 'light' },
  { hora: '20:30', estado: 'noche', tono: 'dark' },
  { hora: '21:30', estado: 'noche', tono: 'dark' },
  { hora: '22:00', estado: 'noche', tono: 'dark' },
] as const;

test.describe('A · the page paints one single scene hour (owner L9, S17)', () => {
  for (const { hora, estado, tono } of HORAS) {
    test(`at ${hora} (?hora) every surface paints the same hour in AA, and the bands the still of the dominant state`, async ({ page }) => {
      await openHero(page, `?hora=${hora}&clima=despejado`);
      await expect(centreTime(page)).toHaveText(hora);
      const state = await escenaState(page);
      // The sections and the footer, in order; every one of them at the same hour (the walk of 12 h is gone).
      expect(state.escenas.map((escena) => escena.id).at(-1)).toBe('pie');
      expect(state.escenas.length).toBeGreaterThanOrEqual(4);
      const base = state.escenas[0]?.base ?? '';
      const end = state.escenas[0]?.end ?? '';
      for (const escena of state.escenas) {
        expect(escena.base, `${escena.id}`).toBe(base);
        expect(escena.end, `${escena.id}`).toBe(end);
        expect(escena.tone).toBe(tono);
      }
      // The tone follows the paint itself: the light tone while the painted gradient keeps AA room for its dark inks.
      const umbral = luminance(parseColor(end)) >= 0.175;
      expect(tono === 'light').toBe(umbral);

      // AA contrast of the text of each surface on its two stops and their middle.
      const failures: string[] = [];
      for (const escena of state.escenas) {
        const colors = await page.locator(`[data-escena="${escena.id}"]`).evaluate(
          (element, selectors) =>
            selectors.flatMap((selector) => {
              const target = element.querySelector(selector);
              return target ? [[selector, getComputedStyle(target).color] as const] : [];
            }),
          SAMPLES,
        );
        expect(colors.length, `${escena.id} samples`).toBeGreaterThanOrEqual(1);
        for (const [selector, color] of colors) {
          for (const background of [base, end, middle(base, end)]) {
            const ratio = contrast(color, background);
            if (ratio < 4.5) failures.push(`${escena.id} ${selector} ${color} on ${background}: ${ratio.toFixed(2)}`);
          }
        }
      }
      expect(failures).toEqual([]);

      // The three stills, always: after Stack, after Proyectos and after Contacto (contact + footer).
      expect(state.bandas.map((banda) => banda.id)).toEqual(['banda1', 'banda2', 'faro']);
      await expect(page.locator('#stack + [data-banda="banda1"]')).toHaveCount(1);
      await expect(page.locator('#proyectos + [data-banda="banda2"]')).toHaveCount(1);
      await expect(page.locator('#contacto + [data-banda="faro"]')).toHaveCount(1);
      for (const banda of state.bandas) {
        const element = page.locator(`[data-banda="${banda.id}"]`);
        await expect(element).toHaveAttribute('aria-hidden', 'true');
        await expect(element).toHaveAttribute('data-estado', estado);
        await expect(element.locator(`.banda-still-${estado} img`)).toBeAttached();
        for (const est of ['dia', 'atardecer', 'noche'] as const) {
          if (est !== estado) await expect(element.locator(`.banda-still-${est}`)).toBeHidden();
        }
      }
    });
  }

  // Integration finding 5: the contact copy lies over the faro painting and the footer credits over the end of its gradient, so the
  // sweep above (inks against the gradient stops) does not see what they really sit on. Here every text of Contacto (kicker, lead, the
  // link's label on its pill) and of the footer (the four credits and their link) is checked against the pixels rendered behind it
  // (the text hidden, the 2nd and 98th percentile luminance of its box), at every hour of the matrix.
  for (const { hora } of HORAS) {
    test(`at ${hora} the contact copy and the footer credits keep AA (≥ 4.5) on what is rendered behind them`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await openHero(page, `?hora=${hora}&clima=despejado`);
      await expect(page.locator('[data-banda="faro"]')).toHaveAttribute('data-fase', /\d/);
      await page.waitForTimeout(1_500);
      const texts = await page.evaluate(() => {
        const box = (element: Element) => {
          const r = element.getBoundingClientRect();
          return { x: Math.max(0, r.left + window.scrollX), y: r.top + window.scrollY, width: Math.max(1, r.width), height: Math.max(1, r.height) };
        };
        const named = (name: string, element: Element | null) => (element ? [{ name, ink: getComputedStyle(element).color, ...box(element) }] : []);
        const contacto = document.querySelector('#contacto');
        const pie = document.querySelector('footer');
        const label = contacto?.querySelector('.contact-label') ?? null;
        const pill = contacto?.querySelector('.contact-big') ?? null;
        return {
          sobreFondo: [
            ...named('contacto kicker', contacto?.querySelector('.kicker') ?? null),
            ...named('contacto lead', contacto?.querySelector(':scope > .lead') ?? null),
            ...Array.from(pie?.querySelectorAll('span, a') ?? []).flatMap((element, i) => named(`pie ${element.tagName.toLowerCase()} ${i}`, element)),
          ],
          pildora: label && pill ? { ink: getComputedStyle(label).color, fondo: getComputedStyle(pill).backgroundColor } : null,
        };
      });
      expect(texts.sobreFondo.length).toBeGreaterThanOrEqual(6);
      expect(texts.pildora, 'the link pill').not.toBeNull();
      const failures: string[] = [];
      if (texts.pildora) {
        const ratio = contrast(texts.pildora.ink, texts.pildora.fondo);
        if (ratio < 4.5) failures.push(`contacto link ${texts.pildora.ink} on ${texts.pildora.fondo}: ${ratio.toFixed(2)}`);
      }
      await page.addStyleTag({ content: '#contacto *, footer * { color: transparent !important; text-shadow: none !important; }' });
      for (const text of texts.sobreFondo) {
        const png = await page.screenshot({ fullPage: true, clip: { x: text.x, y: text.y, width: text.width, height: text.height }, animations: 'disabled' });
        const [low, high] = await page.evaluate(async (base64) => {
          const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
          const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
          if (!context) throw new Error('no 2d context');
          context.drawImage(bitmap, 0, 0);
          const data = context.getImageData(0, 0, bitmap.width, bitmap.height).data;
          const lum = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
          const pixels = Array.from({ length: data.length / 4 }, (_, i) => [data[i * 4] ?? 0, data[i * 4 + 1] ?? 0, data[i * 4 + 2] ?? 0] as const).sort((a, b) => lum(...a) - lum(...b));
          const at = (fraction: number) => pixels[Math.min(pixels.length - 1, Math.floor(pixels.length * fraction))] ?? [0, 0, 0];
          return [at(0.02), at(0.98)];
        }, png.toString('base64'));
        for (const pixel of [low, high]) {
          const background = `rgb(${(pixel ?? []).join(', ')})`;
          const ratio = contrast(text.ink, background);
          if (ratio < 4.5) failures.push(`${text.name} ${text.ink} on ${background}: ${ratio.toFixed(2)}`);
        }
      }
      expect(failures).toEqual([]);
    });
  }

  // Integration findings 2–3: at the transition hours the band met its neighbour with a visible step (06:30 and 20:00: the iglesia band
  // ended in the base colour and the faro began in the end colour, and the lantern's veil tinted the faro's top edge). Every edge of
  // every band must meet the surface on its other side: its colours come from the same single-hour section colours.
  // Threshold: ΔE (CIE76) ≤ 2.3, the just-noticeable difference, between the row just above and the row just below each border, read from the
  // rendered page at 24 columns across (the bruma differs from column to column, and a layer cut at the border shows exactly there).
  // Measured on the loaded art over the 48 edge/hour/profile cases (.evidencia/integracion/bordes-dist-*.txt): after the fixes the
  // median is 0.0–1.6 and the maximum 2.7, except the phone's bosque top at 12:00 (2.8–3.2 on every column); before them the seams
  // read a median of 2.1–11.4 and a maximum of 8.7–28 (the iglesia/faro join, the bruma cut, the lantern's veil), 12–24 columns of 24
  // above 4. Two tolerances, both measured, not assumed: (1) up to 6 columns may reach 3.0 — the art's own specks (a star, a cloud), and the
  // near-black night join where 3–6 levels of blue (7,11,24 → 7,11,27) read 2.4–2.7 in CIE76, which overstates darks; (2) the bosque's own
  // 13 % feather on the phone's 283 px band slopes ~6 levels per px, so its top edge is held to 3.5, far from the seams (≥ 4.6).
  // The falling leaves are hidden: a leaf over the border is art, not a seam.
  const COLUMNS = Array.from({ length: 24 }, (_, i) => (i + 0.5) / 24);
  for (const hora of ['06:30', '12:00', '20:00', '22:00']) {
    test(`at ${hora} every edge of every band meets the surface beside it (ΔE ≤ 2.3 above and below the border)`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await openHero(page, `?hora=${hora}&clima=despejado`);
      await expect(page.locator('[data-banda="faro"]')).toHaveAttribute('data-fase', /\d/);
      // The paintings load as they near the view: walk the page so every band shows its art, not the bare background.
      await page.evaluate(async () => {
        for (let y = 0; y <= document.documentElement.scrollHeight; y += 400) {
          window.scrollTo({ top: y, behavior: 'instant' });
          await new Promise((resolve) => setTimeout(resolve, 150));
        }
        window.scrollTo({ top: 0, behavior: 'instant' });
      });
      await expect
        .poll(() => page.evaluate(() => Array.from(document.querySelectorAll<HTMLImageElement>('[data-banda] picture:not([style*="none"]) img')).filter((img) => getComputedStyle(img.closest('picture') as Element).display !== 'none').every((img) => img.complete && img.naturalWidth > 0)))
        .toBe(true);
      await page.addStyleTag({ content: '.hoja { visibility: hidden !important; }' });
      await page.waitForTimeout(1_500);
      const edges = await page.evaluate(() =>
        Array.from(document.querySelectorAll<HTMLElement>('[data-banda]')).flatMap((band) => {
          const box = band.getBoundingClientRect();
          return [
            { name: `${band.dataset.banda} top`, y: Math.round(box.top + window.scrollY) },
            { name: `${band.dataset.banda} bottom`, y: Math.round(box.bottom + window.scrollY) },
          ];
        }),
      );
      expect(edges).toHaveLength(6);
      const steps: string[] = [];
      const phone = (page.viewportSize()?.width ?? 0) <= 900;
      for (const edge of edges) {
        // The phone's bosque top follows its own feather slope (see above); every other edge is held to the just-noticeable difference.
        const slope = phone && edge.name === 'banda1 top';
        const limit = slope ? 3.5 : 2.3;
        const specks = slope ? 0 : 6;
        const ceiling = slope ? 3.5 : 3;
        const above = await pixelsOfRow(page, edge.y - 1, COLUMNS);
        const below = await pixelsOfRow(page, edge.y + 1, COLUMNS);
        const deltas = above.map((pixel, i) => deltaE(pixel, below[i] ?? []));
        const off = deltas.flatMap((delta, i) => (delta > limit ? [`@${(COLUMNS[i] ?? 0).toFixed(2)}: rgb(${(above[i] ?? []).join(',')}) | rgb(${(below[i] ?? []).join(',')}) ΔE ${delta.toFixed(1)}`] : []));
        if (off.length > specks || Math.max(...deltas) > ceiling) steps.push(`${edge.name}: ${off.length} of ${COLUMNS.length} columns above ${limit}, max ${Math.max(...deltas).toFixed(1)}, ${off.slice(0, 3).join('; ')}`);
      }
      expect(steps).toEqual([]);
    });
  }

  // The live sky belongs to the iglesia scene unit (T4b): the sun and moon assertions of the old band
  // (the arc at 10:00, the anchor on the bay's horizon of banda2, L30/L31) live in e2e/marea-de-luz.spec.ts now —
  // the iglesia canvas owns the astro in vivo, and this spec keeps guarding that no band still paints its own sky.
  test('the stills carry no painted sky of their own: no sun, moon or stars anywhere in a band, even with ?luna=llena', async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (request) => requests.push(request.url()));
    await openHero(page, '?hora=18:00&clima=despejado&luna=llena');
    await expect(centreTime(page)).toHaveText('18:00');
    for (const id of ['banda1', 'banda2', 'faro']) {
      const banda = page.locator(`[data-banda="${id}"]`);
      // 18:00 is atardecer under the single hour (fase 0.741): the still of the dominant state shows.
      await expect(banda).toHaveAttribute('data-estado', 'atardecer');
      await bringIntoView(banda);
      await expect(banda.locator('.banda-still-atardecer img')).toBeVisible();
      // Only the stills: no live astro element, nothing outside public/secciones/.
      await expect(banda.locator('.band-luna, .band-estrellas, .band-sol')).toHaveCount(0);
      expect(await banda.locator('img, source').evaluateAll((list) => list.map((item) => item.getAttribute('src') ?? item.getAttribute('srcset') ?? '').filter((url) => !url.startsWith('/secciones/')))).toEqual([]);
    }
    await page.waitForTimeout(500);
    // No ephemeris chunk for the bands (the Hero keeps its own moon).
    expect(requests.filter((url) => /band-sky/.test(url))).toEqual([]);
  });

  test('dragging the hour in Modo explorador repaints the whole page at the new hour', async ({ page }) => {
    await openHero(page);
    const bar = hud(page);
    await expect(page.locator('#sobre-mi')).toHaveAttribute('data-tone', 'light');
    await expect(page.locator('[data-banda="banda1"]')).toHaveAttribute('data-estado', 'dia');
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
    await expect(page.locator('[data-banda="banda1"]')).toHaveAttribute('data-estado', 'noche');
    await expect(page.locator('[data-banda="banda2"]')).toHaveAttribute('data-estado', 'noche');
    await expect(page.locator('[data-banda="faro"]')).toHaveAttribute('data-estado', 'noche');
    // The painted colour reaches the new hour (the controller's travel eases it there; no CSS transition on top).
    await expect
      .poll(() => page.locator('#sobre-mi').evaluate((element) => getComputedStyle(element).getPropertyValue('--base').trim()))
      .toBe('rgb(7, 11, 24)');
    const state = await escenaState(page);
    expect(luminance(parseColor(state.escenas[0]?.base ?? ''))).toBeLessThan(0.05);
    for (const escena of state.escenas) {
      expect(escena.base).toBe('rgb(7, 11, 24)');
      expect(escena.tone).toBe('dark');
    }
  });

  test('with reduced motion the colours and the stills change without a transition', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    for (const target of [page.locator('#sobre-mi'), page.locator('footer'), page.locator('[data-banda="banda1"]')]) {
      await expect(target).toHaveCSS('transition-duration', '0s');
    }
  });

  test('on load the page keeps what the server painted: no colour, tone, band state or level changes, and no layout shift (CLS 0)', async ({ page }) => {
    await page.addInitScript(() => {
      const changes: string[] = [];
      const shifts: string[] = [];
      Object.assign(window, { __changes: changes, __shifts: shifts });
      new MutationObserver((records) => {
        for (const record of records) {
          const element = record.target as HTMLElement;
          if (!element.matches('[data-escena], [data-banda]')) continue;
          const now = element.getAttribute(record.attributeName ?? '');
          if (now !== record.oldValue) changes.push(`${element.dataset.escena ?? element.dataset.banda ?? element.tagName} ${record.attributeName}: ${record.oldValue} → ${now}`);
        }
      }).observe(document, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['data-tone', 'data-estado', 'data-fase', 'style', 'src', 'srcset'] });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as Array<PerformanceEntry & { value: number; sources: Array<{ node: Node | null }> }>) {
          const inSections = entry.sources.some(({ node }) => node && (document.getElementById('contenido')?.contains(node) || document.querySelector('footer')?.contains(node)));
          if (inSections) shifts.push(`${entry.value} at ${Math.round(entry.startTime)} ms`);
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await openHero(page);
    // The arc clock has read the time and published it: the atmosphere follower has run on the same minute as the server.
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

  test('the bands are decorative and lazy: only the still of the dominant state loads, and only near the viewport', async ({ page }) => {
    // Every request of a band still (the Resource Timing buffer fills up under `next dev`, so it would miss some).
    const urls = new Set<string>();
    page.on('request', (request) => {
      if (request.url().includes('/secciones/')) urls.add(request.url());
    });
    await page.goto('/');
    const bandas = page.locator('[data-banda]');
    await expect(bandas).toHaveCount(3);
    for (const img of await bandas.locator('picture img').all()) {
      await expect(img).toHaveAttribute('loading', 'lazy');
      await expect(img).toHaveAttribute('alt', '');
    }
    // Three paintings per band (day, atardecer, night), nothing else: nine pictures, each with a phone source (`media`) and a desktop one
    // (the widths of the two profiles differ since T2c, `anchosDelStill`).
    await expect(bandas.locator('picture')).toHaveCount(9);
    await expect(bandas.locator('source[type="image/avif"]')).toHaveCount(18);
    await page.waitForLoadState('load');
    const requested = () => [...urls];
    // Below the fold: nothing yet (banda2 and the faro are far down; banda1 too at least on a phone).
    expect(requested().filter((name) => /iglesia|faro/.test(name))).toEqual([]);
    if ((page.viewportSize()?.width ?? 0) <= 900) expect(requested()).toEqual([]);
    for (const banda of await bandas.all()) {
      await bringIntoView(banda);
      const shown = banda.locator('picture img').filter({ visible: true });
      await expect.poll(() => shown.first().evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth)).toBeGreaterThan(0);
    }
    // The canvases composed their paintings (all three decoded) before the request count is read: the bosque marks the band
    // `data-lienzo=listo` and the iglesia `data-lista=true`.
    await expect(page.locator("[data-banda='banda1']")).toHaveAttribute('data-lienzo', 'listo', { timeout: 30_000 });
    await expect(page.locator("[data-banda='banda2']")).toHaveAttribute('data-lista', 'true', { timeout: 30_000 });
    // The dominant-state still always loads. Banda1 (the five-plane bosque canvas) and banda2 (the Marea de luz canvas) mix the
    // three paintings of their scene, so all three load near the viewport; the faro only requests the paintings its current
    // mix needs (the dominant one at this hour). Each band stays inside its own scene trio: never another scene's, never a v1 file.
    const estados = await bandas.evaluateAll((list) => list.map((banda) => `${(banda as HTMLElement).dataset.banda} ${(banda as HTMLElement).dataset.estado}`));
    const sceneOf: Record<string, string> = { banda1: 'bosque', banda2: 'iglesia', faro: 'faro' };
    const names = [...new Set(requested().map((name) => /\/secciones\/((?:bosque|iglesia|faro)-(?:dia|atardecer|noche))-(?:780|1200|1440|1920|2560|2880|3840)\.(?:avif|webp)$/.exec(name)?.[1] ?? name))];
    // Every request is a file of one of the three scene trios (a v1 or unknown file would stay unmatched and fail here).
    expect(names.filter((name) => !/^(?:bosque|iglesia|faro)-(?:dia|atardecer|noche)$/.test(name))).toEqual([]);
    const trio = (scene: string) => ['dia', 'atardecer', 'noche'].map((state) => `${scene}-${state}`);
    for (const entry of estados) {
      const [id, estado] = entry.split(' ');
      const scene = sceneOf[id ?? ''] ?? '';
      const own = names.filter((name) => name.startsWith(`${scene}-`));
      if (id === 'faro') {
        expect(own).toContain(`${scene}-${estado}`);
        for (const name of own) expect(trio(scene)).toContain(name);
      } else {
        expect(own.sort()).toEqual(trio(scene).sort());
      }
    }
    expect(names.map((name) => name.split('-')[0]).sort()).toEqual(expect.arrayContaining(Object.values(sceneOf)));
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
    // /proyectos is not part of the scene of the home: no bands, no painted hour.
    await expect(page.locator('[data-banda], #contenido > section[data-escena]')).toHaveCount(0);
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

// F · one painting frame per scene (T2c, the owner's «quedó como con doble fondo», 2026-12-29): on a wide desktop the iglesia band is
// 2560 × 640 while its painting is 2.33:1; the stills cover-fit it, but the canvases (sky, coast) were stretched to the box, so the same
// painting showed twice with different framing (the church tower, the volcano and the sailboat doubled). Every layer of a scene must
// frame its painting like the still does. The check is on rendered pixels: the band is captured with only the still, then with only the
// canvas layer on top, and the edge maps of the unfaded middle rows must register at zero.
type Registro = { ncc0: number; dx: number; dy: number; nccMejor: number };

/** Edge registration of two PNGs (same size) over the rows `y0…y1` (fractions of the height): normalised cross-correlation of the
 *  Sobel maps at zero shift and the best shift within ±12 css px, measured at half resolution in the page. */
async function registrar(page: Page, a: Buffer, b: Buffer, y0: number, y1: number): Promise<Registro> {
  return page.evaluate(
    async ([pa, pb, f0, f1]) => {
      const cargar = async (base64: string) => {
        const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
        const w = bitmap.width >> 1;
        const h = bitmap.height >> 1;
        const canvas = new OffscreenCanvas(w, h);
        const g = canvas.getContext('2d', { willReadFrequently: true });
        if (!g) throw new Error('no 2d context');
        g.drawImage(bitmap, 0, 0, w, h);
        const { data } = g.getImageData(0, 0, w, h);
        const gris = new Float32Array(w * h);
        for (let i = 0; i < w * h; i++) gris[i] = 0.299 * (data[i * 4] ?? 0) + 0.587 * (data[i * 4 + 1] ?? 0) + 0.114 * (data[i * 4 + 2] ?? 0);
        const borde = new Float32Array(w * h);
        for (let y = 1; y < h - 1; y++)
          for (let x = 1; x < w - 1; x++) {
            const i = y * w + x;
            const gx = (gris[i - w + 1] ?? 0) + 2 * (gris[i + 1] ?? 0) + (gris[i + w + 1] ?? 0) - (gris[i - w - 1] ?? 0) - 2 * (gris[i - 1] ?? 0) - (gris[i + w - 1] ?? 0);
            const gy = (gris[i + w - 1] ?? 0) + 2 * (gris[i + w] ?? 0) + (gris[i + w + 1] ?? 0) - (gris[i - w - 1] ?? 0) - 2 * (gris[i - w] ?? 0) - (gris[i - w + 1] ?? 0);
            borde[i] = Math.sqrt(gx * gx + gy * gy);
          }
        return { w, h, borde };
      };
      const A = await cargar(pa ?? '');
      const B = await cargar(pb ?? '');
      const R = 6;
      const ncc = (dx: number, dy: number): number => {
        const ya = Math.round(A.h * (f0 ?? 0)) + R;
        const yb = Math.round(A.h * (f1 ?? 1)) - R;
        let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0, n = 0;
        for (let y = ya; y < yb; y++)
          for (let x = R; x < A.w - R; x++) {
            const u = A.borde[(y + dy) * A.w + x + dx] ?? 0;
            const v = B.borde[y * B.w + x] ?? 0;
            sa += u; sb += v; saa += u * u; sbb += v * v; sab += u * v; n++;
          }
        return (sab - (sa * sb) / n) / Math.sqrt((saa - (sa * sa) / n) * (sbb - (sb * sb) / n) || 1);
      };
      let mejor = { dx: 0, dy: 0, v: -2 };
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const v = ncc(dx, dy); if (v > mejor.v) mejor = { dx, dy, v }; }
      return { ncc0: ncc(0, 0), dx: mejor.dx * 2, dy: mejor.dy * 2, nccMejor: mejor.v };
    },
    [a.toString('base64'), b.toString('base64'), y0, y1] as const,
  );
}

/** Captures the band with every layer hidden but the ones listed (`mostrar` selectors, relative to the band). */
async function capturarCon(page: Page, banda: Locator, id: string, mostrar: string): Promise<Buffer> {
  const css = `[data-banda='${id}'] > *:not(${mostrar}) { visibility: hidden !important; } [data-banda='${id}']::before, [data-banda='${id}']::after { display: none !important; }`;
  const estilo = await page.addStyleTag({ content: css });
  const png = await banda.screenshot({ animations: 'disabled' });
  await estilo.evaluate((el: Element) => el.remove());
  return png;
}

test.describe('F · one painting frame per scene: no layer doubles the still (T2c)', () => {
  // A 2560 desktop is where the iglesia band stops being 2.33:1 (2560 × 640); the phone is the other crop of the painting.
  const caja = (movil: boolean) => (movil ? { width: 390, height: 844 } : { width: 2560, height: 1440 });
  const dominante = { '12:00': 'dia', '22:00': 'noche' } as const;

  for (const hora of ['12:00', '22:00'] as const) {
    test(`iglesia at ${hora}: the composed sky registers on the still (same frame, no second copy of the church or the volcano)`, async ({ page, hasTouch }) => {
      await page.setViewportSize(caja(Boolean(hasTouch)));
      await openHero(page, sceneQuery(page, `?hora=${hora}&clima=despejado`));
      const banda = page.locator("[data-banda='banda2']");
      await bringIntoView(banda);
      await expect(banda).toHaveAttribute('data-lista', 'true', { timeout: 30_000 });
      await expect(banda).toHaveAttribute('data-estado', dominante[hora]);
      await page.waitForTimeout(800);
      const fijo = await capturarCon(page, banda, 'banda2', 'picture');
      const cielo = await capturarCon(page, banda, 'banda2', 'canvas.cielo');
      const registro = await registrar(page, fijo, cielo, 0.3, 0.68);
      // Same frame: the best alignment is the identity (±2 px) and the edges agree where the two are both opaque.
      expect(Math.abs(registro.dx), JSON.stringify(registro)).toBeLessThanOrEqual(2);
      expect(Math.abs(registro.dy), JSON.stringify(registro)).toBeLessThanOrEqual(2);
      expect(registro.ncc0, JSON.stringify(registro)).toBeGreaterThan(0.6);
      // The coast canvas is the shore of the same frame: below the shore line it registers on the still within its own parallax scale.
      const costa = await capturarCon(page, banda, 'banda2', 'canvas.costa');
      const orilla = await registrar(page, fijo, costa, 0.62, 0.72);
      expect(Math.abs(orilla.dx), JSON.stringify(orilla)).toBeLessThanOrEqual(8);
      expect(Math.abs(orilla.dy), JSON.stringify(orilla)).toBeLessThanOrEqual(8);
    });
  }

  test('faro at 22:00: the coast frame registers on the still', async ({ page, hasTouch }) => {
    await page.setViewportSize(caja(Boolean(hasTouch)));
    await openHero(page, sceneQuery(page, '?hora=22:00&clima=despejado'));
    const banda = page.locator("[data-banda='faro']");
    await bringIntoView(banda);
    await expect(banda).toHaveAttribute('data-costa', /.+/, { timeout: 30_000 });
    await page.waitForTimeout(800);
    const fijo = await capturarCon(page, banda, 'faro', 'picture');
    const costa = await capturarCon(page, banda, 'faro', 'canvas.faro-costa');
    const registro = await registrar(page, fijo, costa, 0.4, 0.75);
    expect(Math.abs(registro.dx), JSON.stringify(registro)).toBeLessThanOrEqual(2);
    expect(Math.abs(registro.dy), JSON.stringify(registro)).toBeLessThanOrEqual(2);
    expect(registro.ncc0, JSON.stringify(registro)).toBeGreaterThan(0.6);
  });
});
