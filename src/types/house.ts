import type { HouseIndex } from '@/types/hero';

/** View models of the house panel and the console, built on the server from the Strapi content (`src/lib/house-panels.ts`). Plain data, safe to send to the client. */

export const HOUSE_IDS = ['proyectos', 'sobre-mi', 'galeria', 'contacto'] as const;
export type HouseId = (typeof HOUSE_IDS)[number];

export type PanelProject = {
  slug: string;
  title: string;
  status: string;
  excerpt: string;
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
  | (PanelBase & { kind: 'projects'; projects: PanelProject[]; empty: string })
  | (PanelBase & { kind: 'about'; about: string | undefined; trajectory: TrajectoryItem[]; hobbies: string[] })
  | (PanelBase & { kind: 'gallery'; photos: PanelPhoto[]; empty: string })
  | (PanelBase & { kind: 'contact'; github: { label: string; href: string } | undefined });
