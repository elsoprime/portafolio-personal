import type { Locator, Page } from '@playwright/test';

// Shared by the stage botones-pala-dalca specs (hero-madera, faroles): geometry, settling and the contrast probe.

export type Box = { left: number; top: number; right: number; bottom: number };


/** Waits until the copy has slid in and the signs have popped in. */
export const settled = (page: Page) =>
  page.waitForFunction(() =>
    [...document.querySelectorAll('#hero .hero-copy, #hero .hero-copy *, #hero .labels *')].flatMap((element) => element.getAnimations()).every((animation) => animation.playState !== 'running'),
  );

export const rect = (locator: Locator): Promise<Box> => locator.evaluate((element) => element.getBoundingClientRect().toJSON() as Box);
export const overlap = (a: Box, b: Box) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0;

/** Contrast of `label`'s text against what is behind its glyphs (the same pixels with the text made transparent). */
export async function contrast(page: Page, label: Locator) {
  const text = await label.evaluate((element) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const rects: DOMRect[] = [];
    while (walker.nextNode()) {
      if (!(walker.currentNode.textContent ?? '').trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(walker.currentNode);
      rects.push(...[...range.getClientRects()].filter((r) => r.width > 0));
    }
    return { left: Math.min(...rects.map((r) => r.left)), top: Math.min(...rects.map((r) => r.top)), right: Math.max(...rects.map((r) => r.right)), bottom: Math.max(...rects.map((r) => r.bottom)), color: getComputedStyle(element).color };
  });
  await label.evaluate((element) => {
    for (const node of [element, ...element.querySelectorAll<HTMLElement>('*')]) {
      node.style.setProperty('color', 'transparent', 'important');
      node.style.setProperty('text-shadow', 'none', 'important');
    }
  });
  const shot = await page.screenshot({ clip: { x: text.left, y: text.top, width: text.right - text.left, height: text.bottom - text.top } });
  await label.evaluate((element) => {
    for (const node of [element, ...element.querySelectorAll<HTMLElement>('*')]) {
      node.style.removeProperty('color');
      node.style.removeProperty('text-shadow');
    }
  });
  return page.evaluate(
    async ({ png, color }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext('2d');
      if (!context) return null;
      context.drawImage(image, 0, 0);
      const data = context.getImageData(0, 0, image.width, image.height).data;
      const channel = (v: number) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      };
      const luminance = (r: number, g: number, b: number) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
      const backgrounds: number[] = [];
      for (let i = 0; i < data.length; i += 4) backgrounds.push(luminance(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0));
      backgrounds.sort((a, b) => a - b);
      const [r = 0, g = 0, b = 0] = (color.match(/\d+(\.\d+)?/g) ?? []).map(Number);
      const ink = luminance(r, g, b);
      const ratio = (bg: number) => (Math.max(bg, ink) + 0.05) / (Math.min(bg, ink) + 0.05);
      const at = (q: number) => backgrounds[Math.min(backgrounds.length - 1, Math.floor(q * backgrounds.length))] ?? 0;
      // The darkest 5 % are the grain lines running under the letters; the rest is the board.
      return { p05: ratio(at(0.05)), median: ratio(at(0.5)), min: ratio(at(0)) };
    },
    { png: shot.toString('base64'), color: text.color },
  );
}
