import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, Sprite, SpriteMaterial, Vector3, type Object3D, type Texture } from 'three';
import { srgb } from './colors';

/** Everyday life on the bay: the rowboat rocking, wood-stove smoke and gulls by day. */

export type SmokePuff = { sprite: Sprite; base: Vector3; offset: number };
export type Gull = { mesh: Mesh; cx: number; cz: number; r: number; h: number; speed: number; a: number; p: number };

export type LifeOptions = {
  rnd: () => number;
  glow: Texture;
  rowboat: Object3D;
  /** Chimney tops (the `Smoke` node of each house). */
  emitters: readonly Object3D[];
};

export type Life = {
  group: Group;
  smoke: SmokePuff[];
  gulls: Gull[];
  /** Gulls fly only by day and without rain. */
  setDaylight(on: boolean): void;
  update(time: number, wind: number, smokeAmount: number): void;
};

export function createLife({ rnd, glow, rowboat, emitters }: LifeOptions): Life {
  const group = new Group();
  group.name = 'Life';

  // ---------- Wood-stove smoke ----------
  const smoke: SmokePuff[] = [];
  for (const emitter of emitters) {
    const base = emitter.getWorldPosition(new Vector3());
    for (let k = 0; k < 5; k++) {
      const sprite = new Sprite(new SpriteMaterial({ map: glow, color: srgb([0.78, 0.78, 0.8]), transparent: true, depthWrite: false, opacity: 0 }));
      sprite.name = 'SmokePuff';
      group.add(sprite);
      smoke.push({ sprite, base, offset: k / 5 });
    }
  }

  // ---------- Gulls by day ----------
  const gullGeo = new BufferGeometry();
  gullGeo.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0.07, 0, 0, -0.07, -0.42, 0.12, 0, 0, 0, -0.07, 0, 0, 0.07, 0.42, 0.12, 0]), 3));
  const gullMat = new MeshBasicMaterial({ color: 0x2b2b30, side: DoubleSide });
  const gulls: Gull[] = [];
  for (let i = 0; i < 5; i++) {
    const mesh = new Mesh(gullGeo, gullMat);
    mesh.name = 'Gull';
    group.add(mesh);
    gulls.push({ mesh, cx: -4 + rnd() * 8, cz: -8 - rnd() * 8, r: 3 + rnd() * 4, h: 5 + rnd() * 3, speed: 0.1 + rnd() * 0.08, a: rnd() * 6.28, p: rnd() * 6.28 });
  }

  const boatPhase = 0.8;
  const boatBase = rowboat.position.y;
  return {
    group,
    smoke,
    gulls,
    setDaylight(on) {
      for (const g of gulls) g.mesh.visible = on;
    },
    update(time, wind, smokeAmount) {
      rowboat.position.y = boatBase + Math.sin(time * 1.3 + boatPhase) * 0.04;
      rowboat.rotation.z = Math.sin(time * 1.1 + boatPhase) * 0.035;
      rowboat.rotation.x = Math.sin(time * 0.9 + boatPhase) * 0.02;
      for (const p of smoke) {
        const ph = (p.offset + time * 0.12) % 1;
        p.sprite.position.set(p.base.x + ph * (0.3 + wind * 1.6), p.base.y + ph * (1.8 - wind * 0.9), p.base.z);
        const size = 0.25 + ph * 0.8;
        p.sprite.scale.set(size, size, 1);
        p.sprite.material.opacity = smokeAmount * (1 - ph) * Math.min(1, ph * 6);
      }
      for (const g of gulls) {
        const a = g.a + time * g.speed;
        g.mesh.position.set(g.cx + Math.cos(a) * g.r, g.h + Math.sin(a * 2) * 0.2, g.cz + Math.sin(a) * g.r);
        g.mesh.rotation.y = -a;
        g.mesh.scale.y = 0.6 + 0.5 * Math.sin(time * 6 + g.p);
      }
    },
  };
}
