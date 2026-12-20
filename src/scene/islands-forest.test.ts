import { InstancedMesh, Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ISLANDS } from './constants';
import { createForest } from './forest';
import { createIslands, islandHeight } from './islands';
import { seededRandom } from './noise';
import { countTriangles, findNonFinite } from './stats';

describe('islands', () => {
  it('rise above the sea inside their ellipse and sink to -0.4 outside', () => {
    ISLANDS.forEach((s, i) => {
      expect(islandHeight(i, s.cx, s.cz)).toBeGreaterThan(0.5);
      expect(islandHeight(i, s.cx + s.rx * 1.1, s.cz)).toBe(-0.4);
      expect(islandHeight(i, s.cx, s.cz - s.rz * 1.1)).toBe(-0.4);
    });
    expect(islandHeight(0, -40, -42)).toBe(islandHeight(0, -40, -42));
  });

  it('builds one terrain per island with finite vertices and more detail in high quality', () => {
    const high = createIslands(true);
    const low = createIslands(false);
    expect(high.meshes).toHaveLength(ISLANDS.length);
    expect(findNonFinite(high.meshes)).toEqual([]);
    expect(countTriangles(high.meshes)).toBeGreaterThan(countTriangles(low.meshes));
    expect(high.meshes[0]?.geometry.hasAttribute('color')).toBe(true);
  });
});

describe('forest', () => {
  const m = new Matrix4();
  const p = new Vector3();

  it('plants the four native species on the near islands only', () => {
    const forest = createForest(seededRandom(21), true);
    expect(forest.meshes).toHaveLength(8);
    expect(forest.meshes.every((mesh) => mesh instanceof InstancedMesh)).toBe(true);
    const leaves = forest.meshes.filter((_, i) => i % 2 === 0);
    expect(leaves.reduce((n, mesh) => n + mesh.count, 0)).toBe(forest.treeCount);
    expect(forest.treeCount).toBeGreaterThan(380);
    expect(forest.treeCount).toBeLessThanOrEqual(420);
    const near = ISLANDS.filter((i) => !i.far);
    for (const mesh of leaves) {
      for (let k = 0; k < mesh.count; k++) {
        mesh.getMatrixAt(k, m);
        p.setFromMatrixPosition(m);
        expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
        expect(p.y).toBeGreaterThan(0.1);
        expect(near.some((s) => ((p.x - s.cx) / s.rx) ** 2 + ((p.z - s.cz) / s.rz) ** 2 <= 0.85 ** 2 + 1e-9)).toBe(true);
      }
    }
  });

  it('plants fewer trees in low quality and is repeatable', () => {
    const low = createForest(seededRandom(21), false);
    expect(low.treeCount).toBeLessThanOrEqual(200);
    expect(low.treeCount).toBeGreaterThan(180);
    const again = createForest(seededRandom(21), false);
    expect(again.treeCount).toBe(low.treeCount);
    expect(countTriangles(low.meshes)).toBeGreaterThan(0);
  });
});
