import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { openHero } from './hero-helpers';

// Stage botones-pala-dalca, part 1 (P7): the hero buttons and the faroles together pass axe. Each part has its own spec:
// hero-madera.spec.ts (T2a) and faroles.spec.ts (T2b); shared probes in pala-dalca-helpers.ts.

test.setTimeout(120_000);

for (const hora of ['dia', 'noche'] as const) {
  test(`the hero has no critical or serious accessibility violations (${hora})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHero(page, `?hora=${hora}&clima=despejado`);
    const results = await new AxeBuilder({ page }).include('#hero .hero-copy').include('#hero .labels').analyze();
    const blocking = results.violations
      .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
      .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`);
    expect(blocking).toEqual([]);
  });
}
