import { expect, type Page } from '@playwright/test';

// Shared by the hero specs. The hero is server-rendered image layers + CSS: nothing here waits for WebGL or a lazy chunk.

/** Opens the page, waits until it has hydrated (the HUD sets data-hero-tone) and the four house hotspots are there. `query` is the dev-only `?hora=…&clima=…` override. */
export async function openHero(page: Page, query = ''): Promise<void> {
  await page.goto(`/${query}`);
  await expect(page.locator('html')).toHaveAttribute('data-hero-tone', /.+/);
  await expect(page.locator('#hero .hotspot')).toHaveCount(4);
  await expect(page.locator('#hero .hotspot').first()).toBeVisible();
}

/** The renders of the other times of day arrive after first paint: waits until all of them are decoded. */
export async function heroImagesLoaded(page: Page): Promise<void> {
  await expect
    .poll(() => page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>('#escena img')].filter((img) => img.complete && img.naturalWidth > 0).length), {
      timeout: 30_000,
      message: 'the three plates, three fronts and the night windows must load',
    })
    .toBe(7);
}

export const hud = (page: Page) => page.getByRole('group', { name: 'Controles de la escena' });
