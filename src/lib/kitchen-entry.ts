import type { HouseIndex } from '@/types/hero';

/**
 * Entering the kitchen (L6): clicking the red house zooms toward it and then navigates to `/cocina`. The other houses
 * keep their panel; so does an explicit project (`abrir <proyecto>`), which opens that object in the Proyectos panel.
 */
export const KITCHEN_PATH = '/cocina';

/** The red house (Proyectos, the first of the pier): its interior is the kitchen route. */
export const KITCHEN_HOUSE: HouseIndex = 0;

/** True when entering this house (from the pier) takes the visitor to the kitchen route instead of opening a panel. */
export function opensKitchen(house: number, project: string | null): boolean {
  return house === KITCHEN_HOUSE && project === null;
}

const RETURN_KEY = 'marea:cocina-return';

/** «Volver al muelle» leaves a mark so the pier can put the focus back on the red-house label. Storage may be blocked: then there is just no mark. */
export function markKitchenReturn(storage: Pick<Storage, 'setItem'>): void {
  try {
    storage.setItem(RETURN_KEY, '1');
  } catch {
    // Blocked storage: the focus simply stays where the browser puts it.
  }
}

/** True once after `markKitchenReturn`: consumes the mark. */
export function takeKitchenReturn(storage: Pick<Storage, 'getItem' | 'removeItem'>): boolean {
  try {
    const marked = storage.getItem(RETURN_KEY) === '1';
    if (marked) storage.removeItem(RETURN_KEY);
    return marked;
  } catch {
    return false;
  }
}
