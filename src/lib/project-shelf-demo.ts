import { SHELF_CARVINGS, type ShelfAssignment } from './project-shelf';
import type { ProjectObject } from '@/types/house';

/**
 * Datos explícitos solo para pruebas (L4, S4): «Asignarlo después en Strapi». No real assignment exists — the real
 * ones come from the CMS (T1). This development-only helper dresses the repisa with the first published projects so
 * the kitchen can be demonstrated populated without touching production data. It is the same pattern as the scene
 * override (`?hora=`/`?clima=`): parsed only in development, ignored in production builds. It fills only the plazas the CMS
 * leaves free, so a real assignment is never displaced and the demonstration is the same whatever the CMS holds.
 */

/** The dev-only query that asks for the demonstration shelf: `?repisa=demo`. */
const DEMO_PARAM = 'repisa';
const DEMO_VALUE = 'demo';

export function demoShelfAssignments({ search, objects, isDevelopment }: { search: string; objects: readonly ProjectObject[]; isDevelopment: boolean }): ShelfAssignment[] {
  if (!isDevelopment) return [];
  // The caller passes `window.location.search` ("?repisa=demo") or a path with it ("/?repisa=demo"): only the
  // query string is parameters.
  const query = search.slice(Math.max(search.indexOf('?'), 0).valueOf() + (search.includes('?') ? 1 : 0));
  const params = new URLSearchParams(query);
  const raw = params.get(DEMO_PARAM)?.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (raw !== DEMO_VALUE) return [];
  // Only what the CMS leaves free: the carvings no real project stands on, dressed on projects with no carving of their own.
  const taken = new Set(objects.flatMap((object) => (object.carving !== null && object.onShelf ? [object.carving] : [])));
  const free = SHELF_CARVINGS.filter((carving) => !taken.has(carving));
  const unassigned = objects.filter((object) => object.carving === null);
  return free.flatMap((carving, index) => {
    const object = unassigned[index];
    return object ? [{ slug: object.slug, carving, onShelf: true }] : [];
  });
}
