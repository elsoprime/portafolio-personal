import type { Rect } from '@/lib/hero-layout';
import type { HouseZoom } from '@/lib/house-zoom';
import type { HouseIndex } from '@/types/hero';

/**
 * Entering a house with an interior route (L6, habitación T1b): clicking the red house zooms toward it and then navigates to `/cocina`,
 * the yellow one to `/habitacion`. The other houses keep their panel; so does an explicit project (`abrir <proyecto>`), which opens that
 * object in the panel of the first house.
 */
export const KITCHEN_PATH = '/cocina';
export const ROOM_PATH = '/habitacion';

/** The red house (Mitos de Chiloé, the first of the pier): its interior is the kitchen route. */
export const KITCHEN_HOUSE: HouseIndex = 0;
/** The yellow house (Sobre mí, the second): its interior is the room (D-a: it no longer opens a panel). */
export const ROOM_HOUSE: HouseIndex = 1;

export type HouseEntry = {
  path: string;
  /**
   * The value of `html[data-kitchen-leaving]` while the pier leaves (globals.css): '' is the kitchen's dark curtain, 'habitacion' the warm
   * amber veil of the yellow house (D-a). The attribute keeps its name so every place that lifts it (the routes, the error page) lifts both.
   */
  curtain: '' | 'habitacion';
  /** How long before the navigation (ms) the curtain starts: the length of its CSS transition or animation. */
  lead: number;
  /** Where the veil opens from, as a share of the house box: the lit ground-floor window of the render. */
  light?: { x: number; y: number };
};

const ENTRIES: readonly (HouseEntry | null)[] = [
  { path: KITCHEN_PATH, curtain: '', lead: 300 },
  { path: ROOM_PATH, curtain: 'habitacion', lead: 320, light: { x: 0.55, y: 0.545 } },
  null,
  null,
];

/** Where entering this house (from the pier) takes the visitor instead of opening a panel, or null when it opens its panel. */
export function houseEntry(house: number, project: string | null): HouseEntry | null {
  if (project !== null) return null;
  return ENTRIES[house] ?? null;
}

/** A point of a house box (shares of it) after the zoom of the picture: `translate(T) scale(s)` about the origin of `houseZoom`. */
export function zoomedPoint(zoom: HouseZoom, rect: Rect, at: { x: number; y: number }): { x: number; y: number } {
  const x = rect.x + rect.width * at.x;
  const y = rect.y + rect.height * at.y;
  return { x: zoom.originX + (x - zoom.originX) * zoom.scale + zoom.translateX, y: zoom.originY + (y - zoom.originY) * zoom.scale + zoom.translateY };
}

const RETURN_KEY = 'marea:casa-return';
const HOUSES: readonly HouseIndex[] = [0, 1, 2, 3];

/** «Volver al muelle» leaves a mark so the pier can put the focus back on that house's label. Storage may be blocked: then there is just no mark. */
export function markHouseReturn(storage: Pick<Storage, 'setItem'>, house: HouseIndex): void {
  try {
    storage.setItem(RETURN_KEY, String(house));
  } catch {
    // Blocked storage: the focus simply stays where the browser puts it.
  }
}

/** The house the visitor came back from, once after `markHouseReturn` (consumes the mark); null without a valid mark. */
export function takeHouseReturn(storage: Pick<Storage, 'getItem' | 'removeItem'>): HouseIndex | null {
  try {
    const value = storage.getItem(RETURN_KEY);
    if (value === null) return null;
    storage.removeItem(RETURN_KEY);
    return HOUSES.find((house) => String(house) === value) ?? null;
  } catch {
    return null;
  }
}
