import { expect, test } from '@playwright/test';
import { openHero } from './hero-helpers';

test.setTimeout(120_000);

// Stage M6.3, T1 (odd/tasks/m6-3-hero-volcan.md, criterion 2): the volcano is painted in the v3 background. The old separate Corcovado layer
// (a cut-out over the picture, the cause of the halos) is gone: no element and no request for it, at any time of day, also after the page is idle.

for (const hora of ['dia', 'noche'] as const) {
  test(`by ${hora} there is no Corcovado layer in the page and nothing asks for corcovado.*`, async ({ page }) => {
    const requested: string[] = [];
    page.on('request', (request) => {
      if (/corcovado/i.test(request.url())) requested.push(request.url());
    });
    await openHero(page, `?hora=${hora}&clima=despejado`);
    if (hora === 'noche') await expect.poll(() => page.locator('#hero').evaluate((el) => getComputedStyle(el).getPropertyValue('--night').trim())).toBe('1');
    // The old layer was mounted after the load, once the page was idle (useAfterPaint): wait past that point.
    await page.waitForLoadState('load');
    await page.waitForTimeout(2500);
    await expect(page.locator('.corcovado')).toHaveCount(0);
    expect(requested).toEqual([]);
  });

  // S8: the two launches and the Caleuche are out of the hero (owner: launches redesigned in their own PR, the Caleuche in the kitchen view later),
  // with their lamps, moorings, wakes and ghost glow. The Caleuche picture is only for the Explorar hover (hero-madera.spec.ts). The realistic
  // boats that replaced them (lancha-amarilla, lancha-ancud and velero, stage lanchas-realistas) are hero-boats.spec.ts's; the lab's lancha-0/1 and the
  // green launch that the sailboat replaced (T5) stay off the network.
  test(`by ${hora} the hero has no launch or Caleuche and asks for none of their pictures on load`, async ({ page }) => {
    const requested: string[] = [];
    page.on('request', (request) => {
      if (/\/hero\/marea\/(lancha-\d|lancha-verde|caleuche)\./.test(request.url())) requested.push(request.url());
    });
    await openHero(page, `?hora=${hora}&clima=despejado`);
    await page.waitForLoadState('load');
    await page.waitForTimeout(2500);
    for (const selector of ['.coast-legend', '.berth', '.boat', '.mooring', '.cabin-light', '.marea-caleuche', '#marea-orange', '#marea-green']) {
      await expect(page.locator(`#escena ${selector}`), selector).toHaveCount(0);
    }
    // The swans stay.
    await expect(page.locator('#escena .coast-birds [data-swan]')).toHaveCount(2);
    expect(requested).toEqual([]);
  });
}
