import { expect, test, type Locator, type Page } from '@playwright/test';
import { openHero } from './hero-helpers';
import { contrast, overlap, rect, settled, type Box } from './pala-dalca-helpers';

// Stage botones-pala-dalca, part 1, T2b (P6, P7 S9, S5): each house label is a farol chilote on a post on the pier with the
// house's name on a light rounded sign. Lit only at night; hover and keyboard focus raise the sign and warm its frame and the
// lantern's contour, easing in over 280 ms and out over 380 ms; with reduced motion the change is immediate and nothing moves.

test.setTimeout(120_000);

const NAMES = ['01 Mitos de Chiloé', '02 Sobre mí', '03 Galería', '04 Contacto'] as const;
const FRAME = 'rgb(138, 90, 53)';
const FRAME_LIT = 'rgb(185, 139, 87)';
const RING = 'rgb(255, 223, 162)';
const ENTER = { duration: 280, easing: 'cubic-bezier(0.2, 0.75, 0.2, 1)' };
const EXIT = { duration: 380, easing: 'ease-in-out' };

const spots = (page: Page) => page.locator('#hero .labels .hotspot');

/**
 * The transitions `locator` declares in its current state (hovered or not), as property, duration in ms and easing. Read from the
 * computed style, not from the running animations: a fast machine can finish a 280 ms transition before the test reads it.
 */
const transitions = (locator: Locator) =>
  locator.evaluate((element) => {
    const style = getComputedStyle(element);
    const list = (value: string) => value.split(/,(?![^(]*\))/).map((part) => part.trim());
    const durations = list(style.transitionDuration);
    const easings = list(style.transitionTimingFunction);
    return list(style.transitionProperty).map((property, index) => ({
      property,
      duration: Math.round(parseFloat(durations[index % durations.length] ?? '0') * 1000),
      easing: easings[index % easings.length],
    }));
  });

const running = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll('#hero .labels, #hero .labels *')].flatMap((element) => element.getAnimations()).filter((animation) => animation.playState === 'running').length);

const highlighted = async (spot: Locator) => {
  await expect(spot.locator('.farol-sign')).toHaveCSS('border-top-color', FRAME_LIT);
  await expect(spot.locator('.farol-sign')).toHaveCSS('box-shadow', new RegExp(`^${RING.replace(/[()]/g, '\\$&')} 0px 0px 0px 1px`));
  await expect(spot.locator('.farol-svg')).toHaveCSS('filter', new RegExp(RING.replace(/[()]/g, '\\$&')));
};

const atRest = async (spot: Locator) => {
  await expect(spot.locator('.farol-sign')).toHaveCSS('border-top-color', FRAME);
  await expect(spot.locator('.farol-svg')).not.toHaveCSS('filter', new RegExp(RING.replace(/[()]/g, '\\$&')));
};

test('four house buttons keep their names and data-house; the farol is decorative', async ({ page }) => {
  await openHero(page, '?hora=dia&clima=despejado');
  for (const [index, name] of NAMES.entries()) {
    // At 900 px or less the number is hidden, so the name is the title alone.
    const title = name.slice(3);
    const spot = page.locator('#hero .labels').getByRole('button', { name: new RegExp(`^(\\d\\d )?${title}$`) });
    await expect(spot).toHaveAttribute('data-house', String(index));
    await expect(spot.locator('.farol-svg')).toHaveAttribute('aria-hidden', 'true');
    await expect(spot.locator('.farol-name')).toHaveText(title);
    await expect(spot.locator('.farol-sign')).toHaveText(name);
  }
});

test('the farol stands on the deck left of the door, small, with its sign under the lantern; signs apart and inside the viewport', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openHero(page, '?hora=dia&clima=despejado');
  await settled(page);
  const view = page.viewportSize();
  expect(view).not.toBeNull();
  const signs: Box[] = [];
  for (let index = 0; index < 4; index += 1) {
    const spot = spots(page).nth(index);
    const [box, sign, lamp, farol] = await Promise.all([rect(spot), rect(spot.locator('.farol-sign')), rect(spot.locator('.farol-svg')), rect(spot.locator('.house-tag'))]);
    const height = box.bottom - box.top;
    const width = box.right - box.left;
    // The post's visible foot (the sign's top) is on the deck, about 71 % down the house box.
    expect((sign.top - box.top) / height).toBeGreaterThan(0.64);
    expect((sign.top - box.top) / height).toBeLessThan(0.76);
    // Left of the door: the post stands in the left part of the house.
    const post = (farol.left + farol.right) / 2;
    expect((post - box.left) / width).toBeGreaterThan(0.05);
    expect((post - box.left) / width).toBeLessThan(0.3);
    // Small: the lantern does not cover the facade, and hangs above its sign.
    expect(lamp.right - lamp.left).toBeLessThanOrEqual(width * 0.35);
    expect(lamp.bottom - lamp.top).toBeLessThanOrEqual(height * 0.26);
    expect(lamp.bottom).toBeLessThanOrEqual(sign.top);
    expect(sign.left).toBeGreaterThanOrEqual(0);
    expect(sign.right).toBeLessThanOrEqual(view?.width ?? 0);
    signs.push(sign);
  }
  for (const [a, first] of signs.entries()) for (const [b, second] of signs.slice(a + 1).entries()) expect(overlap(first, second), `signs ${a + 1} and ${a + b + 2}`).toBe(false);
});

test('each house button is a touch target of at least 44 x 44', async ({ page }) => {
  await openHero(page, '?hora=dia&clima=despejado');
  for (let index = 0; index < 4; index += 1) {
    const box = await rect(spots(page).nth(index));
    expect(box.right - box.left).toBeGreaterThanOrEqual(44);
    expect(box.bottom - box.top).toBeGreaterThanOrEqual(44);
  }
});

for (const [hora, lit] of [['dia', false], ['atardecer', false], ['noche', true]] as const) {
  test(`the faroles are ${lit ? 'lit' : 'unlit'} (${hora}), and hovering does not change it`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // S3/D-T7: the clock starts folded; open, it is a transient overlay over the scene, so this scene check opens it folded.
    await openHero(page, `?hora=${hora}&clima=despejado&hud=plegado`);
    const light = (spot: Locator) =>
      spot.evaluate((element) => ({
        glass: [...element.querySelectorAll('.farol-luz')].map((node) => Number(getComputedStyle(node).opacity)),
        halo: Number(getComputedStyle(element.querySelector('.house-tag') ?? element, '::after').opacity),
      }));
    const expected = lit ? 1 : 0;
    for (let index = 0; index < 4; index += 1) {
      const { glass, halo } = await light(spots(page).nth(index));
      expect(glass.length).toBeGreaterThan(0);
      for (const opacity of glass) expect(opacity).toBe(expected);
      expect(halo).toBe(expected);
    }
    const spot = spots(page).nth(1);
    await spot.locator('.farol-sign').hover();
    await highlighted(spot);
    const hovered = await light(spot);
    for (const opacity of hovered.glass) expect(opacity).toBe(expected);
    expect(hovered.halo).toBe(expected);
  });
}

test('hover raises the sign 1 px and warms its frame and the lantern, easing in over 280 ms and out over 380 ms', async ({ page }) => {
  // S3/D-T7: the clock starts folded; open, it is a transient overlay over the scene, so this scene check opens it folded.
  await openHero(page, '?hora=dia&clima=despejado&hud=plegado');
  await settled(page);
  const spot = spots(page).nth(1);
  const sign = spot.locator('.farol-sign');
  await atRest(spot);
  const rest = await rect(sign);
  await sign.hover();
  const entering = [...(await transitions(sign)), ...(await transitions(spot.locator('.farol-svg')))];
  expect(entering.map((t) => t.property).sort()).toEqual(['border-color', 'box-shadow', 'filter', 'translate']);
  for (const timing of entering) expect({ duration: timing.duration, easing: timing.easing }).toEqual(ENTER);
  await settled(page);
  await highlighted(spot);
  expect((await rect(sign)).top - rest.top).toBeCloseTo(-1, 1);
  await page.mouse.move(2, 2);
  const leaving = [...(await transitions(sign)), ...(await transitions(spot.locator('.farol-svg')))];
  expect(leaving.length).toBe(entering.length);
  for (const timing of leaving) expect({ duration: timing.duration, easing: timing.easing }).toEqual(EXIT);
  await settled(page);
  await atRest(spot);
  expect((await rect(sign)).top).toBeCloseTo(rest.top, 1);
});

test('keyboard focus shows the same highlight and a focus ring around the farol, at night too', async ({ page }) => {
  await openHero(page, '?hora=noche&clima=despejado');
  await settled(page);
  const spot = spots(page).nth(2);
  const rest = await rect(spot.locator('.farol-sign'));
  await spot.focus();
  await expect(spot).toBeFocused();
  await settled(page);
  await highlighted(spot);
  await expect(spot.locator('.house-tag')).toHaveCSS('outline-style', 'solid');
  await expect(spot.locator('.house-tag')).not.toHaveCSS('outline-width', '0px');
  // One focus ring, around the farol: the whole house box is not outlined as well.
  await expect(spot).toHaveCSS('outline-style', 'none');
  expect((await rect(spot.locator('.farol-sign'))).top - rest.top).toBeCloseTo(-1, 1);
});

test('with reduced motion the highlight is immediate: no transition, no lift', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // S3/D-T7: the clock starts folded; open, it is a transient overlay over the scene, so this scene check opens it folded.
  await openHero(page, '?hora=dia&clima=despejado&hud=plegado');
  await settled(page);
  const spot = spots(page).nth(0);
  const sign = spot.locator('.farol-sign');
  const rest = await rect(sign);
  await sign.hover();
  expect(await running(page)).toBe(0);
  await highlighted(spot);
  expect((await rect(sign)).top).toBeCloseTo(rest.top, 1);
  await page.mouse.move(2, 2);
  expect(await running(page)).toBe(0);
  await atRest(spot);
});

for (const hora of ['dia', 'atardecer', 'noche'] as const) {
  test(`every sign's name reads at 4.5:1 or more (${hora})`, async ({ page }, testInfo) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // S3/D-T7: the clock starts folded; open, it is a transient overlay over the scene, so this scene check opens it folded.
    await openHero(page, `?hora=${hora}&clima=despejado&hud=plegado`);
    await settled(page);
    for (const [index, name] of NAMES.entries()) {
      const ratio = await contrast(page, spots(page).nth(index).locator('.farol-name'));
      expect(ratio, name).not.toBeNull();
      testInfo.annotations.push({ type: 'contrast', description: `${testInfo.project.name} ${hora} ${name}: p05 ${ratio?.p05.toFixed(2)} median ${ratio?.median.toFixed(2)} min ${ratio?.min.toFixed(2)}` });
      expect(ratio?.p05 ?? 0, name).toBeGreaterThanOrEqual(4.5);
    }
  });
}
