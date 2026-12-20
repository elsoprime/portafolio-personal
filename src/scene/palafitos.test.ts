import { Mesh, MeshStandardMaterial, Object3D, Sprite, Texture, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { BASE_Y, HOUSE_NAMES, HOUSES, STOREY } from './constants';
import { seededRandom } from './noise';
import { createPalafitos, hitSection, type Palafitos } from './palafitos';
import { countTriangles, findNonFinite } from './stats';

const isSprite = (o: Object3D): o is Sprite => 'isSprite' in o && o.isSprite === true;

let pal: Palafitos;
beforeAll(() => {
  pal = createPalafitos({ rnd: seededRandom(21), glow: new Texture() });
});

const child = (parent: Object3D, name: string): Object3D => {
  const found = parent.getObjectByName(name);
  if (!found) throw new Error(`missing node ${name}`);
  return found;
};

describe('palafitos (Blender brief §3.1 node names)', () => {
  it('has the four houses with Door, Doorway, Glass, Smoke and Lamp', () => {
    expect(pal.houses.map((h) => h.group.name)).toEqual([...HOUSE_NAMES]);
    for (const name of HOUSE_NAMES) {
      const house = child(pal.group, name);
      for (const node of ['Door', 'Doorway', 'Glass', 'Smoke', 'Lamp']) {
        expect(child(house, node).parent).toBe(house);
      }
    }
    expect(child(pal.group, 'Muelle_Deck')).toBe(pal.deck);
  });

  it('gives each house its own glass material, Glass_<House>, used by the Glass mesh and the door pane', () => {
    for (const [i, name] of HOUSE_NAMES.entries()) {
      const house = child(pal.group, name);
      const glass = child(house, 'Glass');
      expect(glass).toBeInstanceOf(Mesh);
      const material = (glass as Mesh).material;
      expect(material).toBeInstanceOf(MeshStandardMaterial);
      expect(material).toBe(pal.houses[i]?.glassMat);
      expect((material as MeshStandardMaterial).name).toBe(`Glass_${name.replace('Palafito_', '')}`);
      const door = child(house, 'Door');
      expect(door.children.some((c) => c instanceof Mesh && c.material === material)).toBe(true);
    }
  });

  it('puts the door origin on the hinge and the doorway at floor level pointing out (+Z)', () => {
    for (const [i, h] of HOUSES.entries()) {
      const house = pal.houses[i];
      if (!house) throw new Error('missing house');
      const doorway = house.doorway.getWorldPosition(new Vector3());
      expect(doorway.y).toBeCloseTo(BASE_Y, 10);
      expect(doorway.z).toBeCloseTo(h.z + h.d / 2, 10);
      expect(Math.abs(doorway.x - h.x)).toBeLessThan(h.w / 2);
      expect(house.doorway.getWorldDirection(new Vector3()).z).toBeCloseTo(1, 10);
      // The leaf hangs to the right of the hinge: opening swings it about the local Y axis.
      const leaf = house.door.children[0];
      if (!leaf) throw new Error('missing leaf');
      const closed = leaf.getWorldPosition(new Vector3());
      house.door.rotation.y = Math.PI / 2;
      house.door.updateMatrixWorld(true);
      const open = leaf.getWorldPosition(new Vector3());
      house.door.rotation.y = 0;
      house.door.updateMatrixWorld(true);
      const hinge = house.door.getWorldPosition(new Vector3());
      expect(closed.x).toBeGreaterThan(hinge.x);
      expect(open.x).toBeCloseTo(hinge.x, 6);
      expect(Math.abs(open.z - closed.z)).toBeGreaterThan(0.1);
      expect(hinge.y).toBeCloseTo(BASE_Y, 10);
    }
  });

  it('puts a smoke emitter on every chimney, above the roof, and a lamp by the door', () => {
    for (const [i, h] of HOUSES.entries()) {
      const house = pal.houses[i];
      if (!house) throw new Error('missing house');
      const smoke = house.smoke.getWorldPosition(new Vector3());
      expect(smoke.y).toBeGreaterThan(BASE_Y + 2 * STOREY);
      expect(Math.abs(smoke.x - h.x)).toBeLessThan(h.w / 2);
      const lamp = house.lamp.getWorldPosition(new Vector3());
      expect(lamp.y).toBeGreaterThan(BASE_Y);
      expect(lamp.y).toBeLessThan(BASE_Y + STOREY);
    }
  });

  it('adds invisible hit boxes tagged with the section for picking', () => {
    expect(pal.houses.map((h) => hitSection(h.hit))).toEqual([0, 1, 2, 3]);
    expect(pal.houses.every((h) => !h.hit.visible)).toBe(true);
  });

  it('lights the windows and the lamps with additive halos and a shared lamp material', () => {
    const sprites: Sprite[] = [];
    pal.group.traverse((o) => {
      if (isSprite(o)) sprites.push(o);
    });
    expect(sprites.length).toBeGreaterThanOrEqual(4 * 4);
    expect(sprites.filter((s) => s.material === pal.lampHaloMat)).toHaveLength(4);
    expect(pal.lampMat.emissiveIntensity).toBe(0);
  });

  it('builds with finite vertices and matrices', () => {
    pal.group.updateMatrixWorld(true);
    expect(findNonFinite(pal.group)).toEqual([]);
    const triangles = countTriangles(pal.group);
    expect(triangles).toBeGreaterThan(3000);
    expect(triangles).toBeLessThan(8000);
  });

  it('is repeatable for the same seed', () => {
    const again = createPalafitos({ rnd: seededRandom(21), glow: new Texture() });
    expect(countTriangles(again.group)).toBe(countTriangles(pal.group));
  });
});
