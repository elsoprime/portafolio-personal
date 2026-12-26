import { expect, test, type ElementHandle, type Page } from '@playwright/test';
import { hud, openHero } from './hero-helpers';

test.setTimeout(120_000);

// Stage Aves · Vuelo del prototipo (odd/tasks/aves-vuelo-prototipo.md in the resources repo): the birds are drawn by a script
// (src/components/hero-birds.tsx) on a canvas in the coast layer, each with a hidden `data-species` marker. `?aves=<seed>&avesx=<speed>` (dev only) fixes the random seed and speeds the clock up.
// `avesk=<species>` offers that species only. Markers carry `data-event` (the species key of the appearance), `data-species` (the bird's kind), `data-pose` and, afloat, `data-state="float"`.
const query = (key: string, speed = 8): string => `?hora=dia&clima=despejado&aves=7&avesx=${speed}&avesk=${key}`;
const BIRDS = '#hero .coast-birds [data-species]';
const GULLS = '#hero .coast-birds [data-event=gaviota]';

const slider = (page: Page) => hud(page).getByRole('slider', { name: 'Hora de la escena' });

/** The `data-pose` marker (`translate(x y)` in picture units) of every bird on screen, in document order. */
const where = (page: Page): Promise<(string | null)[]> => page.locator(BIRDS).evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-pose')));

const x = (transform: string | null): number => Number(/translate\(([-\d.]+)/.exec(transform ?? '')?.[1] ?? NaN);

/** Waits for a bird of the species `key` that is already on screen and moving. */
async function birdMoving(page: Page, key: string): Promise<void> {
  await expect
    .poll(async () => (await page.locator(`#hero .coast-birds [data-event=${key}]`).evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-pose')))).filter((t) => t !== null && x(t) < 1990).length, { timeout: 30_000 })
    .toBeGreaterThan(0);
}

const SWANS = '#hero .coast-birds [data-swan]';

/** The `data-pose` marker of both swans (big first), as `translate(x y)`. */
const swans = (page: Page): Promise<(string | null)[]> => page.locator(SWANS).evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-pose')));

test('the swans swim by day and at dusk, and stand still in the full night (H3)', async ({ page }) => {
  await openHero(page, '?hora=noche&clima=despejado&aves=7&avesx=8');
  await expect(page.locator(SWANS)).toHaveCount(2);
  await page.waitForTimeout(300);
  const night = await swans(page);
  await page.waitForTimeout(1200);
  expect(await swans(page), 'frozen in the full night').toEqual(night);

  await openHero(page, '?hora=dia&clima=despejado&aves=7&avesx=8');
  await expect(page.locator(SWANS)).toHaveCount(2);
  const day = await swans(page);
  await expect.poll(async () => JSON.stringify(await swans(page)) !== JSON.stringify(day)).toBe(true);
  await slider(page).fill('100');
  await page.waitForTimeout(300);
  const dark = await swans(page);
  await page.waitForTimeout(1200);
  expect(await swans(page), 'frozen at slider 100').toEqual(dark);
  // Late dusk: the swans are still seen (--life > 0), so they keep swimming.
  await slider(page).fill('75');
  const dusk = await swans(page);
  await expect.poll(async () => JSON.stringify(await swans(page)) !== JSON.stringify(dusk)).toBe(true);
});

test('Pausar stops the swans where they are and Reanudar moves them again', async ({ page }) => {
  await openHero(page, '?hora=dia&clima=despejado&aves=7&avesx=8');
  await expect(page.locator(SWANS)).toHaveCount(2);
  const start = await swans(page);
  await expect.poll(async () => JSON.stringify(await swans(page)) !== JSON.stringify(start)).toBe(true);
  const pause = hud(page).getByRole('button', { name: /^(Pausar|Reanudar)$/ });
  await pause.click();
  await expect(pause).toHaveText('Reanudar');
  await page.waitForTimeout(300);
  const frozen = await swans(page);
  await page.waitForTimeout(1000);
  expect(await swans(page)).toEqual(frozen);
  await pause.click();
  await expect.poll(async () => JSON.stringify(await swans(page)) !== JSON.stringify(frozen)).toBe(true);
});

type SwanSample = { x: number; dir: number; turn: boolean };

/** Samples both swans' markers every 100 ms for `seconds` (inside the page, so the cadence does not depend on the test runner). */
const sampleSwans = (page: Page, seconds: number): Promise<SwanSample[][]> =>
  page.evaluate(
    (total) =>
      new Promise<SwanSample[][]>((resolve) => {
        const out: SwanSample[][] = [[], []];
        const timer = window.setInterval(() => {
          document.querySelectorAll<HTMLElement>('#hero .coast-birds [data-swan]').forEach((node, i) => {
            const m = /translate\(([-\d.]+) /.exec(node.dataset.pose ?? '');
            if (m && out[i]) out[i].push({ x: Number(m[1]), dir: Number(node.dataset.dir), turn: node.dataset.turn === 'true' });
          });
        }, 100);
        window.setTimeout(() => {
          clearInterval(timer);
          resolve(out);
        }, total * 1000);
      }),
    seconds,
  );

test('the swans look where they swim and turn at the end of the stretch', async ({ page }) => {
  await openHero(page, '?hora=dia&clima=despejado&aves=7&avesx=8');
  await expect(page.locator(SWANS)).toHaveCount(2);
  const [big, small] = await sampleSwans(page, 20);
  let turns = 0;
  for (const [name, track] of [['grande', big!], ['chico', small!]] as const) {
    expect(track.length, `${name} sampled`).toBeGreaterThan(100);
    for (let i = 1; i < track.length; i++) {
      const a = track[i - 1]!;
      const b = track[i]!;
      if (!a.turn && b.turn) turns++;
      if (a.turn || b.turn) continue;
      const dx = b.x - a.x;
      if (Math.abs(dx) <= 0.5) continue;
      // The small swan may drift against its facing for under half a second before it notices and turns.
      if (name === 'chico' && Math.sign(dx) !== b.dir && Math.abs(dx) < 2) continue;
      expect(Math.sign(dx), `${name} sample ${i}: moved ${dx.toFixed(2)} facing ${b.dir}`).toBe(b.dir);
    }
  }
  expect(turns, 'at least one turn observed').toBeGreaterThan(0);
});

for (const size of [
  { name: '1440 x 900', width: 1440, height: 900 },
  { name: '1024 x 768', width: 1024, height: 768 },
  { name: '390 x 844', width: 390, height: 844 },
]) {
  test(`both swans stay in the visible hero at ${size.name}`, async ({ page }, info) => {
    test.skip(info.project.name === 'mobile', 'sets its own sizes: runs once, in the desktop project');
    await page.setViewportSize({ width: size.width, height: size.height });
    await openHero(page, '?hora=dia&clima=despejado&aves=7&avesx=8');
    await expect(page.locator(SWANS)).toHaveCount(2);
    const out = await page.evaluate(
      (total) =>
        new Promise<string[]>((resolve) => {
          const bad: string[] = [];
          let n = 0;
          const timer = window.setInterval(() => {
            const hero = document.querySelector('#hero')!.getBoundingClientRect();
            const layer = document.querySelector('#hero .coast-birds canvas')!.getBoundingClientRect();
            document.querySelectorAll<HTMLElement>('#hero .coast-birds [data-swan]').forEach((node) => {
              const m = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(node.dataset.pose ?? '');
              if (!m) return;
              const sx = layer.width / 1921;
              const sy = layer.height / 819;
              const cx = layer.left + Number(m[1]) * sx;
              const cy = layer.top + Number(m[2]) * sy;
              // The big swan is 0.9 of the drawing; its body, neck and head reach about 25 units around the anchor.
              const half = 25 * 0.9 * sx;
              if (cx - half < hero.left || cx + half > hero.right || cy < hero.top || cy > hero.bottom) bad.push(`${node.dataset.swan}@${Math.round(cx)},${Math.round(cy)}`);
            });
            if (++n >= total * 5) {
              clearInterval(timer);
              resolve(bad);
            }
          }, 200);
        }),
      10,
    );
    expect(out, 'swans outside the visible hero').toEqual([]);
  });
}

test('a gull crossing enters on the right, flies to the left and leaves', async ({ page }) => {
  await openHero(page, query('gaviota', 4));
  await expect(page.locator(GULLS).first()).toBeAttached({ timeout: 30_000 });
  const first: ElementHandle<Element> | null = await page.locator(GULLS).first().elementHandle();
  expect(first).not.toBeNull();
  await expect.poll(() => first!.evaluate((node) => node.getAttribute('data-pose'))).toMatch(/translate\(/);
  const entry = x(await first!.evaluate((node) => node.getAttribute('data-pose')));
  expect(entry).toBeGreaterThan(1700);
  let far = entry;
  await expect
    .poll(
      async () => {
        const at = x(await first!.evaluate((node) => node.getAttribute('data-pose')));
        if (Number.isFinite(at)) far = Math.min(far, at);
        return first!.evaluate((node) => node.isConnected);
      },
      { timeout: 60_000, intervals: [50] },
    )
    .toBe(false);
  expect(far, 'it crossed the picture before leaving').toBeLessThan(400);
});

const STOPS: Record<string, (page: Page) => Promise<void>> = {
  Pausar: async (page) => {
    await hud(page).getByRole('button', { name: 'Pausar' }).click();
  },
  'the full night': async (page) => {
    await slider(page).fill('100');
  },
  'a hidden tab': async (page) => {
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
  },
  'the hero off screen': async (page) => {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(page.locator('#hero')).toHaveAttribute('data-offscreen', 'true');
  },
};

for (const key of ['gaviota', 'yeco']) {
  for (const [name, stop] of Object.entries(STOPS)) {
    test(`${name} stops the ${key} where it is`, async ({ page }) => {
      await openHero(page, query(key, 4));
      await birdMoving(page, key);
      await stop(page);
      // Let the frame in flight finish, then two samples apart must be identical (a floating bird bobs, so a moving loop would show).
      await page.waitForTimeout(300);
      const before = await where(page);
      expect(before.length).toBeGreaterThan(0);
      await page.waitForTimeout(700);
      expect(await where(page)).toEqual(before);
    });
  }
}

test('Reanudar sends the birds on again', async ({ page }) => {
  await openHero(page, query('gaviota', 4));
  await birdMoving(page, 'gaviota');
  const pause = hud(page).getByRole('button', { name: /^(Pausar|Reanudar)$/ });
  await pause.click();
  await expect(pause).toHaveText('Reanudar');
  await page.waitForTimeout(300);
  const frozen = await where(page);
  await pause.click();
  await expect.poll(async () => JSON.stringify(await where(page)) !== JSON.stringify(frozen)).toBe(true);
});

test('with reduced motion no bird flies, nothing moves and the swans stand still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openHero(page, '?hora=dia&clima=despejado&aves=7&avesx=20');
  await page.waitForTimeout(3000);
  await expect(page.locator('#hero [data-species]')).toHaveCount(0);
  // The pair of swans is the exception (S6): both are there, as one still frame.
  await expect(page.locator(SWANS)).toHaveCount(2);
  const still = await swans(page);
  await page.waitForTimeout(1500);
  expect(await swans(page)).toEqual(still);
});

type Sample = { state: string | undefined; species: string | undefined; pose: string | undefined };

/** Every marker of the appearance `key` right now. */
const markers = (page: Page, key: string): Promise<Sample[]> =>
  page.locator(`#hero .coast-birds [data-event=${key}]`).evaluateAll((nodes) =>
    nodes.map((node) => (node instanceof HTMLElement ? { state: node.dataset.state, species: node.dataset.species, pose: node.dataset.pose } : { state: undefined, species: undefined, pose: undefined })),
  );

const px = (pose: string | undefined): number => Number(/translate\(([-\d.]+) /.exec(pose ?? '')?.[1] ?? NaN);
const py = (pose: string | undefined): number => Number(/translate\([-\d.]+ ([-\d.]+)\)/.exec(pose ?? '')?.[1] ?? NaN);

/** What each species puts on screen: its markers' kind, the most at once (the yeco and the gull that landed overlap for 0.35 s of scene time as the one afloat fades and the one flying starts, which a poll can miss), and whether some are afloat. */
const SHOWS: Record<string, { species: string; least: number; most: number; float: boolean }> = {
  gaviota: { species: 'gaviota', least: 2, most: 2, float: false },
  yeco: { species: 'yeco', least: 1, most: 2, float: true },
  posarse: { species: 'gaviota', least: 1, most: 2, float: true },
  imperial: { species: 'imperial', least: 5, most: 5, float: false },
  zarapitos: { species: 'zarapito', least: 9, most: 9, float: false },
};

for (const [key, shows] of Object.entries(SHOWS)) {
  test(`${key} appears, does its route and leaves`, async ({ page }) => {
    await openHero(page, query(key));
    await expect.poll(async () => (await markers(page, key)).length, { timeout: 30_000 }).toBeGreaterThan(0);
    let most = 0;
    let afloat = false;
    let climbed = false;
    const kinds = new Set<string>();
    await expect
      .poll(
        async () => {
          const now = await markers(page, key);
          most = Math.max(most, now.length);
          for (const marker of now) {
            if (marker.species) kinds.add(marker.species);
            if (marker.state === 'float') afloat = true;
            else if (afloat && py(marker.pose) < 500) climbed = true;
          }
          return now.length;
        },
        { timeout: 90_000, intervals: [40] },
      )
      .toBe(0);
    expect([...kinds]).toEqual([shows.species]);
    expect(most).toBeGreaterThanOrEqual(shows.least);
    expect(most).toBeLessThanOrEqual(shows.most);
    expect(afloat).toBe(shows.float);
    // Afloat first, then up in the sky: the yeco climbs away and the gull that landed flies off high.
    expect(climbed).toBe(shows.float);
  });
}

const SIZES = [
  { name: '1440 x 900', width: 1440, height: 900 },
  { name: '1024 x 768', width: 1024, height: 768 },
  { name: '390 x 844', width: 390, height: 844 },
];

for (const size of SIZES) {
  for (const key of ['yeco', 'posarse']) {
    test(`the floating ${key} stays in the visible hero at ${size.name}, clear of the controls`, async ({ page }, info) => {
      test.skip(info.project.name === 'mobile', 'sets its own sizes: runs once, in the desktop project');
      await page.setViewportSize({ width: size.width, height: size.height });
      // S3/D-T7: the clock starts folded; open, it is a transient overlay over the scene, so this scene check opens it folded.
      await openHero(page, `${query(key, 4)}&hud=plegado`);
      await expect.poll(async () => (await markers(page, key)).length, { timeout: 30_000 }).toBeGreaterThan(0);
      let afloat = 0;
      await expect
        .poll(
          async () => {
            const frame = await page.evaluate(() => {
              const box = (selector: string) => document.querySelector(selector)?.getBoundingClientRect();
              const hero = box('#hero');
              const layer = box('#hero .coast-birds');
              const bar = box('[role=group][aria-label="Controles de la escena"]');
              return hero && layer && bar
                ? { hero: { x: hero.x, y: hero.y, width: hero.width, height: hero.height }, layer: { x: layer.x, y: layer.y, width: layer.width, height: layer.height }, bar: { x: bar.x, y: bar.y, width: bar.width, height: bar.height } }
                : null;
            });
            const now = await markers(page, key);
            if (!frame) return -1;
            // Picture units to pixels: the layer is the picture (1921 x 819) stretched over the hero. A bird with its ripples is about 35 units around its anchor.
            for (const marker of now.filter((m) => m.state === 'float' && m.pose)) {
              const sx = frame.layer.width / 1921;
              const sy = frame.layer.height / 819;
              const cx = frame.layer.x + px(marker.pose) * sx;
              const cy = frame.layer.y + py(marker.pose) * sy;
              const at = { left: cx - 35 * sx, right: cx + 35 * sx, top: cy - 35 * sy, bottom: cy + 8 * sy };
              afloat++;
              expect(at.left, 'left of the visible hero').toBeGreaterThanOrEqual(frame.hero.x);
              expect(at.right, 'right of the visible hero').toBeLessThanOrEqual(frame.hero.x + frame.hero.width);
              expect(at.top, 'top of the visible hero').toBeGreaterThanOrEqual(frame.hero.y);
              expect(at.bottom, 'bottom of the visible hero').toBeLessThanOrEqual(frame.hero.y + frame.hero.height);
              const overBar = at.right > frame.bar.x && at.left < frame.bar.x + frame.bar.width && at.bottom > frame.bar.y && at.top < frame.bar.y + frame.bar.height;
              expect(overBar, 'over the scene controls').toBe(false);
            }
            return now.length;
          },
          { timeout: 90_000, intervals: [40] },
        )
        .toBe(0);
      expect(afloat, 'it was seen afloat').toBeGreaterThan(10);
    });
  }
}

test('the whimbrels come only in austral summer, by the month of Ancud', async ({ page }) => {
  // Winter: six real seconds at x30 (three minutes of scene time) and not one whimbrel, with the scheduler offering only them.
  await page.clock.setFixedTime(new Date('2026-07-15T15:00:00Z'));
  await openHero(page, query('zarapitos', 30));
  await page.waitForTimeout(6000);
  await expect(page.locator('#hero [data-species=zarapito]')).toHaveCount(0);

  // 22:00 of 28 February in Ancud is already 1 March in UTC: still summer there.
  await page.clock.setFixedTime(new Date('2027-03-01T01:00:00Z'));
  await openHero(page, query('zarapitos', 30));
  await expect(page.locator('#hero [data-species=zarapito]')).toHaveCount(9, { timeout: 30_000 });

  await page.clock.setFixedTime(new Date('2026-12-15T15:00:00Z'));
  await openHero(page, query('zarapitos', 30));
  await expect(page.locator('#hero [data-species=zarapito]')).toHaveCount(9, { timeout: 30_000 });
});

test('the whimbrels cross the free sky and never over the hero copy (owner, 2026-12-23)', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'sets its own sizes');
  for (const size of [{ width: 1440, height: 900 }, { width: 1024, height: 768 }]) {
    await page.setViewportSize(size);
    await openHero(page, query('zarapitos', 4));
    await expect(page.locator('#hero [data-species=zarapito]')).toHaveCount(9, { timeout: 30_000 });
    const over: string[] = [];
    for (let i = 0; i < 40 && (await page.locator('#hero [data-species=zarapito]').count()) > 0; i++) {
      over.push(
        ...(await page.evaluate(() => {
          const box = document.querySelector('#hero .coast-birds')!.getBoundingClientRect();
          const copy = [...document.querySelectorAll('.hero-copy > *')].map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0);
          return [...document.querySelectorAll('#hero [data-species=zarapito]')].flatMap((bird) => {
            const m = /translate\(\s*(-?[\d.]+)[ ,]+(-?[\d.]+)\s*\)/.exec(bird.getAttribute('data-pose') ?? '');
            if (!m) return [];
            const x = box.left + (Number(m[1]) / 1921) * box.width;
            const y = box.top + (Number(m[2]) / 819) * box.height;
            return copy.some((r) => x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 8 && y <= r.bottom + 8) ? [`${Math.round(x)},${Math.round(y)}`] : [];
          });
        })),
      );
      await page.waitForTimeout(250);
    }
    expect(over, `whimbrels over the copy at ${size.width}x${size.height}`).toEqual([]);
  }
});

// Stage Aves A2 · the swans' idle actions (S4) and the season of the chick (S8). Each swan marker carries `data-act` (feed | stretch | preen, empty while swimming) and `data-chick`.
test('each swan action (feed, stretch, preen) starts on some swan and then ends', async ({ page }) => {
  await openHero(page, '?hora=dia&clima=despejado&aves=7&avesx=20');
  await expect(page.locator(SWANS)).toHaveCount(2);
  // Record every change of data-act per swan: a poll would miss an action of a few tenths of a real second.
  await page.evaluate(() => {
    const log: string[] = [];
    (window as unknown as { __acts: string[] }).__acts = log;
    const last = new Map<Element, string>();
    const read = (node: Element): void => {
      const act = node.getAttribute('data-act') ?? '';
      if (last.get(node) === act) return;
      last.set(node, act);
      log.push(`${node.getAttribute('data-swan')}:${act}`);
    };
    document.querySelectorAll('#hero .coast-birds [data-swan]').forEach((node) => {
      read(node);
      new MutationObserver(() => read(node)).observe(node, { attributes: true, attributeFilter: ['data-act'] });
    });
  });
  const acts = (): Promise<string[]> => page.evaluate(() => (window as unknown as { __acts: string[] }).__acts);
  await expect
    .poll(async () => {
      const log = await acts();
      return ['feed', 'stretch', 'preen'].every((a) => {
        const swan = log.find((e) => e.endsWith(`:${a}`))?.split(':')[0];
        const at = log.findIndex((e) => e.endsWith(`:${a}`));
        // It ends: the same swan goes back to an empty act afterwards.
        return swan !== undefined && log.slice(at + 1).includes(`${swan}:`);
      });
    }, { timeout: 60_000 })
    .toBe(true);
});

test('the chick rides the big swan only in the chick season, by the month of Ancud', async ({ page }) => {
  const chicks = async (): Promise<(string | null)[]> => {
    await expect(page.locator(SWANS)).toHaveCount(2);
    return page.locator(SWANS).evaluateAll((nodes) => nodes.map((node) => `${node.getAttribute('data-swan')}=${node.getAttribute('data-chick')}`));
  };
  const open = async (iso: string): Promise<void> => {
    await page.clock.setFixedTime(new Date(iso));
    await openHero(page, '?hora=dia&clima=despejado&aves=7&avesx=20');
  };

  await open('2026-12-15T15:00:00Z');
  expect(await chicks()).toEqual(['grande=true', 'chico=false']);

  // 22:00 of 28 February in Ancud is already 1 March in UTC: still the chick season there.
  await open('2027-03-01T01:00:00Z');
  expect(await chicks()).toEqual(['grande=true', 'chico=false']);

  await open('2026-07-15T15:00:00Z');
  expect(await chicks()).toEqual(['grande=false', 'chico=false']);

  // 12:00 of 1 March in Ancud: March, out of season.
  await open('2026-03-01T15:00:00Z');
  expect(await chicks()).toEqual(['grande=false', 'chico=false']);
});

test('with reduced motion no swan action starts', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openHero(page, '?hora=dia&clima=despejado&aves=7&avesx=20');
  await expect(page.locator(SWANS)).toHaveCount(2);
  const seen: string[][] = [];
  for (let i = 0; i < 6; i += 1) {
    seen.push(await page.locator(SWANS).evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-act'))).then((a) => a.map((v) => v ?? 'null')));
    await page.waitForTimeout(500);
  }
  expect(seen.flat().filter((v) => v !== '')).toEqual([]);
});
