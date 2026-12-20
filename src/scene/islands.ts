import { BufferAttribute, Color, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { ISLANDS } from './constants';
import { valueNoise } from './noise';

const fbmIsland = valueNoise(3);

/** Node names of the Blender brief (§3.2); the second island on each side is numbered 2. */
const ISLAND_NAMES = ['Isla_Near_L', 'Isla_Near_L2', 'Isla_Near_R', 'Isla_Near_R2', 'Isla_Far_1', 'Isla_Far_2'] as const;

/** Terrain height of island `i` at (x, z); -0.4 (below the sea) outside its ellipse. */
export function islandHeight(i: number, x: number, z: number): number {
  const s = ISLANDS[i];
  if (!s) return -0.4;
  const q = ((x - s.cx) / s.rx) ** 2 + ((z - s.cz) / s.rz) ** 2;
  if (q >= 1) return -0.4;
  return -0.4 + (s.h + 0.4) * Math.pow(1 - q, 0.65) * (0.75 + 0.5 * fbmIsland(x * 0.15 + i * 7, z * 0.15));
}

export type Islands = { meshes: Mesh[]; material: MeshStandardMaterial };

/** Forested islands: coloured terrain (sand at the shore, dark green inland, near-black far ridges). */
export function createIslands(high: boolean): Islands {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true, envMapIntensity: 0.2 });
  const meshes = ISLANDS.map((s, i) => {
    const g = new PlaneGeometry(s.rx * 2, s.rz * 2, Math.round(s.rx * (high ? 2.2 : 1.2)), Math.round(s.rz * (high ? 2.6 : 1.4)));
    g.rotateX(-Math.PI / 2);
    g.translate(s.cx, 0, s.cz);
    const p = g.getAttribute('position');
    const colors = new Float32Array(p.count * 3);
    const c = new Color();
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k);
      const z = p.getZ(k);
      const y = islandHeight(i, x, z);
      p.setY(k, y);
      const n = fbmIsland(x * 0.3 + 5, z * 0.3, 3);
      if (s.far) c.setRGB(0.1, 0.16, 0.15, SRGBColorSpace);
      else if (y < 0.12) c.setRGB(0.5 + 0.06 * n, 0.45 + 0.05 * n, 0.36, SRGBColorSpace);
      else c.setRGB(0.16 + 0.08 * n, 0.3 + 0.08 * n, 0.15, SRGBColorSpace);
      colors.set([c.r, c.g, c.b], k * 3);
    }
    g.setAttribute('color', new BufferAttribute(colors, 3));
    g.computeVertexNormals();
    const mesh = new Mesh(g, material);
    mesh.name = ISLAND_NAMES[i] ?? `Isla_${i}`;
    mesh.receiveShadow = true;
    return mesh;
  });
  return { meshes, material };
}
