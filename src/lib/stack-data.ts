// The Stack wall (lámina v3): each tool is tied to the projects where it is used (its note, « · »-separated).
// The mark burned into its tejuela is the Simple Icons one (getTechBrand); Swing and the AI illustration have none and carry a monogram.

export type StackGroupId = 'front' | 'back' | 'cms' | 'desk' | 'site';

export type StackTile = {
  name: string;
  /** The projects, separated by « · » (the back of the tejuela lists them). */
  note: string;
  /** Monogram burned instead of a brand mark, for a tool Simple Icons does not have. */
  glyph?: string;
};

export type StackGroup = {
  id: StackGroupId;
  title: string;
  subtitle: string;
  tiles: StackTile[];
};

export const STACK_GROUPS = [
  {
    id: 'front',
    title: 'Frontend',
    subtitle: 'Interfaces y sitios',
    tiles: [
      { name: 'Next.js', note: 'SaaS · este portafolio' },
      { name: 'TypeScript', note: 'SaaS (frontend y API)' },
      { name: 'Tailwind CSS', note: 'SaaS · Selgesur' },
      { name: 'Astro', note: 'Selgesur (sitio)' },
    ],
  },
  {
    id: 'back',
    title: 'Backend',
    subtitle: 'APIs y datos',
    tiles: [
      { name: 'Node.js', note: 'SaaS (API REST)' },
      { name: 'Express', note: 'SaaS (API REST)' },
      { name: 'MongoDB', note: 'SaaS (datos)' },
    ],
  },
  {
    id: 'cms',
    title: 'Contenido',
    subtitle: 'CMS headless',
    tiles: [
      { name: 'Strapi', note: 'este portafolio' },
      { name: 'WordPress', note: 'Selgesur (contenido)' },
    ],
  },
  {
    id: 'desk',
    title: 'Escritorio',
    subtitle: 'Donde empecé',
    tiles: [
      { name: 'Java', note: 'demos de operaciones' },
      { name: 'Swing', note: 'aplicación veterinaria', glyph: 'Sw' },
    ],
  },
  {
    id: 'site',
    title: 'Este sitio',
    subtitle: 'Lo que estás viendo',
    tiles: [
      { name: 'Next.js', note: 'este portafolio (páginas e ISR)' },
      { name: 'Strapi', note: 'este portafolio (contenido editable)' },
      // The hero scene is an AI illustration edited by the owner (D13), not a Blender render.
      { name: 'Ilustración IA', note: 'este portafolio (escena editada por mí)', glyph: 'IA' },
    ],
  },
] satisfies readonly StackGroup[];

/** Projects a tool is used in: its note lists them separated by « · » («SaaS · este portafolio» is two). The back of its tejuela shows it. */
export function projectCount(tile: StackTile): number {
  return tile.note.split(' · ').length;
}

/** The projects of the note as the back of the tejuela writes them: «SaaS, este portafolio». */
export function projectNames(tile: StackTile): string {
  return tile.note.split(' · ').join(', ');
}

export function projectCountLabel(count: number): string {
  return `${count} ${count === 1 ? 'proyecto' : 'proyectos'}`;
}
