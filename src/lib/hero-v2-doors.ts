import { HERO_V2_ASSETS, HERO_V2_DOORS, type HeroV2Scene } from '@/lib/hero-v2-assets';
import { HOUSE_TAGS } from '@/lib/house-tags';

/** The two sets of lamp and letters: the wood is the same by day and by night. `dia` also serves the atardecer (S3: the lab's dusk views wear the day railings). */
export type HeroV2DoorSet = 'dia' | 'noche';

/** A cropped piece of a railing in master pixels (the file is in public/hero/v2/barandas/). */
export type HeroV2DoorPiece = { file: string; x: number; y: number; width: number; height: number };
export type HeroV2DoorBox = Pick<HeroV2DoorPiece, 'x' | 'y' | 'width' | 'height'>;

/** Día and atardecer wear the day set, noche the night set; parcial and cubierto share it. */
export function heroV2DoorSet(scene: HeroV2Scene): HeroV2DoorSet {
  return scene.startsWith('noche') ? 'noche' : 'dia';
}

/** The four doors in house order: the name (the button's accessible name), the PR 01 D4 house box that is the button, and the three layers. */
export function heroV2Doors(set: HeroV2DoorSet) {
  return HOUSE_TAGS.map((tag) => {
    const { index } = tag;
    const box = HERO_V2_ASSETS.houses[index];
    const wood = HERO_V2_DOORS.wood[index];
    const lamp = HERO_V2_DOORS[set].lamp[index];
    const letters = HERO_V2_DOORS[set].letters[index];
    if (!box || !wood || !lamp || !letters) throw new Error(`the manifest has no railing for house ${index}`);
    return { index, name: tag.title, box, wood, lamp, letters };
  });
}

/** A piece as percentages of its house box, which is the button: the layers are placed inside it with no measuring. */
export function heroV2DoorShare(piece: HeroV2DoorBox, box: HeroV2DoorBox): { left: number; top: number; width: number; height: number } {
  return {
    left: ((piece.x - box.x) / box.width) * 100,
    top: ((piece.y - box.y) / box.height) * 100,
    width: (piece.width / box.width) * 100,
    height: (piece.height / box.height) * 100,
  };
}
