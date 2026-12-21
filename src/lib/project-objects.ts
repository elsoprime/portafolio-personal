import { projectBadge } from '@/lib/projects-view';
import type { Artifact, Project } from '@/types/content';
import type { ObjectKind, ProjectObject } from '@/types/house';

/**
 * Each project lives in an object of the Proyectos house (S6). Strapi's `artifact` picks the object; a project without
 * one gets a neutral object, so a new project never breaks the panel.
 */

export const DEFAULT_OBJECT_NAMES = {
  libro: 'Libro de registros',
  diario: 'Diario enmarcado',
  botella: 'Muelle en una botella',
  neutral: 'Objeto del muelle',
} as const satisfies Record<ObjectKind, string>;

export function objectKind(artifact: Artifact | null): ObjectKind {
  return artifact ?? 'neutral';
}

/** The projects as objects, in CMS order (ties by id), without touching the input. The object name is Strapi's `objectName`, else the default of its kind. */
export function projectObjects(projects: readonly Project[]): ProjectObject[] {
  return [...projects]
    .sort((a, b) => a.order - b.order || a.id - b.id)
    .map((project) => {
      const kind = objectKind(project.artifact);
      return {
        slug: project.slug,
        title: project.title,
        status: projectBadge(project.tags, project.category),
        excerpt: project.excerpt,
        description: project.description,
        tech: project.tech,
        github: project.github,
        live: project.live,
        previewUrl: project.previewUrl,
        kind,
        objectName: project.objectName ?? DEFAULT_OBJECT_NAMES[kind],
        carving: project.carving,
        onShelf: project.onShelf,
      };
    });
}

/** Slug of the project before (`-1`) or after (`1`) `current`, wrapping around; null when `current` is not in the list. */
export function adjacentProject(slugs: readonly string[], current: string, step: 1 | -1): string | null {
  const at = slugs.indexOf(current);
  if (at < 0) return null;
  return slugs[(at + step + slugs.length) % slugs.length] ?? null;
}
