/**
 * Bakes the tarde and night backgrounds of MAREA from day.webp by running solar.frag once per phase in a headless
 * browser (WebGL2, SwiftShader is enough: it is a one-off offline step). Same recipe as the owner's lab (hero-lab/bake.cjs);
 * the shader here is the fixed one (no hard rectangle around the houses, see solar.frag). The frames come out at the source's own size
 * (the 3842 x 1638 master since stage M6.3): the shader works in uv, so any published width is cut from them afterwards.
 *
 *   import { bakePhases } from './bake.mjs';
 *   const { tarde, night } = await bakePhases();   // raw RGBA frames { data, width, height }
 *
 * The browser is the one the project already uses for e2e (Playwright with the installed Edge); set MAREA_BROWSER=chrome
 * (or any Playwright channel) to use another.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SOURCE_DIR = path.join(HERE, 'source');
export const FRAGMENT = path.join(HERE, 'solar.frag');

/** Solar phase uniform of each baked image (day is the untouched source, 0). */
export const BAKED_PHASES = [
  ['tarde', 0.5],
  ['night', 1],
];

const VERTEX = 'out vec2 uv;void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));uv=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0.,1.);}';

/** Runs in the page: draws the fragment shader over the day image and returns the frame as a PNG (base64). */
async function renderInPage({ phase, source, fragment, vertex }) {
  const img = new Image();
  img.src = source;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const gl = canvas.getContext('webgl2', { antialias: false });
  if (!gl) throw new Error('WebGL2 is not available in this browser');
  const program = gl.createProgram();
  for (const [type, code] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, `#version 300 es\n${code}`);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  gl.uniform1f(gl.getUniformLocation(program, 'phase'), phase);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  if (gl.getError()) throw new Error('WebGL error while baking');
  return canvas.toDataURL('image/png').split(',')[1];
}

/** `{ tarde, night }` as raw RGBA frames, baked from `source/day.webp` with `fragmentFile`. */
export async function bakePhases({ fragmentFile = FRAGMENT, channel = process.env.MAREA_BROWSER ?? 'msedge' } = {}) {
  const day = await readFile(path.join(SOURCE_DIR, 'day.webp'));
  const fragment = await readFile(fragmentFile, 'utf8');
  const browser = await chromium.launch({ channel, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage();
    const frames = {};
    for (const [name, phase] of BAKED_PHASES) {
      const png = await page.evaluate(renderInPage, { phase, source: `data:image/webp;base64,${day.toString('base64')}`, fragment, vertex: VERTEX });
      const { data, info } = await sharp(Buffer.from(png, 'base64')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      frames[name] = { data: new Uint8Array(data.buffer, data.byteOffset, data.length), width: info.width, height: info.height };
    }
    return frames;
  } finally {
    await browser.close();
  }
}
