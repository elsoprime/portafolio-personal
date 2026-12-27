import { expect, test } from '@playwright/test';

test('carving tilts around a fixed base and respects reduced motion', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'pointer relief is exercised on desktop');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/cocina');
  await expect(page.locator('.kroom[data-ready]')).toBeAttached({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Ver las tallas', exact: true }).click();
  await expect(page.locator('.kroom')).toHaveAttribute('data-yaw', '-90.0');
  const carving = page.locator('.kitchen-hotspot[data-carving="camahueto"]');
  const figure = carving.locator('.carving-figure');
  const contact = carving.locator('.carving-contact');
  const box = await carving.boundingBox();
  if (!box) throw new Error('missing published carving');
  const before = await contact.boundingBox();
  await page.mouse.move(box.x + box.width * 0.85, box.y + box.height / 2);
  await expect.poll(() => carving.evaluate((node) => parseFloat(node.style.getPropertyValue('--carving-angle')))).toBeGreaterThan(0);
  const pivot = await figure.evaluate((node) => {
    const [x, y] = getComputedStyle(node).transformOrigin.split(' ').map(Number.parseFloat);
    return { x, y, width: node.clientWidth, height: node.clientHeight };
  });
  expect(pivot.x).toBeCloseTo(pivot.width / 2, 0);
  expect(pivot.y).toBeCloseTo(pivot.height, 0);
  expect(await contact.boundingBox()).toEqual(before);
  await page.mouse.move(0, 0);
  await expect.poll(() => carving.evaluate((node) => node.style.getPropertyValue('--carving-angle'))).toBe('');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.mouse.move(box.x + box.width * 0.85, box.y + box.height / 2);
  await expect(figure).toHaveCSS('transform', 'none');
  await expect.poll(() => carving.evaluate((node) => node.style.getPropertyValue('--carving-angle'))).toBe('');
  await carving.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(carving).toBeFocused();
});
