import { expect, test, type Page } from '@playwright/test';
import { HERO_FILES } from '../src/lib/hero-assets';
import { heroImagesLoaded, openHero } from './hero-helpers';

/*
 * Stage M6.3 T3 (S6, S7, criterion 7): screens wider than a phone get the 2560 and 3840 backgrounds as they need them, phones never do.
 * The <picture> picks one width per screen, the two preloads (complementary media) ask for that same file, the water reuses it and
 * draws at its width. No `?hora=`: the scene follows the server's fixed time, so the test runs the same in dev and in production.
 */
test.setTimeout(180_000);

const BACKGROUND = /\/hero\/marea\/(day|tarde|night)-(\d+)\.(?:[0-9a-f]{8}\.)?webp(?:[?#]|$)/;
const HASHED = (width: number): RegExp => new RegExp(`/hero/marea/(day|tarde|night)-${width}\\.[0-9a-f]{8}\\.webp$`);

type Response = { url: string; type: string; status: number; cached: boolean };
type Backgrounds = { urls: string[]; widths: Map<string, Set<number>>; responses: Response[]; first: Map<string, string> };

/** Real downloads: answered by the server with the file (200), not from the HTTP or memory cache. */
const transfers = (seen: Backgrounds): string[] => seen.responses.filter((r) => r.status === 200 && !r.cached).map((r) => r.url);

/** Who sent the first request of each background: `image` (the <img> or its preload) or `fetch` (the water). */
const firstRequests = (seen: Backgrounds): string[] => [...new Set(seen.first.values())];

/**
 * Every request for a hero background (the <img>, the preloads, the deferred phases and the water's textures) and, through CDP, how each was
 * answered: the water reads the picked file again from the HTTP cache (`force-cache`, hero-water.tsx), which is a request but no download.
 */
async function trackBackgrounds(page: Page): Promise<Backgrounds> {
  const seen: Backgrounds = { urls: [], widths: new Map(), responses: [], first: new Map() };
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  const fromMemory = new Set<string>();
  cdp.on('Network.requestServedFromCache', (event) => fromMemory.add(event.requestId));
  cdp.on('Network.responseReceived', (event) => {
    if (BACKGROUND.test(event.response.url)) seen.responses.push({ url: event.response.url, type: event.type, status: event.response.status, cached: Boolean(event.response.fromDiskCache) || fromMemory.has(event.requestId) });
  });
  page.on('request', (request) => {
    const match = BACKGROUND.exec(request.url());
    if (!match?.[1]) return;
    seen.urls.push(request.url());
    if (!seen.first.has(request.url())) seen.first.set(request.url(), request.resourceType());
    const set = seen.widths.get(match[1]) ?? new Set<number>();
    set.add(Number(match[2]));
    seen.widths.set(match[1], set);
  });
  return seen;
}

/** A fast device for the water's guard (the timestamps it reads), as in hero-water.spec.ts: the water runs whatever the test machine's GPU. */
async function fastDevice(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    let fake = 0;
    window.requestAnimationFrame = (callback: FrameRequestCallback) =>
      raf(() => {
        fake += 16.7;
        callback(fake);
      });
  });
}

const lcp = (page: Page) => page.locator('#escena img[fetchpriority="high"]');
const lcpSrc = (page: Page): Promise<string> => lcp(page).evaluate((img: HTMLImageElement) => img.currentSrc);

/** Where the water canvas sits: its rect, the picture layer's rect (the canvas host is placed in it), its backing size and its `data-band`. */
const waterGeometry = (page: Page) =>
  page.locator('#escena .water-canvas').evaluate((c: HTMLCanvasElement) => {
    const host = c.parentElement;
    const layer = host?.parentElement?.getBoundingClientRect();
    const rect = c.getBoundingClientRect();
    return { px: c.width, cssWidth: host?.clientWidth ?? 0, top: rect.top, bottom: rect.bottom, layerTop: layer?.top ?? 0, layerHeight: layer?.height ?? 0, layerBottom: layer?.bottom ?? 0, band: host?.dataset.band ?? null };
  });

/** Opens the hero, waits for the water to settle, touches the time slider (all three phases load) and lets the water fetch what it wants. */
async function loadEverything(page: Page): Promise<void> {
  await openHero(page);
  await expect(page.locator('.water-host')).toHaveAttribute('data-state', /^(on|fallback|unsupported)$/, { timeout: 90_000 });
  await heroImagesLoaded(page);
  await page.waitForTimeout(1500);
}

for (const dpr of [2, 3]) {
  test.describe(`a 390 x 844 phone at ${dpr}x`, () => {
    test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: dpr, hasTouch: true });

    test('never requests the 2560 or 3840 backgrounds, also after touching the time slider, and gets each phase at one width', async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'mobile', 'phone sizes');
      await fastDevice(page);
      const seen = await trackBackgrounds(page);
      await loadEverything(page);
      expect(await lcpSrc(page)).toMatch(/-(960|1921)\.[0-9a-f]{8}\.webp$/);
      expect([...seen.widths.keys()].sort()).toEqual(['day', 'night', 'tarde']);
      expect(seen.urls.filter((url) => /-(2560|3840)\./.test(url))).toEqual([]);
      for (const [phase, set] of seen.widths) expect(set.size, phase).toBe(1);
      expect(transfers(seen), 'one download per phase').toHaveLength(3);
      expect(firstRequests(seen), 'the <img> starts every download, never the water').toEqual(['image']);
      // Phones keep today's water: over the whole picture, 1921 px at most, the pixel ratio capped at 1.4.
      await expect(page.locator('.water-host')).toHaveAttribute('data-state', 'on');
      const water = await waterGeometry(page);
      expect(water.band).toBeNull();
      expect(Math.abs(water.top - water.layerTop)).toBeLessThan(1);
      expect(water.px).toBe(Math.max(2, Math.min(1921, Math.round(water.cssWidth * Math.min(dpr, 1.4)))));
    });
  });
}

const LARGE = [
  { viewport: { width: 1920, height: 1080 }, dpr: 1, picked: 2560 },
  { viewport: { width: 1440, height: 900 }, dpr: 2, picked: 3840 },
  { viewport: { width: 2560, height: 1440 }, dpr: 1, picked: 3840 },
] as const;

for (const { viewport, dpr, picked } of LARGE) {
  test.describe(`a ${viewport.width} x ${viewport.height} screen at ${dpr}x`, () => {
    test.use({ viewport, deviceScaleFactor: dpr });

    test(`uses the ${picked} background, requests each phase at that one width (water included) and the LCP file once, and the water covers only the sea`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'desktop', 'large screens');
      await fastDevice(page);
      const seen = await trackBackgrounds(page);
      await loadEverything(page);
      const src = await lcpSrc(page);
      expect(src).toMatch(HASHED(picked));
      expect([...seen.widths.keys()].sort()).toEqual(['day', 'night', 'tarde']);
      for (const [phase, set] of seen.widths) expect([...set], phase).toEqual([picked]);
      // One download per phase, and one for the LCP file: the matching preload and the <img> are the same download, the other preload asks for nothing.
      expect(transfers(seen).sort()).toEqual([...new Set(transfers(seen))].sort());
      expect(transfers(seen)).toHaveLength(3);
      // The water reads a file only after its <img> has it: a fetch sent first downloads it and the <img> may download it again (M6.3 T3).
      expect(firstRequests(seen), 'the <img> starts every download, never the water').toEqual(['image']);
      expect(transfers(seen).filter((url) => url === src)).toHaveLength(1);

      await expect(page.locator('.water-host')).toHaveAttribute('data-state', 'on');
      // The water read the same file from the HTTP cache: a request, 0 bytes on the network.
      const water = seen.responses.filter((r) => r.url === src && r.type === 'Fetch');
      expect(water.length, 'the water fetched the picked file').toBeGreaterThan(0);
      for (const r of water) expect(r.cached, 'the water fetch is a cache hit').toBe(true);
      // Owner: «Agua solo en el mar». The canvas starts at the horizon (536 of 819) and ends with the picture: the sky, the volcano and the
      // houses above the water are the <img> itself, no canvas over them.
      const band = await waterGeometry(page);
      const horizon = band.layerTop + (band.layerHeight * 536) / 819;
      expect(Number(band.band)).toBeCloseTo(536 / 819, 3);
      expect(Math.abs(band.top - horizon), 'canvas top at the horizon').toBeLessThan(2);
      expect(Math.abs(band.bottom - band.layerBottom), 'canvas bottom at the picture bottom').toBeLessThan(1);
      // The band at the box's full pixel ratio, up to the picked file and the 3072 px band cap (the widest within 8 ms a frame at 2560 x 1440).
      expect(band.px).toBe(Math.min(picked, Math.round(band.cssWidth * dpr), 3072));
      expect(band.px).toBeGreaterThan(1921);
    });
  });
}

test.describe('the LCP preloads', () => {
  test.use({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });

  test('are exactly two, high priority, with the <source> media split at 900 px: the wide one offers 2560 and 3840, the phone one never', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'one run is enough: the links are in the server HTML');
    const seen = await trackBackgrounds(page);
    await page.goto('/');
    const links = page.locator('link[rel="preload"][as="image"][fetchpriority="high"]');
    await expect(links).toHaveCount(2);
    const attrs = await links.evaluateAll((all) => all.map((link) => ({ media: link.getAttribute('media'), srcset: link.getAttribute('imagesrcset') ?? '', sizes: link.getAttribute('imagesizes') })));
    expect(attrs.map((a) => a.media).sort()).toEqual(['(max-width: 900px)', '(min-width: 901px)']);
    const source = await page.locator('#escena .phase picture source').first().evaluate((s: HTMLSourceElement) => ({ media: s.media, srcset: s.srcset, sizes: s.sizes }));
    const wide = attrs.find((a) => a.media === '(min-width: 901px)');
    const phone = attrs.find((a) => a.media === '(max-width: 900px)');
    expect(wide).toEqual({ media: source.media, srcset: source.srcset, sizes: source.sizes });
    expect(wide?.srcset).toMatch(/ 2560w, .* 3840w$/);
    expect(phone?.srcset).not.toMatch(/-(2560|3840)\./);
    await expect.poll(() => lcp(page).evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), { timeout: 30_000 }).toBe(true);
    // Only the matching preload produces a request: the LCP phase is fetched once, at 2560, and never at the phone list's 1921.
    const phase = /\/(day|tarde|night)-/.exec(await lcpSrc(page))?.[1] ?? '';
    expect(transfers(seen).filter((url) => url.includes(`/${phase}-`))).toEqual([await lcpSrc(page)]);
  });
});

for (const { viewport, dpr, project } of [
  { viewport: { width: 390, height: 844 }, dpr: 2, project: 'mobile' },
  { viewport: { width: 1440, height: 900 }, dpr: 1, project: 'desktop' },
  { viewport: { width: 2560, height: 1440 }, dpr: 1, project: 'desktop' },
] as const) {
  test.describe(`layout at ${viewport.width} x ${viewport.height}`, () => {
    test.use({ viewport, deviceScaleFactor: dpr });

    test('does not shift while the backgrounds arrive (CLS 0)', async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== project, 'one project per size');
      await page.addInitScript(() => {
        Reflect.set(window, '__cls', 0);
        Reflect.set(window, '__shifts', []);
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            const shift = entry as PerformanceEntry & { value?: number; hadRecentInput?: boolean; sources?: { node: Node | null; previousRect: DOMRect; currentRect: DOMRect }[] };
            if (shift.hadRecentInput) continue;
            Reflect.set(window, '__cls', Number(Reflect.get(window, '__cls')) + (shift.value ?? 0));
            const who = (shift.sources ?? []).map((s) => (s.node instanceof Element ? `${s.node.tagName.toLowerCase()}.${s.node.className}` : `(gone ${JSON.stringify(s.previousRect)} -> ${JSON.stringify(s.currentRect)})`));
            (Reflect.get(window, '__shifts') as string[]).push(`${Math.round(shift.startTime)}ms ${shift.value}: ${who.join(', ')}`);
          }
        }).observe({ type: 'layout-shift', buffered: true });
      });
      await openHero(page);
      await expect.poll(() => lcp(page).evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), { timeout: 30_000 }).toBe(true);
      await page.waitForTimeout(1500);
      const shifts = await page.evaluate(() => (Reflect.get(window, '__shifts') as string[]).join('\n'));
      expect(await page.evaluate(() => Number(Reflect.get(window, '__cls'))), shifts).toBe(0);
    });
  });
}

test('the hashed backgrounds are cached immutable for a year; the sprites with fixed names are not', async ({ request }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'headers, once');
  for (const name of [HERO_FILES.day[3840], HERO_FILES.night[960]]) {
    const response = await request.get(`/hero/marea/${name}`);
    expect(response.status(), name).toBe(200);
    expect(response.headers()['cache-control'], name).toBe('public, max-age=31536000, immutable');
  }
  const sprite = await request.get('/hero/marea/luna.webp');
  expect(sprite.status()).toBe(200);
  expect(sprite.headers()['cache-control'] ?? '').not.toMatch(/immutable/);
});
