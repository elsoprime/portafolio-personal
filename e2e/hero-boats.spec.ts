import { expect, test, type Page } from '@playwright/test';
import { hud, openHero } from './hero-helpers';

test.setTimeout(120_000);

// Stage lanchas-realistas, T1 (odd/tasks/lanchas-realistas.md): the yellow launch in front on the left and the green one far off in the channel,
// in the back layer over the water. Phones show only the far one (D4); the yellow one shows only where it fits whole and clear of the swans (L7, L16).

const yellow = (page: Page) => page.locator('#escena .lancha[data-boat="lancha-amarilla"]');
const green = (page: Page) => page.locator('#escena .lancha[data-boat="lancha-verde"]');
const running = (page: Page) => page.locator('#escena .lancha').evaluateAll((nodes) => nodes.flatMap((node) => node.getAnimations({ subtree: true })).filter((a) => a.playState === 'running').length);
/** The animations running on one boat's hull sprite and reflection sprite: the swell (heave and pitch) on both. */
const swell = (which: ReturnType<typeof yellow>) =>
  which.evaluate((el) =>
    [...el.querySelectorAll('.lancha-img')].map((img) =>
      img
        .getAnimations()
        .filter((a) => a.playState === 'running')
        .map((a) => (a instanceof CSSAnimation ? a.animationName : ''))
        .sort()
        .join(','),
    ),
  );

/** True when the element's box is inside the viewport horizontally. */
const inViewport = (page: Page, which: ReturnType<typeof yellow>) =>
  which.evaluate((el) => {
    const box = el.getBoundingClientRect();
    return box.left >= 0 && box.right <= window.innerWidth && box.width > 0;
  });

test('the boats sit in the back layer, after the water, before the dusk veils; hidden from assistive tech', async ({ page }) => {
  await openHero(page, '?hora=dia&clima=despejado');
  const order = await page.locator('#escena .layer-back').evaluate((layer) => [...layer.children].map((child) => child.className.split(' ')[0]));
  const at = (name: string) => order.indexOf(name);
  expect(at('lanchas')).toBeGreaterThan(at('water-host'));
  expect(at('lanchas')).toBeLessThan(at('blend-dip'));
  expect(at('lanchas')).toBeLessThan(at('sun-dim'));
  await expect(page.locator('#escena .lanchas')).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator('#escena .lanchas')).toHaveCSS('pointer-events', 'none');
});

test('1440 x 900 and a phone show only the far green one, swelling: there the yellow launch would cover the swans\' water or be cut', async ({ page }) => {
  await openHero(page, '?hora=dia&clima=despejado');
  await expect(green(page)).toBeVisible();
  expect(await inViewport(page, green(page))).toBe(true);
  // Each boat shown swells (L11): heave and pitch on the hull and, mirrored, on the reflection, plus two rings on the waterline. The green one's
  // foam is baked into its sprite along its own bottom (L25-L28), so only the yellow one runs the straight CSS foam line: green 6, yellow 7.
  await expect.poll(() => swell(green(page))).toEqual(['lancha-heave,lancha-pitch', 'lancha-heave,lancha-pitch']);
  await expect(yellow(page)).toBeHidden();
  await expect.poll(() => running(page)).toBe(6);
});

/** The yellow launch's hull box width, in CSS px. */
const yellowWidth = async (page: Page): Promise<number> => (await yellow(page).boundingBox())?.width ?? 0;

test('from 16:9 the yellow launch shows whole and swelling, and from 1.95 bigger (L16)', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'desktop sizes');
  await page.setViewportSize({ width: 1920, height: 1080 });
  await openHero(page, '?hora=dia&clima=despejado');
  await expect(yellow(page)).toBeVisible();
  expect(await inViewport(page, yellow(page))).toBe(true);
  await expect.poll(() => swell(yellow(page))).toEqual(['lancha-heave,lancha-pitch', 'lancha-heave,lancha-pitch']);
  await expect.poll(() => running(page)).toBe(13);
  // 258 picture px at 1080 / 819 px per picture px, plus its 1.5 % margins.
  const first = await yellowWidth(page);
  expect(first).toBeGreaterThan(330);
  await page.setViewportSize({ width: 1920, height: 950 });
  await expect.poll(() => yellowWidth(page)).toBeGreaterThan(380);
  expect(await inViewport(page, yellow(page))).toBe(true);
});

test('at 1024 x 768 the yellow launch would be cut: it is hidden, not moved', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'desktop size');
  await page.setViewportSize({ width: 1024, height: 768 });
  await openHero(page, '?hora=dia&clima=despejado');
  await expect(green(page)).toBeVisible();
  await expect(yellow(page)).toBeHidden();
});

test('with reduced motion the boats stand still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openHero(page, '?hora=dia&clima=despejado');
  await expect(green(page)).toBeVisible();
  expect(await running(page)).toBe(0);
});

test('Pausar stops the swell, the foam and the rings', async ({ page }) => {
  await openHero(page, '?hora=dia&clima=despejado');
  await expect.poll(() => running(page)).toBeGreaterThan(0);
  await hud(page).getByRole('button', { name: 'Pausar' }).click();
  await expect.poll(() => running(page)).toBe(0);
});

test('by night the boats are darkened with the picture, with no light of their own', async ({ page }) => {
  await openHero(page, '?hora=noche&clima=despejado');
  await expect.poll(() => page.locator('#hero').evaluate((el) => getComputedStyle(el).getPropertyValue('--o-night').trim())).toBe('1');
  const filter = await page.locator('#escena .lanchas').evaluate((el) => getComputedStyle(el).filter);
  const brightness = Number(/brightness\(([\d.]+)\)/.exec(filter)?.[1] ?? '1');
  expect(brightness).toBeLessThan(0.6);
});
