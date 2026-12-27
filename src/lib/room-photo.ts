/**
 * The portrait in the photo frame of the night table (T3): the frame stands in perspective, so its keyed opening is a quad, not a box. A
 * picture of `width` x `height` px is laid on it with a projective `matrix3d` (its corners land on the quad's), in the px of the wall.
 */

type Point = { readonly x: number; readonly y: number };

export type QuadPlacement = { readonly width: number; readonly height: number; readonly transform: string };

const distance = (a: Point, b: Point): number => Math.hypot(b.x - a.x, b.y - a.y);

/**
 * Where to draw a picture so that it fills `quad` (corners top-left, top-right, bottom-right, bottom-left, in % of a face of
 * `faceWidth` x `faceHeight` px): its size is the quad's mean edges (so `object-fit: cover` crops for the frame's real proportions) and
 * `transform` (with `transform-origin: 0 0`) maps its corners onto the quad, grown by `grow` about its centre so its edges slip under the frame.
 */
export function quadPlacement(quad: readonly Point[], faceWidth: number, faceHeight: number, grow = 1): QuadPlacement {
  const [tl, tr, br, bl] = quad;
  if (!tl || !tr || !br || !bl || quad.length !== 4) throw new Error('a quad has four corners');
  const centre = { x: (tl.x + tr.x + br.x + bl.x) / 4, y: (tl.y + tr.y + br.y + bl.y) / 4 };
  const [p0, p1, p2, p3] = [tl, tr, br, bl].map((corner) => ({
    x: ((centre.x + (corner.x - centre.x) * grow) / 100) * faceWidth,
    y: ((centre.y + (corner.y - centre.y) * grow) / 100) * faceHeight,
  })) as [Point, Point, Point, Point];
  const width = (distance(p0, p1) + distance(p3, p2)) / 2;
  const height = (distance(p0, p3) + distance(p1, p2)) / 2;

  // The unit square onto the quad (Heckbert): (0,0) p0, (1,0) p1, (1,1) p2, (0,1) p3.
  const dx1 = p1.x - p2.x;
  const dx2 = p3.x - p2.x;
  const dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y;
  const dy2 = p3.y - p2.y;
  const dy3 = p0.y - p1.y + p2.y - p3.y;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = det === 0 ? 0 : (dx3 * dy2 - dx2 * dy3) / det;
  const h = det === 0 ? 0 : (dx1 * dy3 - dx3 * dy1) / det;
  const a = p1.x - p0.x + g * p1.x;
  const b = p3.x - p0.x + h * p3.x;
  const d = p1.y - p0.y + g * p1.y;
  const e = p3.y - p0.y + h * p3.y;

  // Then the picture's px onto the unit square (x / width, y / height); CSS reads the matrix column by column.
  const values = [a / width, d / width, 0, g / width, b / height, e / height, 0, h / height, 0, 0, 1, 0, p0.x, p0.y, 0, 1];
  return { width, height, transform: `matrix3d(${values.map((value) => Number(value.toFixed(8))).join(', ')})` };
}

