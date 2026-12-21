import type { HouseIndex } from '@/types/hero';
import type { Carving } from './content';

/** View models of the house panel and the console, built on the server from the Strapi content (`src/lib/house-panels.ts`). Plain data, safe to send to the client. */

export const HOUSE_IDS = ['proyectos', 'sobre-mi', 'galeria', 'contacto'] as const;
export type HouseId = (typeof HOUSE_IDS)[number];

/** Which illustrated object holds a project: the Strapi `artifact`, or a neutral one. */
export type ObjectKind = 'libro' | 'diario' | 'botella' | 'neutral';

export type ProjectObject = {
  slug: string;
  title: string;
  /** Badge: "Prototipo", "En construcción" or the category. */
  status: string;
  excerpt: string;
  description: string | undefined;
  tech: string[];
  github: string | undefined;
  live: string | undefined;
  /** Real screenshot (D2); without it the detail shows the illustrative layout, labelled. */
  previewUrl: string | undefined;
  kind: ObjectKind;
  objectName: string;
  /** Optional mythological carving of the cocina repisa (S3): Strapi's `carving`, null when not assigned; separate from `kind`. */
  carving: Carving | null;
  /** Editorial exhibition on the cocina shelf (S3): Strapi's `onShelf`, false by default; separate from `kind` and `featured`. */
  onShelf: boolean;
};

export type PanelPhoto = { id: number; title: string; place?: string; alt: string; imageUrl: string };

export type TrajectoryItem = { period: string; role: string; company: string };

type PanelBase = {
  index: HouseIndex;
  id: HouseId;
  /** "casa roja": the house on the render, for the eyebrow and the console. */
  casa: string;
  title: string;
  intro: string;
  /** Page section "Ver sección completa" goes to, or null when the page has none for this house. */
  anchor: string | null;
  /** The lines `cat <casa>` prints in the console. */
  summary: string[];
};

export type HousePanel =
  | (PanelBase & { kind: 'projects'; projects: ProjectObject[]; empty: string })
  | (PanelBase & { kind: 'about'; about: string | undefined; trajectory: TrajectoryItem[]; hobbies: string[] })
  | (PanelBase & { kind: 'gallery'; photos: PanelPhoto[]; empty: string })
  | (PanelBase & { kind: 'contact'; github: { label: string; href: string } | undefined });
