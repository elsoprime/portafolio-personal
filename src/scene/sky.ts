import { BackSide, Color, Mesh, Scene, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { setSrgb } from './colors';
import type { Look } from './look';
import { MOON_DIRECTION, sunDirection } from './sun-moon';

/** Sky dome: gradient, limb-darkened sun, real-phase moon, drifting clouds and twinkling stars, dithered. */

const FRAGMENT = /* glsl */ `
      uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHorizon; uniform vec3 uLow;
      uniform vec3 uSunDir; uniform vec3 uSunColor; uniform float uSunAmt;
      uniform vec3 uMoonDir; uniform float uMoonAmt; uniform float uMoonPhase; uniform float uStars;
      uniform vec3 uCloud; uniform float uCloudAmt; uniform float uTime;
      varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm(vec2 p) { float v = 0.0; float a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(uLow, uHorizon, smoothstep(-0.04, 0.012, h));
        col = mix(col, uMid, smoothstep(0.012, 0.09, h));
        col = mix(col, uTop, smoothstep(0.09, 0.32, h));

        vec3 sd = normalize(uSunDir);
        float cosT = dot(d, sd);
        vec3 md3 = normalize(uMoonDir);
        float md = dot(d, md3);
        float phaseLight = 0.5 - 0.5 * cos(uMoonPhase * 6.2831853);

        // Clouds: two drifting layers, slowly evolving through domain warping, with lit edges.
        float c = 0.0;
        if (h > -0.02) {
          vec2 base = d.xz / (h + 0.1);
          vec2 uv1 = base * vec2(0.32, 1.5) + vec2(uTime * 0.012, 0.0);
          vec2 warp = vec2(fbm(uv1 * 0.7 + uTime * 0.01), fbm(uv1 * 0.7 + 5.2 - uTime * 0.008));
          float n1 = fbm(uv1 * 1.4 + warp * 0.8);
          float n2 = fbm(base * vec2(0.5, 2.2) * 2.1 + vec2(uTime * 0.05, uTime * 0.008) + 3.7);
          float band = smoothstep(-0.005, 0.05, h) * (1.0 - smoothstep(0.4, 0.8, h));
          c = max(smoothstep(0.55 - uCloudAmt * 0.25, 0.86, n1), smoothstep(0.62 - uCloudAmt * 0.2, 0.9, n2) * 0.6) * band;
          float edge = c * (1.0 - c) * 4.0;
          vec3 cc = mix(uCloud, uSunColor * 1.3, pow(max(cosT, 0.0), 5.0) * 0.7 * uSunAmt);
          cc += uSunColor * edge * pow(max(cosT, 0.0), 3.0) * 0.7 * uSunAmt;
          cc += vec3(0.6, 0.66, 0.82) * edge * pow(max(md, 0.0), 6.0) * 0.5 * uMoonAmt * phaseLight;
          col = mix(col, cc, c * 0.88);
        }

        // Sun: limb-darkened disc, flattened and reddened near the horizon, with a forward-scattering (Mie) halo.
        vec3 right = normalize(cross(sd, vec3(0.0, 1.0, 0.0)));
        vec3 upv = cross(right, sd);
        vec3 dv = d - sd;
        float squash = mix(1.35, 1.0, smoothstep(0.0, 0.12, sd.y));
        float r = length(vec2(dot(dv, right), dot(dv, upv) * squash)) / 0.0135;
        float disc = 1.0 - smoothstep(0.9, 1.0, r);
        float limb = 0.55 + 0.45 * sqrt(max(1.0 - r * r, 0.0));
        float g = 0.76;
        float hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cosT, 1.5);
        vec3 sunCore = mix(uSunColor * vec3(1.0, 0.78, 0.6), vec3(1.0, 0.97, 0.9), smoothstep(0.03, 0.35, sd.y));
        col += uSunAmt * ((sunCore * disc * limb * 7.0) * (1.0 - c * 0.85) + uSunColor * (hg * 0.022 + pow(max(cosT, 0.0), 10.0) * 0.14));

        // Stars that twinkle, hidden by clouds.
        if (uStars > 0.01 && h > 0.0) {
          vec2 gs = floor(d.xz / (h + 0.35) * 240.0);
          float s = step(0.9972, hash(gs));
          float tw = 0.55 + 0.45 * sin(uTime * (1.5 + 3.0 * hash(gs + 3.0)) + hash(gs) * 6.28);
          col += vec3(s * (0.5 + 0.5 * hash(gs + 7.0)) * tw) * uStars * smoothstep(0.0, 0.08, h) * (1.0 - c);
        }

        // Moon: craters and maria, the real phase (southern hemisphere: waxing lit on the left), earthshine.
        vec3 mr = normalize(cross(md3, vec3(0.0, 1.0, 0.0)));
        vec3 mu = cross(mr, md3);
        vec2 mp = vec2(dot(d - md3, mr), dot(d - md3, mu)) / 0.022;
        float mrr = dot(mp, mp);
        if (mrr < 1.0 && uMoonAmt > 0.001 && md > 0.0) {
          vec3 n = vec3(mp, sqrt(1.0 - mrr));
          float a = uMoonPhase * 6.2831853;
          vec3 L = normalize(vec3(-sin(a), 0.0, -cos(a)));
          float lit = smoothstep(-0.04, 0.1, dot(n, L));
          float maria = smoothstep(0.45, 0.7, fbm(mp * 2.3 + 4.0));
          float craters = fbm(mp * 9.0 + 11.0);
          vec3 albedo = vec3(0.95, 0.93, 0.87) * (1.0 - maria * 0.32) * (0.8 + 0.26 * craters);
          vec3 moonCol = albedo * (lit * 0.95 * (0.75 + 0.25 * n.z) + 0.05);
          float edge = smoothstep(1.0, 0.95, sqrt(mrr));
          col = mix(col, moonCol, edge * uMoonAmt * (1.0 - c * 0.75));
        }
        col += vec3(0.45, 0.5, 0.65) * pow(max(md, 0.0), 90.0) * 0.4 * uMoonAmt * phaseLight * (1.0 - c * 0.6);

        col += (hash(gl_FragCoord.xy) - 0.5) / 160.0;
        gl_FragColor = vec4(max(col, 0.0), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`;

const VERTEX = /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`;

export type SkyUniforms = {
  uTop: { value: Color };
  uMid: { value: Color };
  uHorizon: { value: Color };
  uLow: { value: Color };
  uSunDir: { value: Vector3 };
  uSunColor: { value: Color };
  uSunAmt: { value: number };
  uMoonDir: { value: Vector3 };
  uMoonAmt: { value: number };
  uMoonPhase: { value: number };
  uStars: { value: number };
  uCloud: { value: Color };
  uCloudAmt: { value: number };
  uTime: { value: number };
};

export type Sky = {
  mesh: Mesh;
  material: ShaderMaterial;
  geometry: SphereGeometry;
  uniforms: SkyUniforms;
  /** Scene with only the dome; the engine turns it into the PMREM environment map. */
  envScene: Scene;
};

/** `moonPhase`: 0 = new moon, 0.5 = full (see `moonPhase` in `src/lib/ancud-time.ts`). */
export function createSky({ moonPhase }: { moonPhase: number }): Sky {
  const uniforms: SkyUniforms = {
    uTop: { value: new Color() },
    uMid: { value: new Color() },
    uHorizon: { value: new Color() },
    uLow: { value: new Color() },
    uSunDir: { value: new Vector3(0.06, 0.05, -1).normalize() },
    uSunColor: { value: new Color(1, 0.8, 0.5) },
    uSunAmt: { value: 1 },
    uMoonDir: { value: MOON_DIRECTION.clone() },
    uMoonAmt: { value: 0 },
    uMoonPhase: { value: moonPhase },
    uStars: { value: 0 },
    uCloud: { value: new Color(0.5, 0.5, 0.55) },
    uCloudAmt: { value: 0.4 },
    uTime: { value: 0 },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: BackSide,
    depthWrite: false,
    fog: false,
  });
  const geometry = new SphereGeometry(300, 48, 24);
  const mesh = new Mesh(geometry, material);
  mesh.name = 'Sky';
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  const envScene = new Scene();
  envScene.add(new Mesh(geometry, material));
  return { mesh, material, geometry, uniforms, envScene };
}

export function applySky(sky: Sky, look: Look): void {
  const u = sky.uniforms;
  setSrgb(u.uTop.value, look.sky[0]);
  setSrgb(u.uMid.value, look.sky[1]);
  setSrgb(u.uHorizon.value, look.sky[2]);
  setSrgb(u.uLow.value, look.sky[3]);
  u.uSunDir.value.copy(sunDirection(look));
  setSrgb(u.uSunColor.value, look.sunColor);
  u.uSunAmt.value = look.sunAmt;
  u.uMoonAmt.value = look.moonAmt;
  u.uStars.value = look.stars;
  setSrgb(u.uCloud.value, look.cloud);
  u.uCloudAmt.value = look.cloudAmt;
}
