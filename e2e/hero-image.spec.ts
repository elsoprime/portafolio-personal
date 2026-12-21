import { expect, test, type Route } from '@playwright/test';
import { HERO_ASSETS } from '../src/lib/hero-assets';
import { artLayout, hotspotRect } from '../src/lib/hero-layout';
import { heroImagesLoaded, hud, openHero } from './hero-helpers';

test.setTimeout(120_000);

test.describe('hero picture without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the server-rendered background of the current time is visible before any JavaScript: one picture, decoded, at full size', async ({ page }) => {
    await page.goto('/');
    const picture = page.locator('#escena .layer-back .phase img');
    await expect(picture).toHaveCount(1);
    await expect(picture).toBeVisible();
    expect(await picture.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    expect(await picture.getAttribute('src')).toMatch(/^\/hero\/marea\/(day|tarde|night)-1921\.webp$/);
    expect(await picture.getAttribute('fetchpriority')).toBe('high');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    // The coast layer (launches, Caleuche) is server-rendered too.
    await expect(page.locator('#escena .coast .boat')).toHaveCount(2);
    // The blurred first paint (D22) is server-rendered under it, inline.
    await expect(page.locator('#escena .layer-back .phase .phase-blur')).toHaveCount(1);
    await expect(page.locator('#escena .layer-back .phase .phase-blur')).toHaveCSS('background-image', /^url\("data:image\/webp;base64,/);
  });

  test('the LCP image is preloaded with high priority, with the responsive srcset', async ({ page }) => {
    await page.goto('/');
    const preload = page.locator('link[rel="preload"][as="image"]');
    await expect(preload.first()).toHaveAttribute('fetchpriority', 'high');
    await expect(preload.first()).toHaveAttribute('imagesrcset', /\/hero\/marea\/(day|tarde|night)-960\.webp 960w, \/hero\/marea\/(day|tarde|night)-1921\.webp 1921w/);
    await expect(preload.first()).toHaveAttribute('imagesizes', /vw/);
  });
});

test.describe('hero picture', () => {
  test('paints a blurred placeholder at once, inline (no request of its own), and the sharp background replaces it in the same box (D22)', async ({ page }) => {
    const held: Route[] = [];
    let release = false;
    await page.route(/\/hero\/marea\/(day|tarde|night)-\d+\.webp/, async (route) => {
      if (release) await route.continue();
      else held.push(route);
    });
    const requests: string[] = [];
    page.on('request', (request) => requests.push(request.url()));
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const placeholder = page.locator('#escena .layer-back .phase .phase-blur');
    const sharpImage = page.locator('#escena .layer-back .phase img[fetchpriority="high"]');
    await expect(placeholder).toHaveCount(1);
    await expect(placeholder).toBeVisible();
    await expect(placeholder).toHaveCSS('background-image', /^url\("data:image\/webp;base64,/);
    await expect(placeholder).toHaveCSS('filter', /blur\(/);
    await expect.poll(() => held.length, { message: 'the sharp background is requested (and held)' }).toBeGreaterThan(0);
    expect(await sharpImage.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), 'the sharp image is still on the network').toBe(false);
    await test.info().attach('first-paint-placeholder', { body: await page.screenshot(), contentType: 'image/png' });
    // The placeholder costs no request: every hero background request is a sharp file, and nothing was fetched as a data URL.
    expect(requests.filter((url) => url.startsWith('data:'))).toEqual([]);
    expect(requests.filter((url) => /\/hero\/marea\/(day|tarde|night)-/.test(url)).every((url) => /-(960|1921)\.webp$/.test(url))).toBe(true);
    const before = await placeholder.boundingBox();

    release = true;
    for (const route of held.splice(0)) await route.continue();
    await expect.poll(() => sharpImage.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), { timeout: 30_000 }).toBe(true);
    await test.info().attach('sharp-loaded', { body: await page.screenshot(), contentType: 'image/png' });
    // Same box before and after (no layout shift), and the sharp picture covers the placeholder exactly, on top of it.
    expect(await placeholder.boundingBox()).toEqual(before);
    const sharpBox = await sharpImage.boundingBox();
    expect(sharpBox).toEqual(before);
    await expect(sharpImage).toHaveCSS('opacity', '1');
    expect(await page.evaluate(() => {
      const blur = document.querySelector('#escena .phase .phase-blur');
      const img = document.querySelector('#escena .phase img[fetchpriority="high"]');
      return Boolean(blur && img && blur.compareDocumentPosition(img) & Node.DOCUMENT_POSITION_FOLLOWING) && getComputedStyle(img ?? document.body).position === 'relative';
    }), 'the sharp image is painted over the placeholder').toBe(true);
  });

  test('with reduced motion the placeholder is swapped without any fade', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    for (const selector of ['#escena .phase .phase-blur', '#escena .phase img[fetchpriority="high"]']) {
      await expect(page.locator(selector)).toHaveCSS('transition-duration', '0s');
      expect(await page.locator(selector).evaluate((element) => element.getAnimations().length), selector).toBe(0);
    }
  });

  test('loads the other times of day only on the first touch of the slider, never three.js', async ({ page }) => {
    const scripts: { url: string; body: string }[] = [];
    page.on('response', (response) => {
      if (response.request().resourceType() === 'script') scripts.push({ url: response.url(), body: '' });
    });
    await openHero(page, '?hora=dia');
    await expect(page.locator('#escena .layer-back .phase img')).toHaveCount(1);
    await heroImagesLoaded(page);
    await expect(page.locator('#escena .layer-back .phase img')).toHaveCount(1 + 2);
    expect(scripts.length).toBeGreaterThan(0);
    for (const script of scripts) {
      const response = await page.request.get(script.url);
      const text = await response.text();
      expect(text, script.url).not.toContain('WebGLRenderer');
      expect(script.url).not.toMatch(/three/i);
    }
  });

  test('the picture box and every house hotspot sit where the cover math says', async ({ page }) => {
    await openHero(page);
    const hero = await page.locator('#hero').boundingBox();
    expect(hero).not.toBeNull();
    if (!hero) return;
    const size = { width: hero.width, height: hero.height };
    const art = artLayout(size, HERO_ASSETS);
    const box = await page.locator('#hero .hero-art').boundingBox();
    expect(box?.x).toBeCloseTo(hero.x + art.x, 0);
    expect(box?.y).toBeCloseTo(hero.y + art.y, 0);
    expect(box?.width).toBeCloseTo(art.width, 0);
    expect(box?.height).toBeCloseTo(art.height, 0);
    for (let index = 0; index < 4; index++) {
      const expected = hotspotRect(size, HERO_ASSETS, index);
      const spot = await page.locator(`#hero .hotspot[data-house="${index}"]`).boundingBox();
      expect(spot?.x, `house ${index} x`).toBeCloseTo(hero.x + expected.x, 0);
      expect(spot?.y, `house ${index} y`).toBeCloseTo(hero.y + expected.y, 0);
      expect(spot?.width, `house ${index} width`).toBeCloseTo(expected.width, 0);
      expect(spot?.height, `house ${index} height`).toBeCloseTo(expected.height, 0);
    }
  });

  test('the slider crossfades the renders: day, then tarde, then night are the visible one', async ({ page }) => {
    await openHero(page);
    await heroImagesLoaded(page);
    const slider = hud(page).getByRole('slider', { name: 'Hora de la escena' });
    const opacity = (phase: string) => page.locator(`#escena .layer-back .phase[data-phase="${phase}"]`);
    await slider.fill('0');
    await expect(opacity('tarde')).toHaveCSS('opacity', '0');
    await expect(opacity('night')).toHaveCSS('opacity', '0');
    await slider.fill('50');
    await expect(opacity('tarde')).toHaveCSS('opacity', '1');
    await expect(opacity('night')).toHaveCSS('opacity', '0');
    await slider.fill('100');
    await expect(opacity('night')).toHaveCSS('opacity', '1');
    await slider.fill('75');
    await expect(opacity('tarde')).toHaveCSS('opacity', '1');
    await expect(opacity('night')).toHaveCSS('opacity', '0.5');
  });

  test('the blend holds one picture for most of each half, so two half-suns only show in the middle', async ({ page }) => {
    await openHero(page);
    await heroImagesLoaded(page);
    const slider = hud(page).getByRole('slider', { name: 'Hora de la escena' });
    const opacity = (phase: string) => page.locator(`#escena .layer-back .phase[data-phase="${phase}"]`);
    await slider.fill('15');
    await expect(opacity('tarde')).toHaveCSS('opacity', '0');
    await slider.fill('35');
    await expect(opacity('tarde')).toHaveCSS('opacity', '1');
    await slider.fill('65');
    await expect(opacity('night')).toHaveCSS('opacity', '0');
    await slider.fill('85');
    await expect(opacity('night')).toHaveCSS('opacity', '1');
  });

  test('every house hotspot is at least 44 x 44 CSS px and fully inside the viewport', async ({ page }) => {
    await openHero(page);
    const view = page.viewportSize();
    expect(view).not.toBeNull();
    for (let index = 0; index < 4; index++) {
      const box = await page.locator(`#hero .hotspot[data-house="${index}"]`).boundingBox();
      expect(box, `house ${index}`).not.toBeNull();
      if (!box || !view) continue;
      expect(box.width, `house ${index} width`).toBeGreaterThanOrEqual(44);
      expect(box.height, `house ${index} height`).toBeGreaterThanOrEqual(44);
      expect(box.x, `house ${index} left`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `house ${index} right`).toBeLessThanOrEqual(view.width);
      expect(box.y, `house ${index} top`).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height, `house ${index} bottom`).toBeLessThanOrEqual(view.height);
    }
  });

  test('the launches rock in place and, at night, the Caleuche shows: on a phone all of them are inside the viewport', async ({ page }) => {
    await openHero(page, '?hora=noche&clima=despejado');
    const view = page.viewportSize();
    const phone = test.info().project.name === 'mobile';
    for (const selector of ['#escena .coast .boat image, #escena .coast .boat use', '#escena .coast-legend .marea-caleuche image']) {
      const targets = page.locator(selector);
      expect(await targets.count(), selector).toBeGreaterThan(0);
      const box = await targets.first().boundingBox();
      expect(box, selector).not.toBeNull();
      if (!box || !view || !phone) continue;
      expect(box.x, `${selector} left`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${selector} right`).toBeLessThanOrEqual(view.width);
    }
    await expect(page.locator('#escena .coast-legend .legend')).toHaveCSS('opacity', '1');
    // They rock at their moorings: a few px, never sail.
    const boat = page.locator('#escena .coast .boat').first();
    const xs: number[] = [];
    for (let i = 0; i < 4; i++) {
      xs.push((await boat.boundingBox())?.x ?? 0);
      await page.waitForTimeout(400);
    }
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(5);
  });

  test('the old broom brujos are gone from the coast SVG (S17): the night figures are the cast of hero-myth, and none of our own silhouettes remains (D11)', async ({ page }) => {
    await openHero(page, '?hora=noche&clima=despejado');
    await expect(page.locator('#escena .brujo, #escena #marea-brujo, #escena .coast-legend .legend .place')).toHaveCount(0);
    const own = await page.evaluate(() => document.querySelectorAll('#escena .night-sky, #escena [data-figure], #escena [class~="pincoya"], #escena [class~="trauco"]').length);
    expect(own).toBe(0);
    await expect(page.locator('#escena .coast-legend .legend')).toHaveCSS('opacity', '1');
  });

  test('with reduced motion nothing in the page is animating', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page);
    await heroImagesLoaded(page);
    await page.waitForTimeout(500);
    const running = await page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length);
    expect(running).toBe(0);
  });
});

test.describe('hero picture on a short viewport (the hero keeps its 700px floor on a 334px-tall window, so the picture box is wider than the viewport)', () => {
  // The observed pixelation: 537 x 334 at DPR 1 renders a ~1115px picture box, while the old `sizes` resolved to 783px there and the browser picked the 960px file for it.
  test.use({ viewport: { width: 537, height: 334 }, deviceScaleFactor: 1 });

  test('serves the background at the width of the picture box: the sizes hint carries the container 700px floor, so the browser picks the 1921px file, not 960', async ({ page }) => {
    await openHero(page);
    const hero = await page.locator('#hero').boundingBox();
    expect(hero).not.toBeNull();
    if (!hero) return;
    const art = artLayout({ width: hero.width, height: hero.height }, HERO_ASSETS);
    expect(art.width, 'the box really is wider than the small file').toBeGreaterThan(960);
    const picture = page.locator('#escena .layer-back .phase img').first();
    await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.currentSrc), { message: 'the picture is picked' }).toMatch(/\/hero\/marea\/\w+-\d+\.webp$/);
    const picked = await picture.evaluate((img: HTMLImageElement) => ({ src: img.currentSrc, natural: img.naturalWidth }));
    expect(picked.src, 'no file narrower than the box it is painted on').toMatch(/-1921\.webp$/);
    // With `w` descriptors `naturalWidth` is density-corrected (resource / density), so it reports the box width it covers, not the file's pixels.
    expect(picked.natural, 'the pick covers the whole box').toBeGreaterThanOrEqual(Math.round(art.width));
    // And the picked file itself carries the full source width: nothing was encoded narrower than what the box needs.
    const raw = await picture.evaluate(async (img: HTMLImageElement) => {
      const blob = await (await fetch(img.currentSrc, { cache: 'no-store' })).blob();
      const probe = new Image();
      probe.src = URL.createObjectURL(blob);
      await probe.decode();
      return probe.naturalWidth;
    });
    expect(raw, 'the served file is the full 1921px source').toBe(HERO_ASSETS.width);
  });
});
