import { BufferGeometry, Material, ShaderMaterial, Texture, type Object3D } from 'three';
import { isInstancedMesh } from './stats';

const isMaterial = (value: unknown): value is Material => value instanceof Material;

/** Everything that holds GPU memory under the given roots: geometries, materials and the textures they use. */
export type Disposable = BufferGeometry | Material | Texture;

export function collectDisposables(...roots: Object3D[]): Set<Disposable> {
  const found = new Set<Disposable>();
  const addTexturesOf = (material: Material): void => {
    const own: unknown[] = Object.values(material);
    for (const value of own) if (value instanceof Texture) found.add(value);
    if (material instanceof ShaderMaterial) {
      for (const uniform of Object.values(material.uniforms)) {
        const value: unknown = uniform.value;
        if (value instanceof Texture) found.add(value);
      }
    }
  };
  for (const root of roots) {
    root.traverse((o) => {
      // Sprites share one static quad, which is not ours to free.
      const geometry: unknown = 'geometry' in o && !('isSprite' in o) ? o.geometry : undefined;
      if (geometry instanceof BufferGeometry) found.add(geometry);
      const material: unknown = 'material' in o ? o.material : undefined;
      const list: unknown[] = Array.isArray(material) ? material : [material];
      for (const m of list) {
        if (isMaterial(m)) {
          found.add(m);
          addTexturesOf(m);
        }
      }
    });
  }
  return found;
}

/** Frees the GPU resources of everything under the roots (safe to call twice). */
export function disposeObjects(...roots: Object3D[]): void {
  for (const d of collectDisposables(...roots)) d.dispose();
  for (const root of roots) {
    root.traverse((o) => {
      if (isInstancedMesh(o)) o.dispose();
    });
  }
}
