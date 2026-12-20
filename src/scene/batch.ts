import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  Euler,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Vec3 } from './math';

/** Static geometry is merged per material to keep draw calls low. */

export const nonIndexed = (g: BufferGeometry): BufferGeometry => {
  if (!g.index) return g;
  const flatGeometry = g.toNonIndexed();
  g.dispose();
  return flatGeometry;
};

/** Merges non-indexed geometries that share attributes (position, normal, uv) and frees the inputs. */
export function merge(list: readonly BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(list.map(nonIndexed));
  if (!merged) throw new Error('Geometries could not be merged: attribute mismatch');
  merged.computeBoundingSphere();
  return merged;
}

export const placement = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): Matrix4 =>
  new Matrix4().makeRotationFromEuler(new Euler(rx, ry, rz)).setPosition(x, y, z);

export class Batcher {
  private readonly parts = new Map<Material, BufferGeometry[]>();

  add(geometry: BufferGeometry, material: Material, matrix?: Matrix4): void {
    const g = nonIndexed(geometry);
    if (matrix) g.applyMatrix4(matrix);
    const list = this.parts.get(material);
    if (list) list.push(g);
    else this.parts.set(material, [g]);
  }

  box(w: number, h: number, d: number, x: number, y: number, z: number, material: Material, rot: Vec3 = [0, 0, 0]): void {
    this.add(new BoxGeometry(w, h, d), material, placement(x, y, z, rot[0], rot[1], rot[2]));
  }

  /** A square-section beam between two points. */
  beam(a: Vec3, b: Vec3, t: number, material: Material): void {
    const pa = new Vector3(...a);
    const pb = new Vector3(...b);
    const dir = pb.clone().sub(pa);
    const len = dir.length();
    const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize());
    this.add(new BoxGeometry(t, len, t), material, new Matrix4().compose(pa.add(pb).multiplyScalar(0.5), q, new Vector3(1, 1, 1)));
  }

  /** A hexagonal post standing between `y0` and `y1`. */
  post(x: number, z: number, y0: number, y1: number, r: number, material: Material): void {
    this.add(new CylinderGeometry(r, r * 1.1, y1 - y0, 6), material, placement(x, (y0 + y1) / 2, z));
  }

  /** Adds one merged mesh per material to `parent`, named after `nameOf`; empties the batch. */
  flush(parent: Object3D, nameOf: (material: Material) => string = (m) => m.name || 'Part'): Map<Material, Mesh> {
    const meshes = new Map<Material, Mesh>();
    for (const [material, list] of this.parts) {
      const mesh = new Mesh(merge(list), material);
      mesh.name = nameOf(material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      meshes.set(material, mesh);
    }
    this.parts.clear();
    return meshes;
  }
}
