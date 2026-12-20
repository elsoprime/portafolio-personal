import type { BufferGeometry, InstancedMesh, Material, Mesh, Object3D } from 'three';

/** Scene statistics used by the tests and by the performance budget (triangles, finite numbers). */

type AnyMesh = Mesh<BufferGeometry, Material | Material[]>;

export const isMesh = (o: Object3D): o is AnyMesh => 'isMesh' in o && o.isMesh === true;
export const isInstancedMesh = (o: Object3D): o is InstancedMesh => 'isInstancedMesh' in o && o.isInstancedMesh === true;

const toList = (root: Object3D | readonly Object3D[]): readonly Object3D[] => ('isObject3D' in root ? [root] : root);

function eachObject(root: Object3D | readonly Object3D[], visit: (o: Object3D) => void): void {
  for (const r of toList(root)) r.traverse(visit);
}

/** Triangles drawn per frame by the meshes under `root` (instances counted; sprites and lines ignored). */
export function countTriangles(root: Object3D | readonly Object3D[]): number {
  let total = 0;
  eachObject(root, (o) => {
    if (!isMesh(o) || !o.visible) return;
    const g = o.geometry;
    const perInstance = (g.getIndex()?.count ?? g.getAttribute('position').count) / 3;
    total += perInstance * (isInstancedMesh(o) ? o.count : 1);
  });
  return total;
}

const finite = (values: ArrayLike<number>): boolean => {
  for (let i = 0; i < values.length; i++) if (!Number.isFinite(values[i])) return false;
  return true;
};

/** Names of the objects whose matrices, instance matrices or vertex positions contain NaN or Infinity. */
export function findNonFinite(root: Object3D | readonly Object3D[]): string[] {
  const bad: string[] = [];
  for (const r of toList(root)) r.updateMatrixWorld(true);
  eachObject(root, (o) => {
    let ok = finite(o.matrix.elements) && finite(o.matrixWorld.elements);
    if (isMesh(o)) {
      ok = ok && finite(o.geometry.getAttribute('position').array);
      if (isInstancedMesh(o)) ok = ok && finite(o.instanceMatrix.array);
    }
    if (!ok) bad.push(o.name || o.type);
  });
  return bad;
}
