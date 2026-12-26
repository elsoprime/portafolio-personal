import { expect, test } from '@playwright/test';
import { formatClock, getAncudClock } from '../src/lib/ancud-time';

// Runs only with playwright.prod.config.ts (`npm run test:e2e:prod`): `/` must be rendered per request. As a static page with ISR
// (`s-maxage=60, stale-while-revalidate`), the first visitor after a quiet spell gets the clock and the phase of the last render.
const ancudClock = (): string => formatClock(getAncudClock(new Date()));
const LIVE_URL = `http://127.0.0.1:${Number(process.env.E2E_PROD_PORT ?? '3300') + 1}`; // the server of playwright.prod.config.ts with Strapi up
// The arc clock (hero-hud.tsx) server-renders the Ancud time of the request in its root's `data-clock` (the old `<time id="clock">` went with stage hud-reloj-arco).
const CLOCK = /data-clock="(\d{2}:\d{2})"/;
const PHASE = /<div class="phase" data-phase="(day|tarde|night)">/;

test.describe('initial phase of the hero (production)', () => {
  test('/ is rendered per request: the second response, a minute later, carries the current clock and phase and is never cached', async ({ request }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'raw HTTP check: the viewport does not matter');
    test.slow();
    const first = await request.get(`${LIVE_URL}/`);
    expect(first.ok()).toBe(true);
    const firstClock = CLOCK.exec(await first.text())?.[1];
    const startedAt = ancudClock();
    expect(firstClock).toBeDefined();

    // Cross a change of the Ancud minute (≈ 62 s at most), plus a margin so the page of a static build would be past its 60 s.
    await expect.poll(ancudClock, { timeout: 75_000, intervals: [500] }).not.toBe(startedAt);
    await new Promise((resolve) => setTimeout(resolve, 2_000));

    const second = await request.get(`${LIVE_URL}/`);
    const body = await second.text();
    const clockBefore = ancudClock();
    const secondClock = CLOCK.exec(body)?.[1];
    expect(secondClock, 'the second response is the page of the current minute, not the first one').not.toBe(firstClock);
    expect([clockBefore, ancudClock()]).toContain(secondClock);
    expect(second.headers()['cache-control']).toContain('no-store');
    expect(second.headers()['x-nextjs-cache']).toBeUndefined();

    // A third response, right after, gives the phase of the current minute.
    const third = await request.get(`${LIVE_URL}/`);
    expect(PHASE.exec(body)?.[1]).toBeDefined();
    expect(PHASE.exec(body)?.[1]).toBe(PHASE.exec(await third.text())?.[1]);
  });
});
