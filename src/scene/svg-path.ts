import { Shape } from 'three';

/**
 * Minimal SVG path reader for the mythology silhouettes: absolute M, L, C and Z only, one `Shape`
 * per sub-path. It works in Node (the three.js `SVGLoader` needs a DOM parser) and rejects anything
 * else instead of drawing garbage. Swap to `SVGLoader` when the illustrator's SVGs arrive (T16).
 */

const ARITY = { M: 2, L: 2, C: 6, Z: 0 } as const;
type Command = keyof typeof ARITY;
const isCommand = (token: string): token is Command => token === 'M' || token === 'L' || token === 'C' || token === 'Z';

export function pathToShapes(d: string): Shape[] {
  const tokens = d.match(/[A-Za-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? [];
  const shapes: Shape[] = [];
  let shape: Shape | null = null;
  let i = 0;
  while (i < tokens.length) {
    const command = tokens[i++] ?? '';
    if (!isCommand(command)) throw new Error(`Unsupported SVG path command "${command}"`);
    const args: number[] = [];
    for (let k = 0; k < ARITY[command]; k++) {
      const value = Number(tokens[i++]);
      if (!Number.isFinite(value)) throw new Error(`Malformed SVG path: "${command}" needs ${ARITY[command]} numbers`);
      args.push(value);
    }
    const [a = 0, b = 0, c = 0, e = 0, f = 0, g = 0] = args;
    if (command === 'M') {
      shape = new Shape();
      shape.moveTo(a, b);
      shapes.push(shape);
    } else if (!shape) {
      throw new Error('Malformed SVG path: it must start with M');
    } else if (command === 'L') shape.lineTo(a, b);
    else if (command === 'C') shape.bezierCurveTo(a, b, c, e, f, g);
    else shape.closePath();
  }
  return shapes;
}
