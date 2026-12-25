import { expect, test, type Page } from '@playwright/test';
import { hud, openHero } from './hero-helpers';

test.setTimeout(120_000);

// Stage lanchas-realistas (odd/tasks/lanchas-realistas.md): the yellow launch in front on the left (T1), the launch ANCUD seen from astern right of
// the green stilt house (T3) and the sailboat far off in the channel, where the green launch was (T5, L40), in the back layer over the water.
// Phones show only the sailboat (D4); the yellow launch and ANCUD show only where they fit whole (L7, L16, T3).

const yellow = (page: Page) => page.locator('#escena .lancha[data-boat="lancha-amarilla"]');
const sail = (page: Page) => page.locator('#escena .lancha[data-boat="velero"]');
const ancud = (page: Page) => page.locator('#escena .lancha[data-boat="lancha-ancud"]');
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

/** True when the boat's box is wholly inside the viewport, across and down. */
const wholeInViewport = (which: ReturnType<typeof yellow>) =>
  which.evaluate((el) => {
    const box = el.getBoundingClientRect();
    return box.width > 0 && box.left >= 0 && box.right <= window.innerWidth && box.top >= 0 && box.bottom <= window.innerHeight;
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

test('the green launch left the scene (T5, L40): no boat of that name', async ({ page }) => {
  await openHero(page, '?hora=dia&clima=despejado');
  await expect(sail(page)).toBeVisible();
  await expect(page.locator('#escena .lancha[data-boat="lancha-verde"]')).toHaveCount(0);
});

test('1440 x 900 shows the sailboat and ANCUD whole, swelling; a phone only the sailboat; the yellow launch would cover the swans\' water or be cut there', async ({ page }, testInfo) => {
  const phone = testInfo.project.name === 'mobile';
  await openHero(page, '?hora=dia&clima=despejado');
  await expect(sail(page)).toBeVisible();
  expect(await inViewport(page, sail(page))).toBe(true);
  // Each boat shown swells (L11): heave and pitch on the hull and, mirrored, on the reflection, plus two rings on the waterline and the straight
  // CSS foam line: 7 each. The sailboat is cut straight like the yellow launch now (L49, L51), so it runs the foam line too (the green launch's
  // foam was baked along its contour: 6). 1440 x 900: sailboat and ANCUD, 14; phone: the sailboat, 7.
  await expect.poll(() => swell(sail(page))).toEqual(['lancha-heave,lancha-pitch', 'lancha-heave,lancha-pitch']);
  await expect(yellow(page)).toBeHidden();
  if (phone) {
    await expect(ancud(page)).toBeHidden();
  } else {
    await expect(ancud(page)).toBeVisible();
    expect(await wholeInViewport(ancud(page))).toBe(true);
    await expect.poll(() => swell(ancud(page))).toEqual(['lancha-heave,lancha-pitch', 'lancha-heave,lancha-pitch']);
  }
  await expect.poll(() => running(page)).toBe(phone ? 7 : 14);
});

/** The yellow launch's hull box width, in CSS px. */
const yellowWidth = async (page: Page): Promise<number> => (await yellow(page).boundingBox())?.width ?? 0;

test('from 16:9 the yellow launch shows whole and swelling, and from 1.95 bigger (L16); ANCUD whole at 1920 x 1080', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'desktop sizes');
  await page.setViewportSize({ width: 1920, height: 1080 });
  await openHero(page, '?hora=dia&clima=despejado');
  await expect(yellow(page)).toBeVisible();
  expect(await inViewport(page, yellow(page))).toBe(true);
  await expect.poll(() => swell(yellow(page))).toEqual(['lancha-heave,lancha-pitch', 'lancha-heave,lancha-pitch']);
  await expect(ancud(page)).toBeVisible();
  expect(await wholeInViewport(ancud(page))).toBe(true);
  // Yellow 7, ANCUD 7 and the sailboat 7 (straight cut with the CSS foam line, L51; the green launch ran 6: 13 before ANCUD).
  await expect.poll(() => running(page)).toBe(21);
  // 258 picture px at 1080 / 819 px per picture px, plus its 1.5 % margins.
  const first = await yellowWidth(page);
  expect(first).toBeGreaterThan(330);
  await page.setViewportSize({ width: 1920, height: 950 });
  await expect.poll(() => yellowWidth(page)).toBeGreaterThan(380);
  expect(await inViewport(page, yellow(page))).toBe(true);
});

test('at 1024 x 768 the yellow launch and ANCUD would be cut: they are hidden, not moved; the sailboat shows', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'desktop size');
  await page.setViewportSize({ width: 1024, height: 768 });
  await openHero(page, '?hora=dia&clima=despejado');
  await expect(sail(page)).toBeVisible();
  expect(await inViewport(page, sail(page))).toBe(true);
  await expect(yellow(page)).toBeHidden();
  await expect(ancud(page)).toBeHidden();
});

/**
 * The sailboat's sprite box (its sails, mast and hull are inside it) against the hero copy: the text of the name, the title, the status line, the
 * description and the hint (their glyphs' box, not the paragraph's), and the three buttons. True when none of them meets it.
 */
const sailsClearOfCopy = (page: Page) =>
  page.evaluate(() => {
    const sprite = document.querySelector('#escena .lancha[data-boat="velero"] .lancha-casco .lancha-img');
    if (!sprite) return 'no sailboat';
    const s = sprite.getBoundingClientRect();
    const boxes: [string, DOMRect][] = [];
    for (const selector of ['.kicker', '.title', '.headline', '.status', '.desc', '.hint']) {
      const el = document.querySelector(`#hero .hero-copy ${selector}`);
      if (!el || getComputedStyle(el).display === 'none') continue;
      const range = document.createRange();
      range.selectNodeContents(el);
      boxes.push([selector, range.getBoundingClientRect()]);
    }
    document.querySelectorAll('#hero .hero-copy .cta-row > *').forEach((el, i) => boxes.push([`button ${i}`, el.getBoundingClientRect()]));
    if (boxes.length < 8) return `only ${boxes.length} copy boxes`;
    const hit = boxes.filter(([, b]) => b.width > 0 && b.left < s.right && b.right > s.left && b.top < s.bottom && b.bottom > s.top).map(([name]) => name);
    return hit.length ? `sails meet ${hit.join(', ')}` : 'clear';
  });

for (const size of [
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
  { width: 1920, height: 950 },
  { width: 390, height: 844 },
  // Short desktops: the sailboat takes its smaller placement there (L47 review; hero-boats.ts, `maxHeight`).
  { width: 1366, height: 768 },
  { width: 1024, height: 768 },
]) {
  test(`at ${size.width} x ${size.height} the sailboat's sails stay clear of the hero copy and its buttons (T5)`, async ({ page }, testInfo) => {
    test.skip((testInfo.project.name === 'mobile') !== size.width < 901, 'each project its own sizes');
    await page.setViewportSize(size);
    await openHero(page, '?hora=dia&clima=despejado');
    await expect(sail(page)).toBeVisible();
    await expect.poll(() => sailsClearOfCopy(page)).toBe('clear');
  });
}

test('with reduced motion the boats stand still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openHero(page, '?hora=dia&clima=despejado');
  await expect(sail(page)).toBeVisible();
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
