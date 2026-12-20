import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, ShaderMaterial } from 'three';
import { TAN } from './constants';
import { setSrgb } from './colors';
import type { Look } from './look';
import { clamp01, lerpRgb, smoothstep, type Rgb, type Vec3 } from './math';
import { valueNoise } from './noise';

/**
 * Cordillera: two far ridges and a snow-capped volcano, procedural, no textures. It is lit and hazed
 * by the time-of-day look, so it takes the same fog and sky colours as the rest of the scene.
 * Everything stands behind the far islands (z < -160).
 */

const CZ = -178; // near ridge
const VZ = -200; // volcano
const BZ = -240; // back ridge
const VH = 40; // volcano height
const VR = 52; // volcano radius

type MeshData = { position: number[]; snow: number[]; far: number[]; index: number[] };

const VERTEX = /* glsl */ `
        attribute float aSnow; attribute float aFar;
        varying vec3 vW; varying float vY; varying float vSnow; varying float vFar;
        void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; vY = position.y; vSnow = aSnow; vFar = aFar; gl_Position = projectionMatrix * viewMatrix * wp; }`;

const FRAGMENT = /* glsl */ `
        uniform vec3 uRock; uniform vec3 uSnow; uniform vec3 uHaze; uniform float uHazeAmt; uniform float uSnowAmt;
        varying vec3 vW; varying float vY; varying float vSnow; varying float vFar;
        void main() {
          // Flat per-face normal; always up-facing so the mirror camera (which sees the range from below) shades it the same.
          vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
          if (n.y < 0.0) n = -n;
          float ndl = clamp(dot(n, normalize(vec3(-0.55, 0.6, 0.55))), 0.0, 1.0);
          vec3 rock = uRock * (0.55 + 0.75 * ndl);
          float snow = smoothstep(vSnow, vSnow + 2.5, vY) * smoothstep(0.3, 0.62, n.y) * uSnowAmt;
          vec3 col = mix(rock, uSnow * (0.72 + 0.36 * ndl), snow);
          // Aerial perspective: base haze, more for the farther layer, plus valley mist near the water.
          float valley = (1.0 - smoothstep(0.0, 9.0, vY)) * 0.55;
          float h = clamp(uHazeAmt + (1.0 - uHazeAmt) * (vFar * 0.5 + valley), 0.0, 1.0);
          col = mix(col, uHaze, h * mix(1.0, 0.72, snow));
          gl_FragColor = vec4(min(col, vec3(0.85)), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`;

export type CordilleraUniforms = {
  uRock: { value: Color };
  uSnow: { value: Color };
  uHaze: { value: Color };
  uHazeAmt: { value: number };
  uSnowAmt: { value: number };
};

export type Cordillera = {
  group: Group;
  near: Mesh;
  back: Mesh;
  volcano: Mesh;
  uniforms: CordilleraUniforms;
  material: ShaderMaterial;
  height: number;
  triangles: number;
  /** The volcano sits clearly to one side so the centred sun and moon stay visible; narrow views pull it in and shrink it. */
  place(aspect: number): void;
  /** World position of the volcano's summit. */
  peak(): Vec3;
  update(look: Look): void;
};

export function createCordillera(high: boolean): Cordillera {
  const fbm = valueNoise(11);

  // A ridge curtain: columns along x, rows across depth; the crest line is noise, depth rows give relief.
  const ridge = (zc: number, depth: number, cols: number, rows: number, base: number, amp: number, snowBase: number, far: number, off: number): MeshData => {
    const d: MeshData = { position: [], snow: [], far: [], index: [] };
    const X0 = -240;
    const X1 = 240;
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const u = j / rows;
        const x = X0 + ((X1 - X0) * i) / cols;
        const n = fbm(x * 0.017 + off, 3.1 + off, 3);
        const m = fbm(x * 0.05 + off * 2, 7.7, 2);
        const crest = base + amp * (Math.pow(n, 1.6) * 1.55 + 0.4 * (1 - Math.abs(2 * m - 1)) * n);
        const prof = Math.pow(Math.sin(Math.PI * u), 0.85) * (0.85 + 0.3 * fbm(x * 0.06 + off, u * 4 + off, 2));
        d.position.push(x, -1 + (crest + 1) * prof, zc + (u - 0.5) * depth);
        d.snow.push(snowBase + 5 * fbm(x * 0.09 + off, 1.7, 2));
        d.far.push(far);
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = j * (cols + 1) + i;
        const c = a + cols + 1;
        d.index.push(a, c, a + 1, a + 1, c, c + 1);
      }
    }
    return d;
  };

  // The volcano: a revolved concave profile with a rim, gullies (angle noise) and an uneven snow line.
  const volcano = (rings: number, segs: number): MeshData => {
    const d: MeshData = { position: [], snow: [], far: [], index: [] };
    for (let k = 0; k <= rings; k++) {
      const t = k / rings;
      for (let q = 0; q <= segs; q++) {
        const a = ((q % segs) / segs) * Math.PI * 2;
        const nx = Math.cos(a);
        const nz = Math.sin(a);
        const gully = fbm(nx * 2.6 + 9, nz * 2.6 + 9, 2);
        const rough = fbm(nx * 3 + 3, nz * 3 + t * 5, 3);
        const spur = fbm(nx * 1.8 + 21, nz * 1.8 + 4, 2);
        const r = VR * (0.045 + 0.955 * t) * (1 + 0.2 * (gully - 0.5) * t + 0.42 * (spur - 0.5) * Math.pow(t, 1.4)) * (1 - 0.1 * nx);
        const px = nx * r;
        const shoulder = 0.24 * VH * Math.exp(-(((px + 0.6 * VR) / (0.2 * VR)) ** 2)) * Math.pow(1 - t, 0.7);
        const y = -1 + (VH + 1) * Math.pow(1 - t, 1.5) * (1 + 0.3 * (rough - 0.5) * Math.min(1, t * 2.2)) + shoulder * (t > 0.02 ? 1 : 0);
        d.position.push(px, y, nz * r * 0.55);
        d.snow.push(VH * (0.3 + 0.5 * (gully - 0.5)));
        d.far.push(0.3);
      }
    }
    for (let k = 0; k < rings; k++) {
      for (let q = 0; q < segs; q++) {
        const a = k * (segs + 1) + q;
        const c = a + segs + 1;
        d.index.push(a, a + 1, c, a + 1, c + 1, c);
      }
    }
    return d;
  };

  const geometry = (d: MeshData): BufferGeometry => {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(d.position, 3));
    g.setAttribute('aSnow', new Float32BufferAttribute(d.snow, 1));
    g.setAttribute('aFar', new Float32BufferAttribute(d.far, 1));
    g.setIndex(d.index);
    return g;
  };

  const uniforms: CordilleraUniforms = {
    uRock: { value: new Color(0.1, 0.12, 0.2) },
    uSnow: { value: new Color(0.8, 0.85, 0.95) },
    uHaze: { value: new Color(0.7, 0.8, 0.9) },
    uHazeAmt: { value: 0.6 },
    uSnowAmt: { value: 1 },
  };
  const material = new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: DoubleSide });

  const group = new Group();
  group.name = 'Cordillera';
  const near = new Mesh(geometry(ridge(CZ, 26, high ? 130 : 64, high ? 6 : 3, 6, 20, 14, 0, 1.3)), material);
  near.name = 'Cordillera_Front';
  const back = new Mesh(geometry(ridge(BZ, 24, high ? 100 : 48, high ? 5 : 3, 14, 20, 18, 1, 5.7)), material);
  back.name = 'Cordillera_Back';
  const cone = new Mesh(geometry(volcano(high ? 11 : 6, high ? 44 : 24)), material);
  cone.name = 'Volcano';
  cone.position.set(70, 0, VZ);
  for (const m of [near, back, cone]) {
    m.frustumCulled = false;
    group.add(m);
  }

  const triangles = [near, back, cone].reduce((n, m) => n + (m.geometry.getIndex()?.count ?? 0) / 3, 0);

  return {
    group,
    near,
    back,
    volcano: cone,
    uniforms,
    material,
    height: VH,
    triangles,
    place(aspect) {
      const narrow = aspect < 1.1;
      cone.scale.setScalar(narrow ? 0.75 : 1);
      cone.position.x = 220 * TAN * Math.min(aspect, 1.8) * (narrow ? 0.85 : 0.62);
    },
    peak: () => [cone.position.x, VH * cone.scale.y, cone.position.z],
    update(l) {
      const night = l.stars;
      const lk = Math.min(1, l.lightInt / 2.6);
      const warm = clamp01((0.3 - l.sunElev) / 0.2) * l.sunAmt;
      const wet = smoothstep(0.8, 1.6, l.mist);
      const dim = 0.2 + 0.8 * Math.pow(lk, 0.7);
      const rock = lerpRgb([0.2, 0.27, 0.42], [0.34, 0.24, 0.38], warm);
      setSrgb(uniforms.uRock.value, capped([rock[0] * dim, rock[1] * dim, rock[2] * dim]));
      // Snow: white by day, pink alpenglow at sunset, faint bluish moonlight at night.
      const snowTint = lerpRgb(lerpRgb([0.96, 0.98, 1.0], [1.0, 0.66, 0.7], warm * 0.85), [0.55, 0.66, 0.95], night);
      const level = 0.12 + 0.88 * lk;
      const moon = l.moonAmt * 0.2;
      setSrgb(uniforms.uSnow.value, capped([snowTint[0] * level + 0.5 * moon, snowTint[1] * level + 0.62 * moon, snowTint[2] * level + 0.95 * moon]));
      const v = 0.3 * (1 - warm) * (1 - night) * (1 - wet);
      setSrgb(uniforms.uHaze.value, capped(lerpRgb(lerpRgb(l.fog, [0.64, 0.68, 0.86], v), [0.95, 0.62, 0.66], warm * 0.3 * (1 - wet))));
      const base = 0.5 * (1 - 0.45 * night);
      uniforms.uHazeAmt.value = base + (1 - base) * wet;
      uniforms.uSnowAmt.value = 1 - wet * 0.5;
    },
  };
}

const capped = (c: Rgb): Rgb => [Math.min(c[0], 0.9), Math.min(c[1], 0.9), Math.min(c[2], 0.9)];
