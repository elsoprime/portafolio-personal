import { BufferGeometry, ConeGeometry, CylinderGeometry, Euler, IcosahedronGeometry, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { merge } from './batch';
import { srgb } from './colors';
import { ISLANDS } from './constants';
import { islandHeight } from './islands';
import { flat } from './materials';
import type { Rgb } from './math';

/** Native forest on the near islands (instanced, low poly): coigüe, arrayán, canelo, ciprés. */

type Species = { weight: number; trunk: Rgb; leaf: Rgb; trunkH: number; geometry: () => BufferGeometry };

const SPECIES = [
  {
    weight: 0.4,
    trunk: [0.36, 0.28, 0.22],
    leaf: [0.14, 0.3, 0.16],
    trunkH: 1.0,
    geometry: () =>
      merge([
        new IcosahedronGeometry(0.62, 0).scale(1.3, 0.42, 1.3).translate(0, 1.15, 0),
        new IcosahedronGeometry(0.5, 0).scale(1.2, 0.42, 1.2).translate(0.12, 1.62, 0.05),
        new IcosahedronGeometry(0.36, 0).scale(1.1, 0.45, 1.1).translate(-0.08, 2.02, 0),
      ]),
  },
  {
    weight: 0.25,
    trunk: [0.72, 0.4, 0.2],
    leaf: [0.2, 0.36, 0.17],
    trunkH: 0.8,
    geometry: () => merge([new IcosahedronGeometry(0.55, 1).scale(1, 0.85, 1).translate(0, 1.15, 0), new IcosahedronGeometry(0.38, 0).translate(0.35, 1.0, 0.1)]),
  },
  {
    weight: 0.2,
    trunk: [0.5, 0.45, 0.38],
    leaf: [0.3, 0.46, 0.24],
    trunkH: 0.9,
    geometry: () => merge([new IcosahedronGeometry(0.45, 0).scale(0.75, 1.5, 0.75).translate(0, 1.5, 0)]),
  },
  {
    weight: 0.15,
    trunk: [0.3, 0.22, 0.17],
    leaf: [0.1, 0.22, 0.15],
    trunkH: 0.6,
    geometry: () => merge([new ConeGeometry(0.38, 1.6, 6).translate(0, 1.3, 0), new ConeGeometry(0.26, 0.9, 6).translate(0, 2.0, 0)]),
  },
] as const satisfies readonly Species[];

export type Forest = {
  /** Leaves then trunk, per species. */
  meshes: InstancedMesh[];
  treeCount: number;
};

export function createForest(rnd: () => number, high: boolean): Forest {
  const nearIslands = ISLANDS.flatMap((s, i) => (s.far ? [] : [i]));
  const treeTotal = high ? 420 : 200;
  const matrix = new Matrix4();
  const quaternion = new Quaternion();
  const euler = new Euler();
  const meshes: InstancedMesh[] = [];
  let treeCount = 0;
  for (const sp of SPECIES) {
    const spots: [number, number, number, number][] = [];
    const want = Math.round(treeTotal * sp.weight);
    for (let tries = 0; spots.length < want && tries < want * 20; tries++) {
      const i = nearIslands[Math.floor(rnd() * nearIslands.length)] ?? 0;
      const s = ISLANDS[i];
      if (!s) continue;
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * 0.85;
      const x = s.cx + Math.cos(a) * r * s.rx;
      const z = s.cz + Math.sin(a) * r * s.rz;
      const y = islandHeight(i, x, z);
      if (y > 0.25) spots.push([x, y, z, (0.75 + rnd() * 0.45) * (s.cz < -50 ? 1.25 : 1)]);
    }
    const leaf = new InstancedMesh(sp.geometry(), flat([1, 1, 1]), spots.length);
    const trunk = new InstancedMesh(new CylinderGeometry(0.05, 0.08, sp.trunkH, 5).translate(0, sp.trunkH / 2, 0), flat(sp.trunk), spots.length);
    leaf.name = 'Tree_Leaves';
    trunk.name = 'Tree_Trunks';
    spots.forEach(([x, y, z, s], k) => {
      const ry = rnd() * 6.28;
      const rz = (rnd() - 0.5) * 0.08;
      const sy = s * (0.9 + rnd() * 0.3);
      matrix.compose(new Vector3(x, y - 0.05, z), quaternion.setFromEuler(euler.set(0, ry, rz)), new Vector3(s, sy, s));
      leaf.setMatrixAt(k, matrix);
      trunk.setMatrixAt(k, matrix);
      const t = rnd();
      leaf.setColorAt(k, srgb([sp.leaf[0] * (0.8 + 0.4 * t), sp.leaf[1] * (0.85 + 0.3 * t), sp.leaf[2] * (0.85 + 0.3 * t)]));
    });
    for (const m of [leaf, trunk]) {
      m.castShadow = false;
      m.receiveShadow = true;
      meshes.push(m);
    }
    treeCount += spots.length;
  }
  return { meshes, treeCount };
}
