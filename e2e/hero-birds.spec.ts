import { expect, test, type Page } from '@playwright/test';
import { hud, openHero } from './hero-helpers';

test.setTimeout(120_000);

// Stage Aves A1 (odd/tasks/aves-a1.md in the resources repo): the day birds of the coast layer (hero-coast.tsx, `.coast` in globals.css)
// stop animating in the full night, the wing beats around its own joint, the gulls flap in bursts with glides, and on a phone they stay in frame.

const slider = (page: Page) => hud(page).getByRole('slider', { name: 'Hora de la escena' });

/** CSS animations running right now on elements inside `selector`. */
const running = (page: Page, selector: string): Promise<number> =>
  page.evaluate(
    (sel) =>
      document.getAnimations().filter((a) => a instanceof CSSAnimation && a.playState === 'running' && a.effect instanceof KeyframeEffect && a.effect.target?.closest(sel)).length,
    selector,
  );

/** Pauses every animation of the coast and moves the ones on elements matching `selector` to `fraction` of their first cycle. */
const seek = (page: Page, selector: string, fraction: number): Promise<void> =>
  page.evaluate(
    ({ sel, f }) => {
      for (const a of document.getAnimations()) {
        const target = a.effect instanceof KeyframeEffect ? a.effect.target : null;
        if (!(target instanceof Element) || !target.closest('#hero .coast')) continue;
        a.pause();
        if (target.matches(sel)) a.currentTime = f * Number(a.effect!.getComputedTiming().duration);
      }
    },
    { sel: selector, f: fraction },
  );

const FRACTIONS = Array.from({ length: 21 }, (_, i) => i / 20);

test('the day birds animate by day and at dusk, and pause in the full night (H3)', async ({ page }) => {
  await openHero(page, '?hora=noche&clima=despejado');
  await expect.poll(() => running(page, '#hero .coast .daylife')).toBe(0);

  await openHero(page, '?hora=dia&clima=despejado');
  await expect.poll(() => running(page, '#hero .coast .daylife')).toBeGreaterThan(0);
  await slider(page).fill('100');
  await expect.poll(() => running(page, '#hero .coast .daylife')).toBe(0);
  // Late dusk: the birds are still seen (--life > 0), so they keep flying.
  await slider(page).fill('75');
  await expect.poll(() => running(page, '#hero .coast .daylife')).toBeGreaterThan(0);
  await slider(page).fill('0');
  await expect.poll(() => running(page, '#hero .coast .daylife')).toBeGreaterThan(0);
});

test('each gull wing beats around its joint with the body, never away from it (H4)', async ({ page }) => {
  await openHero(page, '?hora=dia&clima=despejado');
  const wings = page.locator('#hero .coast .gull .wing');
  await expect(wings).toHaveCount(2);
  for (const f of FRACTIONS) {
    await seek(page, '#hero .coast .wing', f);
    const misses = await wings.evaluateAll((nodes) =>
      nodes.flatMap((wing, index) => {
        // The joint is the origin of the wing's parent (the gull's body group).
        const joint = new DOMPoint(0, 0).matrixTransform((wing.parentElement as unknown as SVGGraphicsElement).getScreenCTM()!);
        const box = wing.getBoundingClientRect();
        const slack = 3;
        const inside = joint.x >= box.left - slack && joint.x <= box.right + slack && joint.y >= box.top - slack && joint.y <= box.bottom + slack;
        return inside ? [] : [{ index, joint: [Math.round(joint.x), Math.round(joint.y)], box: [Math.round(box.left), Math.round(box.top), Math.round(box.right), Math.round(box.bottom)] }];
      }),
    );
    expect(misses, `at ${f} of the beat`).toEqual([]);
  }
});

test('the gulls flap in bursts of 2 to 4 beats with a glide of 1.5 to 3 s, the downstroke faster than the upstroke, the body in step', async ({ page }) => {
  await openHero(page, '?hora=dia&clima=despejado');
  const beats = await page.locator('#hero .coast .gull .wing').evaluateAll((nodes) =>
    nodes.map((wing) => {
      const animation = wing.getAnimations().find((a) => a.effect instanceof KeyframeEffect);
      const effect = animation!.effect as KeyframeEffect;
      const duration = Number(effect.getComputedTiming().duration) / 1000;
      const frames = effect.getKeyframes().map((frame) => ({ at: frame.computedOffset, scale: Number(/scaleY\(\s*(-?[\d.]+)\s*\)/.exec(String(frame.transform))?.[1] ?? NaN) }));
      const body = wing.closest('.gull')?.querySelector('.bob');
      const bob = body?.getAnimations()[0]?.effect?.getComputedTiming().duration;
      return { duration, frames, bobDuration: bob === undefined ? null : Number(bob) / 1000 };
    }),
  );
  expect(beats).toHaveLength(2);
  for (const { duration, frames, bobDuration } of beats) {
    expect(frames.every((frame) => Number.isFinite(frame.scale)), 'every keyframe is a scaleY').toBe(true);
    // Strokes: each lowest point (scale < 0) between a raised wing (scale 1) before and after it.
    const strokes: { down: number; up: number }[] = [];
    for (let i = 1; i < frames.length - 1; i++) {
      if (frames[i]!.scale >= 0) continue;
      const before = frames[i - 1]!;
      const after = frames[i + 1]!;
      strokes.push({ down: frames[i]!.at - before.at, up: after.at - frames[i]!.at });
    }
    expect(strokes.length, 'beats per burst').toBeGreaterThanOrEqual(2);
    expect(strokes.length, 'beats per burst').toBeLessThanOrEqual(4);
    for (const stroke of strokes) expect(stroke.down, 'the downstroke is faster than the upstroke').toBeLessThan(stroke.up);
    // Glide: the longest stretch with the wings held (scale 1), seconds.
    let glide = 0;
    for (let i = 0; i < frames.length - 1; i++) if (frames[i]!.scale === 1 && frames[i + 1]!.scale === 1) glide = Math.max(glide, (frames[i + 1]!.at - frames[i]!.at) * duration);
    expect(glide, 'glide seconds').toBeGreaterThanOrEqual(1.5);
    expect(glide, 'glide seconds').toBeLessThanOrEqual(3);
    expect(bobDuration, 'the body rises and falls in step with the wing').toBe(duration);
  }
});

// The hero crops the picture differently at each aspect: 1.33 (4:3) is the narrowest that still takes the wide route, and a desktop window
// of 1157 × 710 cut the big gull at the right edge (owner, 2026-12-23).
const SIZES: Record<string, { width: number; height: number }[]> = {
  desktop: [{ width: 1440, height: 900 }, { width: 1157, height: 710 }, { width: 1024, height: 768 }, { width: 1920, height: 1080 }],
  mobile: [{ width: 390, height: 844 }, { width: 768, height: 1024 }],
};

test('the gulls stay inside the visible part of the hero all along their flight, at every window size (H5)', async ({ page }, testInfo) => {
  const outside: string[] = [];
  for (const size of SIZES[testInfo.project.name] ?? []) {
    await page.setViewportSize(size);
    await openHero(page, '?hora=dia&clima=despejado');
    for (const f of FRACTIONS) {
      await seek(page, '#hero .coast .gull', f);
      const misses = await page.evaluate(() => {
        const hero = document.querySelector('#hero')!.getBoundingClientRect();
        const frame = { left: Math.max(hero.left, 0), right: Math.min(hero.right, window.innerWidth) };
        return [...document.querySelectorAll('#hero .coast .gull')].flatMap((gull, index) => {
          const box = gull.getBoundingClientRect();
          return box.left < frame.left || box.right > frame.right ? [`gull ${index}: ${Math.round(box.left)}..${Math.round(box.right)} outside ${Math.round(frame.left)}..${Math.round(frame.right)}`] : [];
        });
      });
      outside.push(...misses.map((miss) => `${size.width}×${size.height} at ${f}: ${miss}`));
    }
  }
  expect(outside).toEqual([]);
});

test('with reduced motion no bird moves', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openHero(page, '?hora=dia&clima=despejado');
  await expect.poll(() => running(page, '#hero .coast')).toBe(0);
});
