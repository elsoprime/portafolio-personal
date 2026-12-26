import { expect, test, type Locator, type Page } from '@playwright/test';

// Sections under the Hero in the Chiloé style (odd/tasks/fix-puerta-retrato.md T3, láminas 03/04 v2): A day to night, B carved titles,
// C stack in tejuelas, E trayectoria on a rope, the sunset band, and the entrance of every section (owner, 2026-12-26).

const sections = (page: Page) => page.locator('#contenido > section');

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
 * One element per entrance kind on the page: plaques, the tejuela courses, the project cards, the band, the rope's buoys, Contacto, the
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
    page.locator('.horizon img'),
    page.locator('#trayectoria .plaque'),
    page.locator('#trayectoria .knot').last(),
    page.locator('#contacto .plaque'),
    page.locator('#contacto .contact-big'),
    page.locator('footer'),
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

/** sRGB colour of a computed CSS colour (`rgb()`, `rgba()` or `color(srgb …)`, which color-mix() computes to). */
function parseColor(value: string): [number, number, number] {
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

test.describe('B · carved titles', () => {
  test('every section title sits on a wooden plaque with its number on a tejuela, 01 up to Contacto, as in the navbar', async ({ page }) => {
    await page.goto('/');
    const count = await sections(page).count();
    expect(count).toBeGreaterThanOrEqual(3);
    const numbers = await sections(page).evaluateAll((list) =>
      list.map((section) => [section.id, section.querySelector('.plaque .tejuela-num')?.textContent, section.querySelector('.plaque h2')?.id]),
    );
    expect(numbers).toEqual(numbers.map(([id], index) => [id, String(index + 1).padStart(2, '0'), `t-${id}`]));
    const nav = await page.locator('nav[aria-label="Principal"] a .num').allTextContents();
    expect(nav).toEqual(numbers.map(([, num]) => `${num}.`));
    // Contacto, when the profile has its GitHub url, is numbered like the rest («05 Contacto» with Trayectoria), never «_».
    const contacto = numbers.find(([id]) => id === 'contacto');
    if (contacto) expect(contacto[1]).toBe(String(numbers.length).padStart(2, '0'));
    // The number is decoration: the heading is named by its title alone.
    await expect(page.getByRole('heading', { level: 2, name: 'Proyectos', exact: true })).toBeVisible();
    await expect(page.locator('.tejuela-num').first()).toHaveAttribute('aria-hidden', 'true');
  });
});

test.describe('C · stack in tejuelas', () => {
  test('each technology is a tejuela button that turns to the project count on tap and keeps aria-pressed', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#stack .course')).toHaveCount(5);
    const tejuelas = page.locator('#stack button.tj');
    await expect(tejuelas).toHaveCount(14);
    await expect(page.locator('#stack button.tj[aria-pressed="false"]')).toHaveCount(14);
    const nextjs = tejuelas.first();
    await expect(nextjs).toHaveAccessibleName('Next.js 2 proyectos SaaS · este portafolio');
    await expect(tejuelas.nth(1)).toHaveAccessibleName('TypeScript 1 proyecto Frontend y API del SaaS');
    await expect(page.locator('#stack .course').first().locator('.course-label')).toContainText('Interfaces y sitios · 4');

    await bringIntoView(nextjs);
    await nextjs.click();
    await expect(nextjs).toHaveAttribute('aria-pressed', 'true');
    await page.mouse.move(0, 0);
    await expect.poll(() => nextjs.locator('.tj-in').evaluate((element) => new DOMMatrix(getComputedStyle(element).transform).m11)).toBeCloseTo(-1, 2);
    await expect(nextjs.locator('.back')).toContainText('2 proyectos');
    await nextjs.click();
    await expect(nextjs).toHaveAttribute('aria-pressed', 'false');
    await page.mouse.move(0, 0);
    await expect.poll(() => nextjs.locator('.tj-in').evaluate((element) => new DOMMatrix(getComputedStyle(element).transform).m11)).toBeCloseTo(1, 2);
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

test.describe('A · day to night and the sunset band', () => {
  test('the band is the owner’s painting, decorative and lazy: not requested at load, AVIF/WebP once it nears the viewport', async ({ page }) => {
    await page.goto('/');
    const band = page.locator('.horizon');
    await expect(band).toHaveAttribute('aria-hidden', 'true');
    const img = band.locator('img');
    await expect(img).toHaveAttribute('loading', 'lazy');
    await expect(img).toHaveAttribute('alt', '');
    await expect(band.locator('source[type="image/avif"]')).toHaveCount(1);
    await page.waitForLoadState('load');
    expect(await page.evaluate(() => performance.getEntriesByType('resource').some((entry) => entry.name.includes('/secciones/')))).toBe(false);
    await bringIntoView(band);
    await expect.poll(() => img.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth)).toBeGreaterThan(0);
    expect(await img.evaluate((element: HTMLImageElement) => element.currentSrc)).toMatch(/\/secciones\/atardecer-(780|1200|1440)\.(avif|webp)$/);
  });

  test('text keeps AA contrast (4.5 : 1) against every stop of its phase: day, afternoon and night', async ({ page }) => {
    await page.goto('/');
    const has = async (id: string) => (await page.locator(`#${id}`).count()) > 0;
    const hasTrayectoria = await has('trayectoria');
    const phases: Record<string, string[]> = {
      'sobre-mi': ['--d1', '--d0'],
      stack: ['--d0', '--t0'],
      proyectos: ['--t0', '--t1'],
    };
    if (hasTrayectoria) phases.trayectoria = ['--n0', '--n1'];
    if (await has('contacto')) phases.contacto = hasTrayectoria ? ['--n1', '--n2', '--n3'] : ['--n0', '--n1', '--n2', '--n3'];
    const samples = ['.kicker', '.kicker .prompt', ':scope > .lead', '.lead .hl', '.stack-hint', '.more-link', '.contact-big'];
    const failures: string[] = [];
    for (const [id, stops] of Object.entries(phases)) {
      const result = await page.locator(`#${id}`).evaluate(
        (section, { stops, samples }) => {
          const probe = document.createElement('div');
          section.append(probe);
          const backgrounds = stops.map((stop) => {
            probe.style.background = `var(${stop})`;
            return [stop, getComputedStyle(probe).backgroundColor];
          });
          probe.remove();
          const colors = samples.flatMap((selector) => {
            const element = section.querySelector(selector);
            return element ? [[selector, getComputedStyle(element).color]] : [];
          });
          return { backgrounds, colors };
        },
        { stops, samples },
      );
      expect(result.colors.length, `${id} samples`).toBeGreaterThanOrEqual(2);
      for (const [selector, color] of result.colors) {
        for (const [stop, background] of result.backgrounds) {
          const ratio = contrast(color ?? '', background ?? '');
          if (ratio < 4.5) failures.push(`${id} ${selector} on ${stop}: ${ratio.toFixed(2)}`);
        }
      }
    }
    expect(failures).toEqual([]);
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
    for (const target of [page.locator('#stack .course').last(), page.locator('footer')]) {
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
    await expectRevealed(page.locator('footer'), 2_000);
  });

  test('coming back to the home from /proyectos (client navigation), the sections still reveal', async ({ page }) => {
    await page.goto('/proyectos');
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

  test('revealing the sections moves nothing: no layout shift in them (CLS 0)', async ({ page }) => {
    // Only shifts of the sections and the footer count: the navbar's own change of padding once it turns solid (M6.3, navbar.css) is not an entrance.
    await page.addInitScript(() => {
      const shifts: string[] = [];
      Object.assign(window, { __shifts: shifts });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as Array<PerformanceEntry & { value: number; sources: Array<{ node: Node | null }> }>) {
          const inSections = entry.sources.some(({ node }) => node && (document.getElementById('contenido')?.contains(node) || document.querySelector('footer')?.contains(node)));
          if (inSections) shifts.push(`${entry.value} at ${Math.round(entry.startTime)} ms`);
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let top = 0; top <= height; top += 300) {
      await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), top);
      await page.waitForTimeout(60);
    }
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => (window as unknown as { __shifts: string[] }).__shifts)).toEqual([]);
  });
});
