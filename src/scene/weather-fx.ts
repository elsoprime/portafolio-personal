import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  type Texture,
} from 'three';
import { setSrgb } from './colors';
import type { Look } from './look';

/**
 * Weather effects of the six states: rain (line segments falling in a vertex shader), mist bands
 * drifting over the islands, and the wind's effect on the clouds. Wind also roughens the water
 * (`applyWater`) and leans the chimney smoke (`life`).
 */

const RAIN_COUNT = 1400;
const RAIN_COUNT_LOW = 500;

export type RainUniforms = { uTime: { value: number }; uColor: { value: Color }; uAlpha: { value: number } };
export type Rain = { points: LineSegments; material: ShaderMaterial; uniforms: RainUniforms };

export type MistPlane = {
  mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  texture: Texture;
  /** Opacity at mist amount 1. */
  base: number;
  /** Texture scroll per second. */
  speed: number;
};
export type Mist = { planes: MistPlane[] };

/** Cloud time advances faster with the wind (0 = 0.5x, 1 = 3x). */
export const skyTimeStep = (dt: number, wind: number): number => dt * (0.5 + wind * 2.5);

function createRain(rnd: () => number): Rain {
  const drop = new Float32Array(RAIN_COUNT * 6);
  const end = new Float32Array(RAIN_COUNT * 2);
  for (let i = 0; i < RAIN_COUNT; i++) {
    const x = -12 + rnd() * 24;
    const y = rnd() * 9.5;
    const z = -4 + rnd() * 16;
    drop.set([x, y, z, x, y, z], i * 6);
    end.set([0, 1], i * 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(drop, 3));
  geometry.setAttribute('aEnd', new BufferAttribute(end, 1));
  const uniforms: RainUniforms = { uTime: { value: 0 }, uColor: { value: new Color(0.8, 0.85, 0.92) }, uAlpha: { value: 0 } };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute float aEnd;
      uniform float uTime;
      void main() {
        float y = mod(position.y - uTime * 7.5, 9.5) - 0.5;
        vec3 p = vec3(position.x + y * 0.06, y + aEnd * 0.38, position.z);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uAlpha;
      void main() {
        gl_FragColor = vec4(uColor, uAlpha);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
  });
  const points = new LineSegments(geometry, material);
  points.name = 'Rain';
  points.frustumCulled = false;
  points.visible = false;
  return { points, material, uniforms };
}

/** Mist drifting over the islands: three bands at different depths. */
function createMist(texture: Texture): { mist: Mist; group: Group } {
  const group = new Group();
  group.name = 'Mist';
  const planes = (
    [
      [-40, 0.9, 0.3],
      [-60, 1.6, 0.34],
      [-110, 2.6, 0.4],
    ] as const
  ).map(([z, y, base], i): MistPlane => {
    const map = texture.clone();
    map.needsUpdate = true;
    map.repeat.set(2 + i * 0.5, 1);
    const material = new MeshBasicMaterial({ map, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
    const mesh = new Mesh(new PlaneGeometry(260, 3 + i * 1.2), material);
    mesh.position.set(0, y, z);
    mesh.renderOrder = 2;
    group.add(mesh);
    return { mesh, texture: map, base, speed: 0.003 + i * 0.002 };
  });
  return { mist: { planes }, group };
}

export type WeatherFx = {
  group: Group;
  rain: Rain;
  mist: Mist;
  /** Rain colour and alpha, mist colour and amount, from the look. */
  applyLook(look: Look): void;
  /** Current rain amount 0..1 (eases towards the weather's target); shows or hides the rain. */
  setRain(rainMix: number): void;
  setQuality(high: boolean): void;
  /** `time` scrolls the mist, `rainTime` falls the drops (it only runs while it rains). */
  tick(time: number, rainTime: number): void;
};

export function createWeatherFx(rnd: () => number, mistTexture: Texture): WeatherFx {
  const group = new Group();
  group.name = 'WeatherFx';
  const rain = createRain(rnd);
  const { mist, group: mistGroup } = createMist(mistTexture);
  group.add(rain.points, mistGroup);
  let rainAlpha = 0.3;
  let mistAmount = 0.4;
  let rainMix = 0;
  return {
    group,
    rain,
    mist,
    applyLook(look) {
      setSrgb(rain.uniforms.uColor.value, look.rainColor);
      rainAlpha = look.rainAlpha;
      mistAmount = look.mist;
      for (const p of mist.planes) setSrgb(p.mesh.material.color, look.fog);
      rain.uniforms.uAlpha.value = rainAlpha * rainMix;
    },
    setRain(mix) {
      rainMix = mix;
      rain.points.visible = mix > 0.01;
      rain.uniforms.uAlpha.value = rainAlpha * mix;
    },
    setQuality(high) {
      rain.points.geometry.setDrawRange(0, (high ? RAIN_COUNT : RAIN_COUNT_LOW) * 2);
    },
    tick(time, rainTime) {
      rain.uniforms.uTime.value = rainTime;
      for (const p of mist.planes) {
        p.texture.offset.x = time * p.speed;
        p.mesh.material.opacity = mistAmount * p.base;
      }
    },
  };
}
