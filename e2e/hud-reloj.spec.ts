import { expect, test, type Page } from '@playwright/test';
import { moonPhase } from '../src/lib/ancud-time';
import { moonSprite } from '../src/lib/hud-assets';
import { hud, openHero } from './hero-helpers';

test.setTimeout(120_000);

// Stage hud-reloj-arco, T2 and T3 (odd/tasks/hud-reloj-arco.md, S2-S7): the arc clock folds into the medallion, opens on hover, focus,
// a tap or a key, folds after 6 s without use, follows Ancud in «Tiempo real» and lets the visitor drag the sun or the moon, pick the
// weather and pause in «Modo explorador». The same clock and the same tests on a phone (lámina 04), plus its own layout checks.

/** 2026-12-21 13:00 in Ancud (UTC-3), the instant the e2e server renders the hero at (HERO_SCENE_NOW). */
const NOON = new Date('2026-12-21T16:00:00Z');

const medallion = (page: Page) => page.locator('.hud-medallon');
const panel = (page: Page) => page.locator('#hud-panel');
const centreTime = (page: Page) => page.locator('.hud-centro .hud-hora');
const expectOpen = (page: Page, open: boolean) => expect(hud(page)).toHaveAttribute('data-estado', open ? 'expandido' : 'plegado');

/**
 * Where minute `minutes` of the rail is on screen (GEO in hud-clock.ts: the arch centre 617.5, 355 and the rail radius 244 on the 1236 × 473
 * plate). `.hud-lamina` is the whole plate on both layouts (on a phone only its arch shows).
 */
async function railOnScreen(page: Page, minutes: number): Promise<{ x: number; y: number }> {
  const box = await page.locator('.hud-lamina').boundingBox();
  if (!box) throw new Error('no plate');
  const a = Math.PI * (1 - minutes / 1440);
  return { x: box.x + ((617.5 + 244 * Math.cos(a)) / 1236) * box.width, y: box.y + ((355 - 244 * Math.sin(a)) / 473) * box.height };
}

test.describe('fold and unfold (S3, S6)', () => {
  test('starts folded as the medallion with the sun and the Ancud time', async ({ page }) => {
    await page.clock.setFixedTime(NOON);
    await openHero(page, '?hud=plegado');
    await expectOpen(page, false);
    await expect(medallion(page)).toBeVisible();
    await expect(panel(page)).toBeHidden();
    await expect(medallion(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(medallion(page).locator('.med-dentro')).toHaveText('13:00');
    await expect(medallion(page)).toHaveAttribute('data-astro', 'sol');
    await expect(medallion(page).locator('.med-astro img')).toHaveAttribute('src', /\/hero\/hud\/sol\.webp$/);
    await expect(medallion(page)).toHaveAccessibleName('Reloj de Ancud: 13:00, de día. Mostrar');
  });

  for (const how of ['hover', 'focus', 'tap', 'key'] as const) {
    test(`opens with ${how}`, async ({ page }) => {
      await openHero(page, '?hud=plegado');
      if (how === 'hover') await medallion(page).hover();
      if (how === 'focus') await medallion(page).focus();
      if (how === 'tap') await medallion(page).click();
      if (how === 'key') {
        await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
        await page.keyboard.press('h');
      }
      await expectOpen(page, true);
      await expect(panel(page)).toBeVisible();
      await expect(medallion(page)).toHaveAttribute('aria-expanded', 'true');
      await expect(hud(page).getByRole('button', { name: 'Tiempo real' })).toBeVisible();
      // Focus or a tap hand the keyboard to «Hora de la escena»; the sun on the arc is its thumb.
      if (how === 'focus' || how === 'tap') await expect(hud(page).getByRole('slider', { name: 'Hora de la escena' })).toBeFocused();
    });
  }

  test('folds after 6 s without use, never with the pointer or the focus inside; Plegar folds it at once', async ({ page }) => {
    await page.clock.install({ time: NOON });
    await openHero(page, '?hud=plegado');
    await medallion(page).hover();
    await expectOpen(page, true);
    await page.mouse.move(5, 5);
    await page.clock.runFor(5000);
    await expectOpen(page, true);
    await page.clock.runFor(1500);
    await expectOpen(page, false);
    await expect(panel(page)).toBeHidden();

    // The pointer over it keeps it open.
    await medallion(page).hover();
    await expectOpen(page, true);
    await hud(page).getByRole('button', { name: 'Pausar' }).hover();
    await page.clock.runFor(13_000);
    await expectOpen(page, true);

    // The focus inside keeps it open, after the pointer has left.
    await hud(page).getByRole('slider', { name: 'Hora de la escena' }).focus();
    await page.mouse.move(5, 5);
    await page.clock.runFor(13_000);
    await expectOpen(page, true);
    await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
    await page.clock.runFor(6500);
    await expectOpen(page, false);

    // Plegar folds it and gives the focus back to the medallion.
    await medallion(page).focus();
    await expectOpen(page, true);
    await hud(page).getByRole('button', { name: /^Plegar/ }).click();
    await expectOpen(page, false);
    await expect(medallion(page)).toBeFocused();
  });

  // Fase 4 (L9): the group grew to the open clock and back, a layout shift on every unfold and on every auto-fold (no input before it, so it
  // counted: CLS 0.08 on a desktop, 0.22 on a phone). Every shift is counted here, with or without an input before it.
  test('neither the unfold nor the fold 6 s later shifts the layout (CLS 0)', async ({ page }, info) => {
    await page.clock.install({ time: NOON });
    await page.addInitScript(() => {
      Reflect.set(window, '__shift', 0);
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) Reflect.set(window, '__shift', Number(Reflect.get(window, '__shift')) + Number(Reflect.get(entry, 'value') ?? 0));
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await openHero(page, '?hud=plegado');
    if (info.project.name === 'mobile') await medallion(page).tap();
    else await medallion(page).hover();
    await expectOpen(page, true);
    await settled(page);
    await page.mouse.move(5, 5);
    await page.clock.runFor(6500);
    await expectOpen(page, false);
    await settled(page);
    // The observer reports after the next frame.
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => Number(Reflect.get(window, '__shift')))).toBe(0);
  });

  test('unfolds with a transition (S6), and instantly with reduced motion', async ({ page }) => {
    await openHero(page, '?hud=plegado');
    await medallion(page).hover();
    await expectOpen(page, true);
    expect(await panel(page).evaluate((node) => getComputedStyle(node).transitionDuration)).not.toBe('0s');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page, '?hud=plegado');
    await medallion(page).hover();
    await expectOpen(page, true);
    const now = await panel(page).evaluate((node) => ({ opacity: getComputedStyle(node).opacity, transition: getComputedStyle(node).transitionDuration, running: node.getAnimations({ subtree: true }).length }));
    expect(now).toEqual({ opacity: '1', transition: '0s', running: 0 });
  });
});

test.describe('Tiempo real and Modo explorador (S4, S5)', () => {
  test('in «Tiempo real» the sun follows the Ancud minute and the centre says so', async ({ page }) => {
    await page.clock.install({ time: NOON });
    await openHero(page);
    const bar = hud(page);
    await expect(bar.getByRole('button', { name: 'Tiempo real' })).toHaveAttribute('aria-pressed', 'true');
    await expect(bar).toHaveAttribute('data-modo', 'live');
    await expect(bar.locator('.hud-estado')).toHaveText('En vivo · Ancud');
    await expect(centreTime(page)).toHaveText('13:00');
    await expect(bar.locator('.hud-clima')).toHaveText(/^(\d+ °C · .+|Clima en vivo no disponible)$/);
    const at = async (): Promise<string> => page.locator('.hud-astro').evaluate((node) => `${(node as HTMLElement).style.left} ${(node as HTMLElement).style.top}`);
    const before = await at();
    await page.clock.runFor(61_000);
    await expect(centreTime(page)).toHaveText('13:01');
    await expect(bar).toHaveAttribute('data-clock', '13:01');
    expect(await at()).not.toBe(before);
    await expect(bar.locator('.hud-muesca')).toHaveCount(0);
  });

  test('«Modo explorador»: drag the sun, the keys, the weather plates and Pausar; «Tiempo real» brings back the time and the weather', async ({ page }) => {
    await page.clock.install({ time: NOON });
    await openHero(page);
    const bar = hud(page);
    await bar.getByRole('button', { name: 'Modo explorador' }).click();
    await expect(bar).toHaveAttribute('data-modo', 'explorer');
    await expect(bar).toHaveAttribute('data-scene-mode', 'manual');
    await expect(bar.getByRole('button', { name: 'Modo explorador' })).toHaveAttribute('aria-pressed', 'true');
    await expect(bar.locator('.hud-estado')).toHaveText('Modo explorador');
    // The scene does not jump: it starts at the live minute, which the notch keeps marking.
    await expect(centreTime(page)).toHaveText('13:00');
    await expect(bar.locator('.hud-muesca')).toHaveCount(1);

    // Drag the sun from 13:00 to 23:00: night, and the moon on the rail.
    const from = await railOnScreen(page, 13 * 60);
    const to = await railOnScreen(page, 23 * 60);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move((from.x + to.x) / 2, Math.min(from.y, to.y) - 20, { steps: 5 });
    await page.mouse.move(to.x, to.y, { steps: 5 });
    await page.mouse.up();
    await expect(centreTime(page)).toHaveText('23:00');
    await expect(bar).toHaveAttribute('data-scene-phase', 'noche');
    await expect(bar.locator('.hud-astro')).toHaveAttribute('data-astro', 'luna');
    const slider = bar.getByRole('slider', { name: 'Hora de la escena' });
    await expect(slider).toBeFocused();
    await expect(slider).toHaveAttribute('aria-valuetext', '23:00 · Noche');

    // The keys: 15 minutes, an hour, the ends of the day.
    await page.keyboard.press('ArrowLeft');
    await expect(centreTime(page)).toHaveText('22:45');
    await page.keyboard.press('PageDown');
    await expect(centreTime(page)).toHaveText('21:45');
    await page.keyboard.press('Home');
    await expect(centreTime(page)).toHaveText('00:00');
    await expect(bar).toHaveAttribute('data-scene-phase', 'noche');

    // A weather plate that is not the live weather.
    const live = (await bar.getAttribute('data-live-weather')) ?? '';
    const label = /Lluvia/.test(live) ? 'Niebla' : 'Lluvia';
    await bar.getByRole('radiogroup', { name: 'Clima de la escena' }).getByRole('radio', { name: new RegExp(`^${label}`) }).check();
    await expect(bar).toHaveAttribute('data-weather-mode', 'manual');
    await expect(bar).toHaveAttribute('data-scene-weather', label.toLowerCase());
    await expect(bar.locator('.hud-clima')).toHaveText(`${label} · simulado`);

    const pause = bar.getByRole('button', { name: /^(Pausar|Reanudar)$/ });
    // Its text is its name alone (D-T1: the scene specs read «Pausar» and «Reanudar»); the phone's glyph is drawn by the stylesheet.
    await expect(pause).toHaveText('Pausar');
    await pause.click();
    await expect(pause).toHaveText('Reanudar');
    await expect(page.locator('#hero')).toHaveAttribute('data-motion', 'paused');
    await pause.click();
    await expect(page.locator('#hero')).toHaveAttribute('data-motion', 'running');

    await bar.getByRole('button', { name: 'Tiempo real' }).click();
    await expect(bar).toHaveAttribute('data-modo', 'live');
    await expect(bar).toHaveAttribute('data-scene-mode', 'live');
    await expect(bar).toHaveAttribute('data-weather-mode', 'live');
    await expect(centreTime(page)).toHaveText(/^13:0\d$/);
    await expect(bar.getByRole('radiogroup', { name: 'Clima de la escena' })).toHaveCount(0);
  });
});

test.describe('the sun and the moon (S5, D-T9)', () => {
  test('at night the moon of the forced phase (?luna=llena), mirrored for Ancud; by day the sun', async ({ page }) => {
    await openHero(page, '?hora=noche&clima=despejado&luna=llena');
    const full = moonSprite(0.5);
    expect(full).toEqual({ index: 4, mirror: true, dim: false });
    const img = page.locator('.hud-astro img');
    await expect(page.locator('.hud-astro')).toHaveAttribute('data-astro', 'luna');
    await expect(img).toHaveAttribute('src', /\/hero\/hud\/luna-4\.webp$/);
    await expect(img).toHaveCSS('transform', 'matrix(-1, 0, 0, 1, 0, 0)');
    await expect(page.locator('.hud-medallon .med-astro img')).toHaveAttribute('src', /\/hero\/hud\/luna-4\.webp$/);

    await openHero(page, '?hora=dia&clima=despejado');
    await expect(page.locator('.hud-astro')).toHaveAttribute('data-astro', 'sol');
    await expect(img).toHaveAttribute('src', /\/hero\/hud\/sol\.webp$/);
  });

  test('without ?luna the moon is the real phase of the day', async ({ page }) => {
    const instant = new Date('2026-12-28T05:00:00Z');
    await page.clock.setFixedTime(instant);
    await openHero(page, '?hora=noche&clima=despejado');
    const sprite = moonSprite(moonPhase(instant));
    const img = page.locator('.hud-astro img');
    await expect(img).toHaveAttribute('src', new RegExp(`/hero/hud/luna-${sprite.index}\\.webp$`));
    await expect(img).toHaveCSS('transform', sprite.mirror ? 'matrix(-1, 0, 0, 1, 0, 0)' : 'none');
  });
});

type Box = { x: number; y: number; width: number; height: number };
const apart = (a: Box, b: Box): boolean => a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;

/** Nothing of the clock is still moving (the unfold, the fold, the load-in). */
const settled = (page: Page) =>
  expect.poll(() => hud(page).evaluate((node) => node.getAnimations({ subtree: true }).filter((animation) => animation.playState === 'running').length)).toBe(0);

/** What the hero copy draws: its lines of text (their glyph boxes, not the paragraphs') and its controls. */
const copyBoxes = (page: Page): Promise<{ name: string; box: Box }[]> =>
  page.evaluate(() => {
    const out: { name: string; box: Box }[] = [];
    const copy = document.querySelector('#hero .hero-copy');
    const walker = document.createTreeWalker(copy ?? document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent?.trim() || !node.parentElement || node.parentElement.getBoundingClientRect().width <= 1) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) if (r.width > 0) out.push({ name: `text «${node.textContent.trim()}»`, box: { x: r.left, y: r.top, width: r.width, height: r.height } });
    }
    for (const el of document.querySelectorAll('#hero .hero-copy :is(a, button)')) {
      const r = el.getBoundingClientRect();
      if (r.width > 0) out.push({ name: `control ${el.textContent?.trim() ?? ''}`, box: { x: r.left, y: r.top, width: r.width, height: r.height } });
    }
    return out;
  });

/**
 * The size each piece of live text is drawn at, in screen px (an SVG text scales with its viewBox). Not the clipped native slider or the
 * screen-reader-only text, nor the decorative HTML glyphs (aria-hidden: ●, ▾, ❚❚), whose meaning is said in text next to them.
 */
const drawnTextSizes = (page: Page): Promise<{ name: string; px: number }[]> =>
  hud(page).evaluate((root) => {
    const out: { name: string; px: number }[] = [];
    const visible = (el: Element): boolean => {
      const r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1 && getComputedStyle(el).visibility !== 'hidden';
    };
    for (const el of root.querySelectorAll('.hud-panel *')) {
      if (!visible(el) || el.closest('.hud-slider, .sr-only') || (el instanceof HTMLElement && el.closest('[aria-hidden="true"]'))) continue;
      const own = [...el.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
      if (!own) continue;
      const size = Number.parseFloat(getComputedStyle(el).fontSize);
      const text = el instanceof SVGElement ? el.closest('text') : null;
      const scale = text ? (text.getScreenCTM()?.a ?? 1) : 1;
      out.push({ name: `${el.tagName.toLowerCase()}.${el.getAttribute('class') ?? ''} «${el.textContent?.trim().slice(0, 30) ?? ''}»`, px: size * scale });
    }
    return out;
  });

test.describe('phone arc clock (T3, lámina 04)', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) > 900, 'the phone layout');

  test('starts folded as a 64 px medallion, centred above the safe area, clear of the copy', async ({ page }) => {
    await page.clock.setFixedTime(NOON);
    await openHero(page, '?hud=plegado');
    await expectOpen(page, false);
    await expect(panel(page)).toBeHidden();
    await settled(page);
    const box = await medallion(page).boundingBox();
    const view = page.viewportSize();
    expect(box && view).toBeTruthy();
    if (!box || !view) return;
    expect(Math.round(box.width)).toBe(64);
    expect(Math.round(box.height)).toBe(64);
    expect(Math.abs(box.x + box.width / 2 - view.width / 2)).toBeLessThan(2);
    expect(box.y + box.height).toBeLessThanOrEqual(view.height - 10);
    await expect(medallion(page).locator('.med-dentro')).toHaveText('13:00');
    for (const { name, box: copy } of await copyBoxes(page)) expect(apart(box, copy), `${name} vs the medallion`).toBe(true);
  });

  test('a tap unfolds the arch (sky, sun, centre and ribbon) and the wood panel (modes, the caption), with Pausar and Plegar on the arch', async ({ page }) => {
    await page.clock.setFixedTime(NOON);
    await openHero(page, '?hud=plegado');
    await medallion(page).tap();
    await expectOpen(page, true);
    await settled(page);
    const bar = hud(page);
    for (const selector of ['.hud-cielo', '.hud-marco img', '.hud-astro', '.hud-centro', '.hud-cinta', '.hud-hoja']) await expect(bar.locator(selector), selector).toBeVisible();
    await expect(bar.locator('.hud-cinta')).toHaveText('Construyendo desde Ancud, Chiloé');
    await expect(bar.locator('.hud-estado')).toHaveText('En vivo · Ancud');
    await expect(centreTime(page)).toHaveText('13:00');
    for (const name of ['Tiempo real', 'Modo explorador', 'Pausar', 'Plegar']) await expect(bar.getByRole('button', { name, exact: true }), name).toBeVisible();
    await expect(bar.getByRole('slider', { name: 'Hora de la escena' })).toBeFocused();
    await expect(bar.locator('.hud-tuhora')).toHaveText(/^Tu hora ([01]\d|2[0-3]):[0-5]\d Local (Clima en vivo: Open-Meteo \(CC BY 4\.0\)|Clima en vivo no disponible por ahora\.)$/);
    await expect(bar.locator('.hud-coords')).toHaveText('41°52′S 73°49′W · Ancud, Chiloé');
    // The arch is the part of the plate between x 344 and 892 (lámina 04), as wide as the panel; the plate is 1236 px wide.
    const plate = await bar.locator('.hud-plate').boundingBox();
    const lamina = await bar.locator('.hud-lamina').boundingBox();
    const sheet = await bar.locator('.hud-hoja').boundingBox();
    expect(plate && lamina && sheet).toBeTruthy();
    if (!plate || !lamina || !sheet) return;
    expect(Math.abs(plate.height - (plate.width * 473) / 548)).toBeLessThan(2);
    expect(Math.abs(lamina.width - (plate.width * 1236) / 548)).toBeLessThan(2);
    expect(Math.abs(lamina.x + (lamina.width * 344) / 1236 - plate.x)).toBeLessThan(2);
    expect(sheet.y).toBeGreaterThan(plate.y + plate.height - 20);
    // Pausar and Plegar sit on the top corners of the arch.
    const pause = await bar.getByRole('button', { name: 'Pausar' }).boundingBox();
    const fold = await bar.getByRole('button', { name: 'Plegar' }).boundingBox();
    expect(pause && fold).toBeTruthy();
    if (!pause || !fold) return;
    expect(pause.y < plate.y + plate.height / 2 && fold.y < plate.y + plate.height / 2).toBe(true);
    expect(pause.x).toBeLessThan(plate.x + plate.width / 4);
    expect(fold.x).toBeGreaterThan(plate.x + (plate.width * 3) / 4 - fold.width);
  });

  for (const mode of ['Tiempo real', 'Modo explorador'] as const) {
    test(`open in «${mode}» the live text is 12 px or more, every button 44 px or more, and nothing covers the copy or its buttons`, async ({ page }) => {
      await openHero(page, '?hora=noche&clima=despejado');
      const bar = hud(page);
      if (mode === 'Tiempo real') await bar.getByRole('button', { name: 'Tiempo real' }).click();
      await expect(bar).toHaveAttribute('data-modo', mode === 'Tiempo real' ? 'live' : 'explorer');
      await settled(page);
      const sizes = await drawnTextSizes(page);
      expect(sizes.length).toBeGreaterThan(5);
      for (const { name, px } of sizes) expect(px, name).toBeGreaterThanOrEqual(11.95);
      const controls = await bar.locator('.hud-panel button, .hud-panel .hud-chip').all();
      expect(controls.length).toBeGreaterThanOrEqual(mode === 'Tiempo real' ? 4 : 10);
      for (const control of controls) {
        const box = await control.boundingBox();
        const name = (await control.textContent()) ?? '';
        expect(box, name).not.toBeNull();
        if (box) expect(Math.min(box.width, box.height), name).toBeGreaterThanOrEqual(44);
      }
      const open = await panel(page).boundingBox();
      const view = page.viewportSize();
      expect(open && view).toBeTruthy();
      if (!open || !view) return;
      expect(open.x).toBeGreaterThanOrEqual(0);
      expect(open.x + open.width).toBeLessThanOrEqual(view.width);
      expect(open.y + open.height).toBeLessThanOrEqual(view.height - 10);
      const copy = await copyBoxes(page);
      expect(copy.length).toBeGreaterThanOrEqual(7);
      for (const { name, box } of copy) expect(apart(open, box), `${name} ${JSON.stringify(box)} vs the clock ${JSON.stringify(open)}`).toBe(true);
    });
  }

  test('open it lies over the picture (D-T7); after the auto-fold every house takes the tap again', async ({ page }) => {
    await page.clock.install({ time: NOON });
    await openHero(page, '?hud=plegado');
    await medallion(page).tap();
    await expectOpen(page, true);
    // Left alone it folds 6 s after the last touch: the tap's sticky :hover and the focus it handed to the slider do not hold it (S3).
    await page.clock.runFor(5000);
    await expectOpen(page, true);
    await page.clock.runFor(1500);
    await expectOpen(page, false);
    await settled(page);
    for (let index = 0; index < 4; index++) {
      const hit = await page.locator(`#hero .hotspot[data-house="${index}"]`).evaluate((el) => {
        const rect = el.getBoundingClientRect();
        return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)?.closest('.hotspot')?.getAttribute('data-house') ?? null;
      });
      expect(hit, `house ${index}`).toBe(String(index));
    }
    // Each house sign would get the tap (Playwright's hit check, without opening the house).
    for (const sign of await page.locator('#hero .labels').getByRole('button').all()) await sign.tap({ trial: true, timeout: 5000 });
  });

  test('«Modo explorador» shows the weather radios in the panel; Pausar freezes the scene; Plegar folds it back to the medallion', async ({ page }) => {
    await openHero(page, '?hud=plegado');
    await medallion(page).tap();
    await expectOpen(page, true);
    const bar = hud(page);
    await expect(bar.getByRole('radiogroup', { name: 'Clima de la escena' })).toHaveCount(0);
    await bar.getByRole('button', { name: 'Modo explorador' }).click();
    const radios = bar.getByRole('radiogroup', { name: 'Clima de la escena' });
    await expect(radios).toBeVisible();
    await expect(radios.getByRole('radio')).toHaveCount(6);
    const live = (await bar.getAttribute('data-live-weather')) ?? '';
    const label = /Niebla/.test(live) ? 'Viento' : 'Niebla';
    await radios.getByText(label).tap();
    await expect(bar).toHaveAttribute('data-scene-weather', label.toLowerCase());
    await expect(bar.locator('.hud-clima')).toHaveText(`${label} · simulado`);
    await expect(bar.locator('.hud-coords')).toBeHidden();

    await bar.getByRole('button', { name: 'Pausar' }).tap();
    await expect(page.locator('#hero')).toHaveAttribute('data-motion', 'paused');
    // The plate shows the glyph (▶ to resume), the text stays the name.
    await expect(bar.locator('.hud-pausa .hud-glifo')).toBeVisible();
    expect(await bar.locator('.hud-pausa .hud-glifo').evaluate((el) => getComputedStyle(el, '::before').content)).toBe('"▶"');
    await expect(bar.locator('.hud-pausa')).toHaveText('Reanudar');
    await bar.getByRole('button', { name: 'Reanudar' }).tap();
    await expect(page.locator('#hero')).toHaveAttribute('data-motion', 'running');

    await bar.getByRole('button', { name: 'Plegar' }).tap();
    await expectOpen(page, false);
    await expect(panel(page)).toBeHidden();
    await expect(medallion(page)).toBeVisible();
    await expect(medallion(page)).toBeFocused();
  });
});

test('on a phone the frame, the moons and the plates are requested only at the first unfold (D-T8)', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'checks the phone');
  const requested: string[] = [];
  page.on('request', (request) => {
    const name = /\/hero\/hud\/((marco|luna|boton)-[^/]+)$/.exec(new URL(request.url()).pathname)?.[1];
    if (name) requested.push(name);
  });
  await openHero(page, '?hora=noche&clima=despejado&hud=plegado');
  // Past the first idle moment, when a desktop would fetch them.
  await page.waitForTimeout(2500);
  expect(requested).toEqual([]);
  await expect(hud(page)).toHaveAttribute('data-estado', 'plegado');

  await medallion(page).tap();
  await expectOpen(page, true);
  for (const kind of ['marco', 'luna', 'boton-activo', 'boton-cristal', 'boton-chico']) {
    await expect.poll(() => requested.some((name) => name.startsWith(kind)), { message: `${kind} after the unfold` }).toBe(true);
  }
});
