import type { Carving } from '@/types/content';
import type { ProjectObject } from '@/types/house';

/**
 * The repisa of the cocina sureña (S1, S3, S4). The association figura–proyecto is optional and lives in the CMS:
 * every `ProjectObject` carries Strapi's `carving` (null when not assigned) and `onShelf` (false by default). This
 * module only selects the exhibition; it never invents an assignment.
 *
 * Decision of S3: «Todo proyecto publicado es accesible desde el catálogo; la cocina exhibe una selección. Ningún
 * proyecto necesita una figura para existir y ninguna ficha se mantiene por duplicado.» The kitchen's hotspots are
 * the published projects themselves (the same `ProjectObject` as the catalogue), so the ficha is never duplicated:
 * opening one goes through the same `ProjectDetail` as every other object.
 *
 * Assignment handling (deterministic): a carving claimed by two projects stays with the first in CMS order; the
 * shelf shows at most `SHELF_PLAZAS` projects; the plazas always read Trauco left, Pincoya right; `onShelf: false`
 * keeps an assignment recorded but not exhibited (an editorial draft, S4). A carving without a plaza on the plate (the
 * Camahueto, until the plate is repainted: T2g/T2h) stays in the catalogue and never takes a plaza.
 */

export const SHELF_CARVINGS = ['trauco', 'pincoya'] as const satisfies readonly Carving[];
/** A carving painted on the shelf of the plate: the ones with a plaza. */
export type ShelfCarving = (typeof SHELF_CARVINGS)[number];

function hasPlaza(carving: Carving): carving is ShelfCarving {
  return SHELF_CARVINGS.some((shelfCarving) => shelfCarving === carving);
}
/** The repisa has two plazas: one per carving. */
export const SHELF_PLAZAS = SHELF_CARVINGS.length;

/** An explicit figura–proyecto association (real ones come from the CMS; the demo helper builds test data, L4). */
export type ShelfAssignment = {
  slug: string;
  carving: ShelfCarving;
  /** Exhibited on the repisa (default true); false keeps the assignment recorded but not shown (S4). */
  onShelf?: boolean;
};

/** Copy of the catalogue with explicit assignments applied (used by the dev-only demonstration, never in production data). The input is not touched. */
export function applyShelfAssignments(objects: readonly ProjectObject[], assignments: readonly ShelfAssignment[]): ProjectObject[] {
  const bySlug = new Map(assignments.map((assignment) => [assignment.slug, assignment]));
  return objects.map((object) => {
    const assignment = bySlug.get(object.slug);
    return assignment ? { ...object, carving: assignment.carving, onShelf: assignment.onShelf ?? true } : { ...object };
  });
}

/**
 * The exhibited selection: assigned (a carving) and on the shelf, deduped by carving (first in the given, CMS, order
 * wins), capped at the two plazas, and ordered Trauco then Pincoya whatever the CMS listed. Deterministic: the same
 * data always yields the same shelf.
 */
export function shelfSelection(objects: readonly ProjectObject[]): ProjectObject[] {
  const taken = new Map<ShelfCarving, ProjectObject>();
  for (const object of objects) {
    if (object.carving === null || !object.onShelf || !hasPlaza(object.carving)) continue;
    if (taken.has(object.carving)) continue;
    taken.set(object.carving, object);
    if (taken.size === SHELF_PLAZAS) break;
  }
  return SHELF_CARVINGS.flatMap((carving) => {
    const object = taken.get(carving);
    return object ? [object] : [];
  });
}

/**
 * What the cocina panel exhibits: the shelf straight from the CMS fields of the catalogue (carving set and onShelf)
 * plus, only when the caller passes them (the dev-only demonstration), the explicit assignments. The demonstration
 * never overrides a real assignment: a project already on the shelf keeps its place and its carving.
 */
export function shelfForPanel(objects: readonly ProjectObject[], assignments: readonly ShelfAssignment[] = []): ProjectObject[] {
  if (assignments.length === 0) return shelfSelection(objects);
  // A carving a real project already holds is not offered again: dressing an earlier project with it would take the plaza from the real one.
  const held = new Set(shelfSelection(objects).map((object) => object.carving));
  const assigned = new Map(assignments.filter((assignment) => !held.has(assignment.carving)).map((assignment) => [assignment.slug, assignment]));
  const dressed = objects.map((object) => {
    const assignment = assigned.get(object.slug);
    if (!assignment || object.carving !== null) return object;
    return { ...object, carving: assignment.carving, onShelf: assignment.onShelf ?? true };
  });
  return shelfSelection(dressed);
}
