import { CanvasTexture, ClampToEdgeWrapping, RepeatWrapping, SRGBColorSpace } from 'three';
import type { SceneTextures } from './world';

/** Browser-only: the small procedural textures of the scene (glow sprite, mist band, water ripples). */

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;

function canvasTexture(w: number, h: number, draw: Draw, anisotropy: number, color: boolean): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('2D canvas is not available');
  draw(g, w, h);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = anisotropy;
  if (color) texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function makeTextures(maxAnisotropy: number): SceneTextures {
  const glow = canvasTexture(
    64,
    64,
    (g, s) => {
      const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      r.addColorStop(0, 'rgba(255,255,255,1)');
      r.addColorStop(0.35, 'rgba(255,255,255,0.45)');
      r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, s, s);
    },
    maxAnisotropy,
    true,
  );
  // Soft, horizontally tileable mist band.
  const mist = canvasTexture(
    512,
    64,
    (g, w, h) => {
      const img = g.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const v = Math.sin((y / h) * Math.PI);
          const n = 0.55 + 0.25 * Math.sin(((2 * Math.PI * x) / w) * 3 + 1.3) + 0.2 * Math.sin(((2 * Math.PI * x) / w) * 7 + y * 0.08);
          const i = (y * w + x) * 4;
          img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
          img.data[i + 3] = Math.max(0, Math.min(255, v * v * n * 255));
        }
      }
      g.putImageData(img, 0, 0);
    },
    maxAnisotropy,
    true,
  );
  mist.wrapT = ClampToEdgeWrapping;
  const water = canvasTexture(
    256,
    256,
    (g, s) => {
      const waves = [
        [3, 1, 0.5, 0],
        [1, 4, 0.35, 1.3],
        [5, -2, 0.25, 2.1],
        [-2, 7, 0.18, 0.7],
        [8, 3, 0.12, 4.0],
      ] as const;
      const height = (x: number, y: number): number => waves.reduce((sum, [kx, ky, a, p]) => sum + a * Math.sin((2 * Math.PI * (kx * x + ky * y)) / s + p), 0);
      const img = g.createImageData(s, s);
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const dx = height(x + 1, y) - height(x - 1, y);
          const dy = height(x, y + 1) - height(x, y - 1);
          const l = Math.hypot(dx, dy, 1);
          const i = (y * s + x) * 4;
          img.data[i] = ((-dx / l) * 0.5 + 0.5) * 255;
          img.data[i + 1] = ((-dy / l) * 0.5 + 0.5) * 255;
          img.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
          img.data[i + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
    },
    maxAnisotropy,
    false,
  );
  return { glow, mist, water };
}
