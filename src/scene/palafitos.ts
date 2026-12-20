import {
  BoxGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Shape,
  ShapeGeometry,
  Sprite,
  Vector2,
  type Material,
  type SpriteMaterial,
  type Texture,
} from 'three';
import { Batcher, placement } from './batch';
import { srgb } from './colors';
import { BASE_Y, HOUSE_NAMES, STOREY, VILLAGE, houseHeight, roofHeight, type HouseIndex } from './constants';
import { flat, glowSprite, named, patterned } from './materials';
import type { Rgb } from './math';

/**
 * The four palafitos on a shared deck (procedural stand-in for `chiloe_exterior.glb`).
 * Node names follow the Blender brief (§3.1) so the GLB swap is a drop-in:
 * `Palafito_<House>/{Door, Doorway, Glass, Smoke, Lamp}` and `Muelle_Deck`.
 * House groups sit at the world origin; their children use world coordinates.
 */

export type HouseHandle = {
  index: HouseIndex;
  group: Group;
  /** Weathered boards; hover and focus add a faint emissive. */
  wallMat: MeshStandardMaterial;
  /** `Glass_<House>`: all window panes, lit at night through `emissiveIntensity`. */
  glassMat: MeshStandardMaterial;
  glass: Mesh;
  /** Hinge pivot: its origin is the hinge, the leaf opens by rotating on local Y. */
  door: Group;
  /** Door centre at floor level, +Z pointing out (camera walk-in target). */
  doorway: Object3D;
  /** Chimney top (smoke emitter). */
  smoke: Object3D;
  lamp: Object3D;
  /** Invisible box used for picking; `userData.section` holds the house index. */
  hit: Mesh;
};

export type Palafitos = {
  group: Group;
  houses: HouseHandle[];
  deck: Group;
  rowboat: Group;
  /** Porch lamp bulbs (shared); glow comes from `emissiveIntensity`. */
  lampMat: MeshStandardMaterial;
  haloMat: SpriteMaterial;
  lampHaloMat: SpriteMaterial;
};

/** The house a picked object belongs to (set on each house's invisible hit box), or null. */
export function hitSection(object: Object3D): HouseIndex | null {
  const section: unknown = object.userData.section;
  return section === 0 || section === 1 || section === 2 || section === 3 ? section : null;
}

export type PalafitosOptions = {
  rnd: () => number;
  /** Radial glow texture for the window and lamp halos. */
  glow: Texture;
};

type Spot = { x: number; y: number; z: number };

export function createPalafitos({ rnd, glow }: PalafitosOptions): Palafitos {
  const group = new Group();
  group.name = 'Palafitos';
  const M = {
    trim: named(flat([0.92, 0.9, 0.85]), 'Trim'),
    deck: named(flat([0.46, 0.35, 0.26]), 'Deck'),
    stilt: named(flat([0.3, 0.23, 0.18]), 'Stilt'),
    wet: named(flat([0.11, 0.13, 0.12]), 'StiltWet'),
    door: named(flat([0.36, 0.23, 0.15]), 'DoorWood'),
    darkGlass: named(flat([0.08, 0.11, 0.14], { roughness: 0.2, envMapIntensity: 0.9 }), 'GlassDark'),
    metal: named(flat([0.16, 0.16, 0.18], { roughness: 0.6, metalness: 0.4 }), 'Metal'),
    brick: named(flat([0.46, 0.27, 0.21]), 'Brick'),
    flowers: named(flat([0.8, 0.24, 0.3]), 'Flowers'),
    flowersY: named(flat([0.95, 0.75, 0.25]), 'FlowersY'),
    lamp: named(flat([0.15, 0.15, 0.15], { emissive: srgb([1, 0.78, 0.45]), emissiveIntensity: 0 }), 'LampBulb'),
  };
  const roofMats = new Map<string, MeshStandardMaterial>();
  const roofMat = (rgb: Rgb): MeshStandardMaterial => {
    const key = rgb.join();
    let mat = roofMats.get(key);
    if (!mat) {
      mat = named(patterned(flat(rgb, { roughness: 0.55, metalness: 0.3 }), 'zinc'), 'Zinc');
      roofMats.set(key, mat);
    }
    return mat;
  };
  const haloMat = glowSprite(glow);
  const lampHaloMat = glowSprite(glow);

  const E = 0.14;
  const deckFront = Math.max(...VILLAGE.map((v) => v.z + v.d / 2)) + 0.55;
  const deckBack = Math.min(...VILLAGE.map((v) => v.z - v.d / 2)) - 0.1;
  const deckX0 = Math.min(...VILLAGE.map((v) => v.x - v.w / 2)) - 0.25;
  const deckX1 = Math.max(...VILLAGE.map((v) => v.x + v.w / 2)) + 0.25;

  const windowAt = (b: Batcher, wx: number, wy: number, z: number, lit: boolean, glassMat: Material, shutterMat: Material | null): void => {
    const ww = 0.28;
    const wh = 0.36;
    b.box(ww + 0.08, wh + 0.08, 0.03, wx, wy, z + 0.015, M.trim);
    b.box(ww, wh, 0.02, wx, wy, z + 0.032, lit ? glassMat : M.darkGlass);
    b.box(0.02, wh, 0.014, wx, wy, z + 0.047, M.trim);
    b.box(ww, 0.02, 0.014, wx, wy + 0.02, z + 0.047, M.trim);
    b.box(ww + 0.12, 0.04, 0.07, wx, wy - wh / 2 - 0.05, z + 0.04, M.trim);
    if (shutterMat) for (const s of [-1, 1]) b.box(0.11, wh + 0.04, 0.025, wx + s * (ww / 2 + 0.1), wy, z + 0.02, shutterMat);
  };

  const houses: HouseHandle[] = VILLAGE.map((v, idx) => {
    const sec = v.section;
    const name = HOUSE_NAMES[sec];
    const short = name.replace('Palafito_', '');
    const house = new Group();
    house.name = name;
    const b = new Batcher();
    const wallMat = named(patterned(flat(v.color), 'planks'), `Wall_${short}`);
    const glassMat = named(
      flat([0.1, 0.13, 0.16], { roughness: 0.15, metalness: 0.2, emissive: srgb([1, 0.74, 0.4]), emissiveIntensity: 0, envMapIntensity: 0.9 }),
      `Glass_${short}`,
    );
    const shutterMat = flat([v.color[0] * 0.62, v.color[1] * 0.62, v.color[2] * 0.62]);
    const h = houseHeight(v);
    const rh = roofHeight(v);
    const y0 = BASE_Y;
    const y1 = y0 + h;
    const cx = v.x;
    const cz = v.z;
    const x0 = cx - v.w / 2;
    const x1 = cx + v.w / 2;
    const z0 = cz - v.d / 2;
    const z1 = cz + v.d / 2;
    const halos: Spot[] = [];

    b.box(v.w, h, v.d, cx, y0 + h / 2, cz, wallMat);
    const gable = new Shape([new Vector2(-v.w / 2, 0), new Vector2(v.w / 2, 0), new Vector2(0, rh)]);
    for (const [zz, ry] of [
      [z1, 0],
      [z0, Math.PI],
    ] as const) {
      b.add(new ShapeGeometry(gable), wallMat, placement(cx, y1, zz, 0, ry, 0));
    }
    for (const [bx, bz] of [
      [x0, z1],
      [x1, z1],
      [x0, z0],
      [x1, z0],
    ] as const) {
      b.box(0.07, h, 0.07, bx, y0 + h / 2, bz, M.trim);
    }
    b.box(v.w + 0.04, 0.06, 0.04, cx, y0 + STOREY, z1 + 0.02, M.trim);
    b.box(v.w + 0.04, 0.06, 0.04, cx, y1, z1 + 0.02, M.trim);
    for (const zz of [z1 + E, z0 - E]) {
      b.beam([x0 - E, y1 - 0.03, zz], [cx, y1 + rh + 0.02, zz], 0.07, M.trim);
      b.beam([cx, y1 + rh + 0.02, zz], [x1 + E, y1 - 0.03, zz], 0.07, M.trim);
    }
    const half = v.w / 2 + E;
    const slope = Math.atan2(rh, half);
    const len = Math.hypot(half, rh);
    const rmat = roofMat(v.roof);
    b.box(len, 0.05, v.d + 2 * E, cx - half / 2, y1 + rh / 2 + 0.02, cz, rmat, [0, 0, slope]);
    b.box(len, 0.05, v.d + 2 * E, cx + half / 2, y1 + rh / 2 + 0.02, cz, rmat, [0, 0, -slope]);
    b.box(0.1, 0.07, v.d + 2 * E + 0.02, cx, y1 + rh + 0.03, cz, M.metal);

    // Chimney with its smoke emitter. The artboard left the yellow house without one; the Blender
    // brief asks for a `Smoke` node on every house, so it gets one too.
    const chx = cx + (idx % 2 ? -1 : 1) * v.w * 0.24;
    const chz = cz - v.d * 0.2;
    const roofY = y1 + rh * (1 - Math.abs(chx - cx) / half);
    b.box(0.17, 0.6, 0.17, chx, roofY + 0.2, chz, M.brick);
    b.box(0.24, 0.05, 0.24, chx, roofY + 0.52, chz, M.metal);
    const smoke = new Object3D();
    smoke.name = 'Smoke';
    smoke.position.set(chx, roofY + 0.57, chz);

    // Ground floor: door with a small shed awning and a lantern, and one window with shutters and a flower box.
    const doorX = cx + (idx % 2 ? -0.32 : 0.32) * v.w;
    const winX = cx + (idx % 2 ? 0.26 : -0.26) * v.w;
    for (const [fw, fh, fx, fy] of [
      [0.36, 0.04, doorX, y0 + 0.6],
      [0.04, 0.6, doorX - 0.16, y0 + 0.3],
      [0.04, 0.6, doorX + 0.16, y0 + 0.3],
    ] as const) {
      b.box(fw, fh, 0.03, fx, fy, z1 + 0.015, M.trim);
    }
    const door = new Group();
    door.name = 'Door';
    door.position.set(doorX - 0.14, y0, z1 + 0.03);
    const leaf = new Mesh(new BoxGeometry(0.28, 0.56, 0.03), M.door);
    leaf.name = 'DoorLeaf';
    leaf.position.set(0.14, 0.28, 0);
    leaf.castShadow = true;
    const pane = new Mesh(new BoxGeometry(0.16, 0.12, 0.012), glassMat);
    pane.name = 'DoorPane';
    pane.position.set(0.14, 0.44, 0.017);
    const knob = new Mesh(new BoxGeometry(0.03, 0.03, 0.03), M.metal);
    knob.name = 'DoorKnob';
    knob.position.set(0.23, 0.27, 0.026);
    door.add(leaf, pane, knob);
    const doorway = new Object3D();
    doorway.name = 'Doorway';
    doorway.position.set(doorX, y0, z1);
    b.box(0.5, 0.035, 0.3, doorX, y0 + 0.7, z1 + 0.13, rmat, [-0.35, 0, 0]);
    for (const s of [-1, 1]) b.beam([doorX + s * 0.22, y0 + 0.58, z1], [doorX + s * 0.22, y0 + 0.66, z1 + 0.24], 0.03, M.trim);
    const lx = doorX + (idx % 2 ? 0.26 : -0.26);
    b.box(0.08, 0.12, 0.08, lx, y0 + 0.5, z1 + 0.07, M.lamp);
    b.box(0.1, 0.02, 0.1, lx, y0 + 0.57, z1 + 0.07, M.metal);
    const lamp = new Object3D();
    lamp.name = 'Lamp';
    lamp.position.set(lx, y0 + 0.5, z1 + 0.11);
    windowAt(b, winX, y0 + 0.4, z1, true, glassMat, shutterMat);
    b.box(0.36, 0.07, 0.09, winX, y0 + 0.15, z1 + 0.06, M.deck);
    b.box(0.32, 0.05, 0.07, winX, y0 + 0.2, z1 + 0.06, idx % 2 ? M.flowersY : M.flowers);
    halos.push({ x: winX, y: y0 + 0.4, z: z1 + 0.1 });

    // Upper floor: a balcony with a door on two houses, two windows on the others.
    const uy = y0 + STOREY + STOREY * 0.52;
    if ('balcony' in v) {
      const by = y0 + STOREY;
      b.box(v.w * 0.7, 0.05, 0.36, cx, by, z1 + 0.18, M.deck);
      b.box(v.w * 0.7, 0.04, 0.04, cx, by + 0.3, z1 + 0.34, M.trim);
      for (let i = 0; i <= 7; i++) b.box(0.022, 0.3, 0.022, cx - v.w * 0.35 + (v.w * 0.7 * i) / 7, by + 0.15, z1 + 0.34, M.trim);
      for (const s of [-1, 1]) b.beam([cx + s * v.w * 0.33, by - 0.02, z1 + 0.33], [cx + s * v.w * 0.33, by - 0.32, z1 + 0.02], 0.03, M.trim);
      b.box(0.3, 0.5, 0.03, cx, by + 0.27, z1 + 0.015, M.trim);
      b.box(0.24, 0.46, 0.02, cx, by + 0.26, z1 + 0.032, glassMat);
      b.box(0.02, 0.46, 0.014, cx, by + 0.26, z1 + 0.047, M.trim);
      halos.push({ x: cx, y: by + 0.26, z: z1 + 0.1 });
    } else {
      for (const s of [-1, 1]) {
        windowAt(b, cx + s * v.w * 0.25, uy, z1, true, glassMat, rnd() > 0.5 ? shutterMat : null);
        halos.push({ x: cx + s * v.w * 0.25, y: uy, z: z1 + 0.1 });
      }
    }
    const ay = y1 + rh * 0.34;
    b.box(0.26, 0.26, 0.03, cx, ay, z1 + 0.015, M.trim);
    b.box(0.19, 0.19, 0.02, cx, ay, z1 + 0.032, glassMat);
    halos.push({ x: cx, y: ay, z: z1 + 0.1 });

    const meshes = b.flush(house, (m) => (m === glassMat ? 'Glass' : m === wallMat ? 'Walls' : m.name || 'Part'));
    const glass = meshes.get(glassMat);
    if (!glass) throw new Error(`${name} has no glass`);

    const hit = new Mesh(new BoxGeometry(v.w + 0.2, h + rh + 1.0, v.d + 0.8), new MeshBasicMaterial());
    hit.name = 'Hit';
    hit.position.set(cx, y0 + (h + rh) / 2 - 0.3, cz + 0.2);
    hit.visible = false;
    hit.userData.section = sec;

    house.add(door, doorway, smoke, lamp, hit);
    for (const s of halos) {
      const sp = new Sprite(haloMat);
      sp.name = 'Halo';
      sp.position.set(s.x, s.y, s.z);
      sp.scale.set(0.5, 0.5, 1);
      house.add(sp);
    }
    const lampHalo = new Sprite(lampHaloMat);
    lampHalo.name = 'LampHalo';
    lampHalo.position.copy(lamp.position);
    lampHalo.scale.set(0.6, 0.6, 1);
    house.add(lampHalo);

    group.add(house);
    return { index: sec, group: house, wallMat, glassMat, glass, door, doorway, smoke, lamp, hit };
  });

  // Shared deck, braced stilts, front railing and stairs down to the water.
  const deck = new Group();
  deck.name = 'Muelle_Deck';
  const d = new Batcher();
  d.box(deckX1 - deckX0, 0.08, deckFront - deckBack, (deckX0 + deckX1) / 2, BASE_Y - 0.04, (deckFront + deckBack) / 2, M.deck);
  d.box(deckX1 - deckX0 + 0.06, 0.1, 0.08, (deckX0 + deckX1) / 2, BASE_Y - 0.13, deckFront - 0.04, M.stilt);
  const sxs: number[] = [];
  for (let x = deckX0 + 0.12; x <= deckX1 - 0.1; x += 0.78) sxs.push(x);
  const szs = [deckBack + 0.12, (deckBack + deckFront) / 2, deckFront - 0.08] as const;
  for (const sx of sxs) {
    for (const sz of szs) {
      d.post(sx, sz, -1.0, 0.1, 0.055, M.wet);
      d.post(sx, sz, 0.1, BASE_Y - 0.08, 0.05, M.stilt);
    }
  }
  const front = szs[2];
  for (let i = 0; i < sxs.length - 1; i += 2) {
    const a = sxs[i];
    const c = sxs[i + 1];
    if (a === undefined || c === undefined) continue;
    d.beam([a, -0.4, front], [c, BASE_Y - 0.16, front], 0.035, M.stilt);
    d.beam([c, -0.4, front], [a, BASE_Y - 0.16, front], 0.035, M.stilt);
  }
  for (const sx of [sxs[0], sxs[sxs.length - 1]]) {
    if (sx !== undefined) d.beam([sx, -0.4, szs[0]], [sx, BASE_Y - 0.16, front], 0.035, M.stilt);
  }
  const stairX = deckX1 - 0.45;
  for (let x = deckX0 + 0.1; x < deckX1 - 0.05; x += 0.23) {
    if (Math.abs(x - stairX) > 0.3) d.box(0.025, 0.32, 0.025, x, BASE_Y + 0.16, deckFront - 0.03, M.trim);
  }
  d.box(stairX - 0.3 - deckX0, 0.04, 0.04, (deckX0 + stairX - 0.3) / 2, BASE_Y + 0.32, deckFront - 0.03, M.trim);
  d.box(deckX1 - stairX - 0.3, 0.04, 0.04, (stairX + 0.3 + deckX1) / 2, BASE_Y + 0.32, deckFront - 0.03, M.trim);
  for (let k = 0; k < 5; k++) d.box(0.42, 0.04, 0.17, stairX, BASE_Y - 0.12 - k * 0.13, deckFront + 0.1 + k * 0.13, M.deck);
  for (const s of [-1, 1]) d.beam([stairX + s * 0.23, BASE_Y + 0.32, deckFront], [stairX + s * 0.23, -0.1, deckFront + 0.72], 0.035, M.trim);
  d.flush(deck);
  group.add(deck);

  // A rowboat tied at the foot of the stairs.
  const rowboat = new Group();
  rowboat.name = 'Rowboat';
  const rb = new Batcher();
  const hullShape = new Shape();
  hullShape.moveTo(-0.55, 0.16);
  hullShape.lineTo(-0.5, 0.02);
  hullShape.quadraticCurveTo(0, -0.04, 0.45, 0.02);
  hullShape.lineTo(0.62, 0.2);
  hullShape.lineTo(-0.55, 0.16);
  const hull = new ExtrudeGeometry(hullShape, { depth: 0.36, bevelEnabled: false });
  hull.translate(0, 0, -0.18);
  rb.add(hull, named(flat([0.85, 0.85, 0.82]), 'Hull'));
  rb.box(1.05, 0.03, 0.4, 0.03, 0.18, 0, M.deck);
  rb.box(0.08, 0.03, 0.34, -0.1, 0.12, 0, M.deck);
  rb.flush(rowboat);
  rowboat.position.set(stairX + 0.9, 0, deckFront + 1.0);
  rowboat.rotation.y = -0.5;
  group.add(rowboat);

  return { group, houses, deck, rowboat, lampMat: M.lamp, haloMat, lampHaloMat };
}
