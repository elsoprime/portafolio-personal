import { Color, Vector3, type IUniform, type ShaderMaterial } from 'three';

/**
 * Typed access to the uniforms of materials made by three.js addons, whose `uniforms` are `any`.
 * Every getter checks the runtime type once, so callers never touch an `any` value.
 */

function uniformOf(material: ShaderMaterial, name: string): IUniform<unknown> {
  const uniform: IUniform<unknown> | undefined = material.uniforms[name];
  if (!uniform) throw new Error(`Shader uniform "${name}" not found`);
  return uniform;
}

export function colorUniform(material: ShaderMaterial, name: string): Color {
  const value = uniformOf(material, name).value;
  if (!(value instanceof Color)) throw new Error(`Shader uniform "${name}" is not a colour`);
  return value;
}

export function vector3Uniform(material: ShaderMaterial, name: string): Vector3 {
  const value = uniformOf(material, name).value;
  if (!(value instanceof Vector3)) throw new Error(`Shader uniform "${name}" is not a Vector3`);
  return value;
}

export type NumberUniform = { value: number };

/** Read/write view of a numeric uniform. */
export function numberUniform(material: ShaderMaterial, name: string): NumberUniform {
  const uniform = uniformOf(material, name);
  if (typeof uniform.value !== 'number') throw new Error(`Shader uniform "${name}" is not a number`);
  return {
    get value(): number {
      return typeof uniform.value === 'number' ? uniform.value : 0;
    },
    set value(next: number) {
      uniform.value = next;
    },
  };
}
