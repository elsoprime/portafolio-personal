import { z } from 'zod';
import type { Project, ProfileSkill } from '@/types/content';
import { STACK_GROUPS, type StackGroupId } from './stack-data';
import { getTechBrand } from './tech-brands';

/** The five course paints of the wall (PAINTS in stack-section.tsx); CMS courses rotate over them. */
export const PAINT_ORDER = ['front', 'back', 'cms', 'desk', 'site'] as const satisfies readonly StackGroupId[];

export type WallTile = {
  name: string;
  /** The level as the owner typed it; shown under the name on the front. */
  level?: string;
  /** Monogram burned instead of a brand mark. */
  glyph?: string;
  /** Titles of the projects that use it (the back of the tejuela). */
  projects: string[];
};

export type WallGroup = {
  id: string;
  title: string;
  subtitle: string;
  paintId: StackGroupId;
  tiles: WallTile[];
};

/**
 * One row of the wall as it is drawn (stack-filas-bajada): a course of its group, or the continuation of a group longer than a row on the
 * rows below. `first` carries the group's label; `start` is the position of its first tile in the group. Not parsed at runtime: rows are
 * built here from already-parsed data (no trust boundary); the unit test checks them against it.
 */
export const WallRowSchema = z.object({ key: z.string(), first: z.boolean(), start: z.number().int().nonnegative() });
export type WallRow = z.infer<typeof WallRowSchema> & { group: WallGroup; tiles: WallTile[] };

/** Tejuelas per row: the longest course of the fixed wall, the width it is drawn for. */
export const ROW_CAPACITY = Math.max(...STACK_GROUPS.map((group) => group.tiles.length));

/** The wall in rows: each group in order, its tiles in order, ROW_CAPACITY per row; a group that fits is one row, as before. */
export function wallRows(wall: readonly WallGroup[]): WallRow[] {
  return wall.flatMap((group) =>
    Array.from({ length: Math.ceil(group.tiles.length / ROW_CAPACITY) }, (_, row) => {
      const start = row * ROW_CAPACITY;
      return { key: `${group.id}-${row}`, first: row === 0, start, group, tiles: group.tiles.slice(start, start + ROW_CAPACITY) };
    }),
  );
}

/** Initials of a multi-word name, or the first two letters of a single word («Swing» → «Sw»). */
export function monogramOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length > 1) return words.slice(0, 2).map((word) => word.charAt(0).toUpperCase()).join('');
  const word = words[0] ?? '';
  return word.charAt(0).toUpperCase() + word.slice(1, 2).toLowerCase();
}

function fixedWall(): WallGroup[] {
  return STACK_GROUPS.map((group) => ({
    id: group.id,
    title: group.title,
    subtitle: group.subtitle,
    paintId: group.id,
    tiles: group.tiles.map((tile) => ({
      name: tile.name,
      ...('glyph' in tile ? { glyph: tile.glyph } : {}),
      projects: tile.note.split(' · '),
    })),
  }));
}

/**
 * The Stack wall from the profile's skills: one course per distinct `group` in order of first appearance, each tile with its level and the
 * published projects whose `tech` lists it (case-insensitive). Without skills it is today's fixed wall (STACK_GROUPS).
 */
export function buildStackWall(skills: readonly ProfileSkill[], projects: readonly Pick<Project, 'title' | 'tech'>[]): WallGroup[] {
  if (skills.length === 0) return fixedWall();
  const groups = new Map<string, WallTile[]>();
  for (const skill of skills) {
    const key = skill.group.trim() || 'Otras';
    const name = skill.name.trim();
    const level = skill.level.trim();
    const wanted = name.toLowerCase();
    const tile: WallTile = {
      name,
      ...(level ? { level } : {}),
      ...(getTechBrand(name) ? {} : { glyph: monogramOf(name) }),
      projects: projects.filter((project) => project.tech.some((tech) => tech.trim().toLowerCase() === wanted)).map((project) => project.title),
    };
    groups.set(key, [...(groups.get(key) ?? []), tile]);
  }
  return [...groups].map(([title, tiles], index) => ({
    id: `skills-${index}`,
    title,
    subtitle: 'Habilidades',
    paintId: PAINT_ORDER[index % PAINT_ORDER.length] ?? 'front',
    tiles,
  }));
}
