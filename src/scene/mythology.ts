import {
  AdditiveBlending,
  BufferGeometry,
  DoubleSide,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  ShapeGeometry,
  Sprite,
  SpriteMaterial,
  Vector3,
  type Texture,
} from 'three';
import { srgb } from './colors';
import { ISLANDS } from './constants';
import { SILHOUETTES, type SilhouetteName } from '@/lib/myth-paths';
import { islandHeight } from './islands';
import type { Look } from './look';
import { clamp01 } from './math';
import { glowSprite } from './materials';
import { pathToShapes } from './svg-path';

/**
 * Night mythology of Chiloé (S8): brujos and Voladoras crossing the moon, will-o'-wisps on the islands,
 * the Caleuche on the bay, the Pincoya on a shore and the Trauco at the forest edge, plus shooting
 * stars. The Imbunche is deliberately absent; there are no broom witches. Everything is hidden by day.
 * Silhouettes are procedural paths until the illustrator's SVGs arrive (T16).
 */

/** Position inside a repeating schedule: 0..1 while the figure is shown, 2 while hidden. */
export function schedule(time: number, period: number, offset: number, shown: number): number {
  const q = ((time + offset) % period) / period;
  return q < shown ? q / shown : 2;
}

/** Smooth fade in over the first `fadeIn` and out over the last `fadeOut` of a 0..1 window. */
export function fadeWindow(p: number, fadeIn: number, fadeOut: number): number {
  const k = Math.min(clamp01(p / fadeIn), Math.max((1 - p) / fadeOut, 0), 1);
  return k * k * (3 - 2 * k);
}

export type Flyer = {
  kind: 'brujo' | 'voladora';
  period: number;
  offset: number;
  duration: number;
  y: number;
  z: number;
  scale: number;
  dir: 1 | -1;
  mesh: Mesh;
};

export type Wisp = { sprite: Sprite; x: number; z: number; y: number; p: number; r: number };

export type Mythology = {
  group: Group;
  flyers: Flyer[];
  wisps: Wisp[];
  caleuche: Group;
  pincoya: Group;
  trauco: Group;
  /** Ripples spreading from the Pincoya. */
  rings: Mesh[];
  silhouetteMat: MeshBasicMaterial;
  wispMat: SpriteMaterial;
  shootingStar: Line<BufferGeometry, LineBasicMaterial>;
  /** Opacity of the silhouettes and wisps follows the night (`look.stars`). */
  applyLook(look: Look): void;
  /** `time` is scene time; shooting stars and fades stop when `animate` is false. */
  update(dt: number, time: number, animate: boolean): void;
};

export type MythologyOptions = {
  rnd: () => number;
  glow: Texture;
  /** Random source of the shooting stars (injected so tests are deterministic). */
  random?: () => number;
};

const SCALE = 0.05;

export function createMythology({ rnd, glow, random = Math.random }: MythologyOptions): Mythology {
  const group = new Group();
  group.name = 'Mythology';
  const night = { value: 0 };

  const silhouetteMat = new MeshBasicMaterial({ color: 0x05060b, side: DoubleSide, transparent: true, opacity: 0, fog: false });
  const flyerGeo = (name: SilhouetteName): ShapeGeometry => {
    const g = new ShapeGeometry(pathToShapes(SILHOUETTES[name]), 4);
    g.scale(SCALE, -SCALE, SCALE);
    g.center();
    return g;
  };
  const flyers = (
    [
      { kind: 'brujo', period: 30, offset: 3, duration: 15, y: 17.3, z: -61, scale: 1.25, dir: 1 },
      { kind: 'voladora', period: 24, offset: 13, duration: 12, y: 20, z: -68, scale: 1.1, dir: -1 },
      { kind: 'brujo', period: 37, offset: 22, duration: 18, y: 14.5, z: -55, scale: 0.9, dir: -1 },
    ] as const
  ).map((f): Flyer => {
    const mesh = new Mesh(flyerGeo(f.kind), silhouetteMat);
    mesh.name = f.kind === 'brujo' ? 'Brujo' : 'Voladora';
    mesh.scale.setScalar(f.scale * 3);
    if (f.dir < 0) mesh.scale.x *= -1;
    mesh.visible = false;
    mesh.renderOrder = 1;
    group.add(mesh);
    return { ...f, mesh };
  });

  // ---------- Will-o'-the-wisps on the near islands ----------
  const wispMat = glowSprite(glow, [0.55, 1, 0.75]);
  const wisps: Wisp[] = [];
  for (let i = 0; i < 9; i++) {
    const isl = i % 2 ? 0 : 2;
    const s = ISLANDS[isl];
    if (!s) continue;
    const x = s.cx + (rnd() - 0.5) * s.rx * 0.8 - Math.sign(s.cx) * s.rx * 0.3;
    const z = s.cz + (rnd() - 0.5) * s.rz * 0.8;
    const sprite = new Sprite(wispMat);
    sprite.name = 'Wisp';
    sprite.scale.set(1.2, 1.2, 1);
    group.add(sprite);
    wisps.push({ sprite, x, z, y: Math.max(islandHeight(isl, x, z), 0) + 0.8 + rnd() * 0.8, p: rnd() * 6.28, r: 0.4 + rnd() * 0.6 });
  }

  // Origin of each silhouette = bottom centre of its viewbox, so a figure stands where it is placed.
  const mythGeo = (name: SilhouetteName, w: number, h: number): ShapeGeometry => {
    const g = new ShapeGeometry(pathToShapes(SILHOUETTES[name]), 4);
    g.scale(SCALE, -SCALE, SCALE);
    g.translate(-w * 0.025, h * 0.05, 0);
    return g;
  };
  const mythMat = (): MeshBasicMaterial => new MeshBasicMaterial({ color: 0x05060b, side: DoubleSide, transparent: true, opacity: 0, depthWrite: false });
  const shorePoint = (i: number, x: number, yMin: number): number => {
    const s = ISLANDS[i];
    if (!s) return 0;
    for (let z = s.cz + s.rz; z > s.cz - s.rz; z -= 0.1) if (islandHeight(i, x, z) >= yMin) return z;
    return s.cz;
  };

  // Caleuche: ghost ship far out on the bay, lit by warm portholes; it drifts, fades into the mist and returns later.
  const CAL = {
    w: 100,
    h: 46,
    s: 3.6,
    z: -90,
    lights: [
      [22, 39],
      [34, 39],
      [46, 39],
      [58, 39],
      [70, 39],
      [82, 39],
      [9, 29],
      [30.2, 4],
      [50.2, 1],
      [70.2, 9],
    ],
  } as const;
  const calMat = mythMat();
  const calLightMat = glowSprite(glow, [1, 0.72, 0.38]);
  const calAuraMat = glowSprite(glow, [0.45, 0.7, 1]);
  const caleuche = new Group();
  caleuche.name = 'Caleuche';
  caleuche.visible = false;
  const calHull = new Mesh(mythGeo('caleuche', CAL.w, CAL.h), calMat);
  calHull.scale.setScalar(CAL.s);
  calHull.renderOrder = 1;
  const calAura = new Sprite(calAuraMat);
  calAura.position.set(0, CAL.h * 0.05 * CAL.s * 0.5, -0.1);
  calAura.scale.set(20, 9, 1);
  caleuche.add(calHull, calAura);
  const calLights = CAL.lights.map(([px, py], k) => {
    const sprite = new Sprite(calLightMat);
    sprite.position.set((px - CAL.w / 2) * 0.05 * CAL.s, (CAL.h - py) * 0.05 * CAL.s, 0.1);
    sprite.scale.setScalar(0.9);
    sprite.renderOrder = 2;
    caleuche.add(sprite);
    return { sprite, k };
  });

  // Pincoya: seated on a rock at the shore of a near island, faint teal glow, ripple rings spreading on the water.
  const PIN = { island: 2, x: 22, w: 60, h: 60, s: 1.1, z: 0, y: 0 };
  PIN.z = shorePoint(PIN.island, PIN.x, 0.3);
  PIN.y = Math.max(islandHeight(PIN.island, PIN.x, PIN.z), 0);
  const pinMat = mythMat();
  const pinGlowMat = glowSprite(glow, [0.3, 0.9, 0.85]);
  const pincoya = new Group();
  pincoya.name = 'Pincoya';
  pincoya.position.set(PIN.x, PIN.y - 0.15, PIN.z + 0.4);
  pincoya.visible = false;
  const pinBody = new Mesh(mythGeo('pincoya', PIN.w, PIN.h), pinMat);
  pinBody.scale.setScalar(PIN.s);
  pinBody.renderOrder = 1;
  const pinGlow = new Sprite(pinGlowMat);
  pinGlow.position.set(0, PIN.h * 0.05 * PIN.s * 0.45, -0.1);
  pinGlow.scale.set(5, 5, 1);
  pincoya.add(pinBody, pinGlow);
  const ringGeo = new RingGeometry(0.93, 1, 48);
  ringGeo.rotateX(-Math.PI / 2);
  const rings = [0, 1, 2].map(() => {
    const ring = new Mesh(ringGeo, new MeshBasicMaterial({ color: srgb([0.35, 0.95, 0.9]), transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending }));
    ring.name = 'PincoyaRing';
    ring.position.set(PIN.x + 0.6, 0.04, PIN.z + 2.6);
    ring.scale.set(0.01, 1, 0.005);
    ring.visible = false;
    return ring;
  });

  // Trauco: small figure that peeks out from the forest edge of a near island and hides again.
  const TRA = { island: 0, x: -13, w: 30, h: 50, s: 0.8, z: 0, y: 0 };
  TRA.z = shorePoint(TRA.island, TRA.x, 1.0);
  TRA.y = islandHeight(TRA.island, TRA.x, TRA.z);
  const traMat = mythMat();
  const traGlowMat = glowSprite(glow, [0.6, 1, 0.75]);
  const trauco = new Group();
  trauco.name = 'Trauco';
  trauco.position.set(TRA.x, TRA.y - 0.05, TRA.z + 0.6);
  trauco.visible = false;
  const traBody = new Mesh(mythGeo('trauco', TRA.w, TRA.h), traMat);
  traBody.scale.setScalar(TRA.s);
  traBody.renderOrder = 1;
  const traGlow = new Sprite(traGlowMat);
  traGlow.position.set(0, TRA.h * 0.05 * TRA.s * 0.5, -0.1);
  traGlow.scale.set(3.2, 3.2, 1);
  trauco.add(traBody, traGlow);

  group.add(caleuche, pincoya, trauco, ...rings);

  // ---------- Shooting stars ----------
  const shootingStar = new Line(new BufferGeometry().setFromPoints([new Vector3(), new Vector3()]), new LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, fog: false }));
  shootingStar.name = 'ShootingStar';
  shootingStar.frustumCulled = false;
  group.add(shootingStar);
  let shoot: { t: number; from: Vector3; dir: Vector3 } | null = null;
  let nextShoot = 6;

  const updateFigures = (time: number): void => {
    const n = night.value;
    // Caleuche: ~70 s visible out of every 110 s, sliding slowly across the bay.
    const pc = schedule(time, 110, 25, 0.65);
    const ec = pc <= 1 ? fadeWindow(pc, 0.25, 0.3) * n : 0;
    caleuche.visible = ec > 0.003;
    if (caleuche.visible) {
      caleuche.position.set(-42 + pc * 84, 0, CAL.z);
      calMat.opacity = ec * 0.92;
      calLightMat.opacity = ec * 0.95;
      calAuraMat.opacity = ec * 0.18;
      for (const l of calLights) l.sprite.scale.setScalar(0.85 + 0.15 * Math.sin(time * 2.3 + l.k * 1.7));
    }
    // Pincoya: ~50 s visible out of every 70 s; every 14 s three ripple rings spread on the water.
    const pp = schedule(time, 70, 20, 0.7);
    const ep = pp <= 1 ? fadeWindow(pp, 0.12, 0.18) * n : 0;
    pincoya.visible = ep > 0.003;
    if (pincoya.visible) {
      pinMat.opacity = ep * 0.95;
      pinGlowMat.opacity = ep * (0.17 + 0.05 * Math.sin(time * 1.1));
    }
    const burst = time % 14;
    rings.forEach((ring, k) => {
      const lt = (burst - k * 1.6) / 4.5;
      const on = ep > 0.003 && lt > 0 && lt < 1;
      ring.visible = on;
      if (on && ring.material instanceof MeshBasicMaterial) {
        ring.scale.set(0.6 + lt * 7, 1, 0.6 + lt * 7);
        ring.material.opacity = (1 - lt) * (1 - lt) * 0.9 * ep;
      }
    });
    // Trauco: shown ~9 s out of every 40 s, rising out of the undergrowth and sinking back.
    const pt = schedule(time, 40, 4.4, 0.22);
    const et = pt <= 1 ? fadeWindow(pt, 0.3, 0.3) * n : 0;
    trauco.visible = et > 0.003;
    if (trauco.visible) {
      traMat.opacity = et * 0.95;
      traGlowMat.opacity = et * 0.22;
      trauco.position.y = TRA.y - 0.05 - (1 - et / Math.max(n, 0.001)) * 0.9;
    }
  };

  return {
    group,
    flyers,
    wisps,
    caleuche,
    pincoya,
    trauco,
    rings,
    silhouetteMat,
    wispMat,
    shootingStar,
    applyLook(look) {
      night.value = look.stars;
      silhouetteMat.opacity = Math.min(1, night.value * 1.3);
      wispMat.opacity = night.value * 0.9;
    },
    update(dt, time, animate) {
      const n = night.value;
      // Flyers cross the sky on a schedule; their path passes in front of the moon.
      for (const f of flyers) {
        const t = ((time + f.offset) % f.period) / f.duration;
        f.mesh.visible = n > 0.3 && t < 1;
        if (!f.mesh.visible) continue;
        const x = f.dir > 0 ? -70 + t * 140 : 70 - t * 140;
        f.mesh.position.set(x, f.y + Math.sin(t * 9) * 0.6, f.z);
        f.mesh.rotation.z = Math.sin(t * 9 + 1) * 0.08 * f.dir;
      }
      updateFigures(time);
      for (const w of wisps) {
        w.sprite.position.set(w.x + Math.sin(time * 0.4 + w.p) * w.r, w.y + Math.sin(time * 1.3 + w.p * 2) * 0.15, w.z + Math.cos(time * 0.3 + w.p) * w.r);
        w.sprite.scale.setScalar(0.3 * (0.75 + 0.25 * Math.sin(time * 5 + w.p * 3)));
      }
      const material = shootingStar.material;
      if (n > 0.5 && animate) {
        if (!shoot && time > nextShoot) {
          const a = random() * Math.PI * 2;
          shoot = {
            t: 0,
            from: new Vector3(-40 + random() * 80, 40 + random() * 20, -120),
            dir: new Vector3(Math.cos(a) * 0.4 + (random() < 0.5 ? -1 : 1), -0.45, 0).normalize(),
          };
        }
        if (shoot) {
          shoot.t += dt / 0.9;
          const head = shoot.from.clone().addScaledVector(shoot.dir, shoot.t * 45);
          const tail = head.clone().addScaledVector(shoot.dir, -9 * Math.min(1, shoot.t * 3));
          const p = shootingStar.geometry.getAttribute('position');
          p.setXYZ(0, tail.x, tail.y, tail.z);
          p.setXYZ(1, head.x, head.y, head.z);
          p.needsUpdate = true;
          material.opacity = Math.sin(Math.min(1, shoot.t) * Math.PI) * n;
          if (shoot.t >= 1) {
            shoot = null;
            nextShoot = time + 6 + random() * 10;
            material.opacity = 0;
          }
        }
      } else material.opacity = 0;
    },
  };
}
