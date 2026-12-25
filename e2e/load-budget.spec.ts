import { expect, test, type Page } from '@playwright/test';
import { sceneTime } from '@/lib/ancud-time';
import { phaseWeights } from '@/lib/hero-phase';
import { heroImagesLoaded, hud, openHero } from './hero-helpers';

/*
 * Load budget (D15, audit L33): on a phone with a 2x screen each background is downloaded at ONE width, the one the <img> picked
 * (the WebGL water reuses it), and the backgrounds of the other times of day only come with the first touch of the slider.
 * No `?hora=` (a development-only override). The browser clock is pinned (`page.clock.setFixedTime`) and so are the sunrise and sunset the HUD
 * receives from the server, so the result depends only on the pinned time and not on the real hour or the day's real sun. The test runs
 * the same against the dev server and a production build (`npm run build`, then `npx next start -H 127.0.0.1 -p 3000` before
 * `npx playwright test e2e/load-budget.spec.ts`; the config reuses a server already on port 3000).
 */
// A document answered by `route.fulfill` counts as public to Chromium, which then blocks its own requests to 127.0.0.1 (net::ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS) and the page never hydrates: this browser turns that check off for the file.
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, launchOptions: { args: ['--disable-features=LocalNetworkAccessChecks'] } });

/** Bytes of each phone background on main before stage M6.3 T3 (399ea8f, `git cat-file -s`): the phone must not pay more than this (criterion 8). */
const BEFORE_T3: Readonly<Record<number, Readonly<Record<string, number>>>> = {
  960: { day: 59706, tarde: 48056, night: 45730 },
  1921: { day: 189772, tarde: 164300, night: 146684 },
};

/** Sun hours the HUD gets (decimal local hours in Ancud): the blend windows then sit at 05:33-05:42 and 21:48-21:57. */
const SUNRISE = 6;
const SUNSET = 21.5;
/** The e2e server renders the LCP at a fixed noon (`HERO_SCENE_NOW`, playwright.config.ts), so the picture of the LCP is always `day`. */
const LCP_PHASE = 'day';

/** Phases the page may request before any touch at an Ancud time: the one of the LCP plus those that weigh in the blend (`HeroDeferredPhases`). */
function expectedBeforeTouch(time: string): { t: number; phases: string[] } {
  const [hour = 0, minute = 0] = time.split(':').map(Number);
  const t = sceneTime(hour + minute / 60, SUNRISE, SUNSET).t;
  const weights = phaseWeights(t);
  const phases = [LCP_PHASE, ...(['day', 'tarde', 'night'] as const).filter((phase) => phase !== LCP_PHASE && weights[phase] > 0)];
  return { t, phases: phases.sort() };
}
const TIMES = ['03:00', '05:38', '06:30', '12:00', '21:52', '23:00'] as const;

/**
 * Pins the sun the HUD starts with. The page hands the server's Open-Meteo weather to the HUD inside the document (RSC payload): the server
 * fetches it, so `page.route` on the API cannot reach it, and the browser only asks `/api/clima` after 15 minutes of its (frozen) clock.
 * So the payload is rewritten. With no weather on the server the payload has none and the HUD uses `approximateSunHours`, which on
 * 25 December is 06:00 and 21:30 to the minute: the same pinned sun.
 */
async function pinSun(page: Page): Promise<void> {
  await page.route(
    (url) => url.pathname === '/',
    async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replace(/(\\?"sunrise\\?":)[\d.]+/g, `$1${SUNRISE}`).replace(/(\\?"sunset\\?":)[\d.]+/g, `$1${SUNSET}`);
      await route.fulfill({ response, body });
    },
  );
}

for (const time of TIMES) {
  test(`a phone with a 2x screen downloads one width per hero background, and the others only after the first touch of the slider (${time})`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'phone budget');
    await page.clock.setFixedTime(new Date(`2026-12-25T${time}:00-03:00`));
    await pinSun(page);
    const widths = new Map<string, Set<number>>();
    const BACKGROUND = /\/hero\/marea\/(day|tarde|night)-(\d+)\.(?:[0-9a-f]{8}\.)?(?:avif|webp)/;
    page.on('request', (request) => {
      const match = BACKGROUND.exec(request.url());
      if (!match?.[1]) return;
      const set = widths.get(match[1]) ?? new Set<number>();
      set.add(Number(match[2]));
      widths.set(match[1], set);
    });
    const bytes = new Map<string, number>();
    page.on('response', async (response) => {
      const phase = BACKGROUND.exec(response.url())?.[1];
      if (phase && response.ok()) bytes.set(response.url(), (await response.body()).length);
    });
    await openHero(page);
    // The water mounts after the page is idle and has settled once it is no longer "loading" (on, fallback or unsupported).
    await expect(page.locator('.water-host')).toHaveAttribute('data-state', /^(measuring|on|fallback|unsupported)$/, { timeout: 30_000 });
    const picked = await page.locator('#escena img[fetchpriority="high"]').evaluate((img) => Number(/-(\d+)\.(?:[0-9a-f]{8}\.)?\w+$/.exec((img as HTMLImageElement).currentSrc)?.[1]));
    expect(picked).toBeGreaterThan(0);
    // The HUD runs on the pinned time, and before any touch only the LCP phase and those that weigh in the blend at that time are requested, each at one width.
    const expected = expectedBeforeTouch(time);
    await expect(hud(page)).toHaveAttribute('data-scene-time', expected.t.toFixed(2));
    expect([...widths.keys()].sort(), `phases requested before any touch at ${time} (t = ${expected.t.toFixed(2)})`).toEqual(expected.phases);
    for (const [phase, set] of widths) expect([...set], `${phase} before any touch`).toEqual([picked]);

    await heroImagesLoaded(page);
    await expect.poll(() => [...widths.keys()].sort(), { timeout: 30_000 }).toEqual(['day', 'night', 'tarde']);
    // Let the water fetch whatever it wants after the touch, then every background has been requested at exactly the width of the <img>.
    await page.waitForTimeout(1500);
    for (const [phase, set] of widths) expect([...set], phase).toEqual([picked]);
    // And the phone pays no more than before the large screens got their 2560 and 3840 files (M6.3 T3, criterion 8).
    await expect.poll(() => bytes.size, { timeout: 30_000 }).toBe(3);
    const paid = [...bytes.values()].reduce((sum, n) => sum + n, 0);
    const before = Object.values(BEFORE_T3[picked] ?? {}).reduce((sum, n) => sum + n, 0);
    expect(before, `bytes before T3 at ${picked}`).toBeGreaterThan(0);
    expect(paid, `phone background bytes at ${picked} (before T3: ${before})`).toBeLessThanOrEqual(before);
  });
}
