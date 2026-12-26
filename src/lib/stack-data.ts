// Stack bento, as in the accepted artboard: each tool is tied to the project where it is used.
// Icons come from simple-icons through getTechBrand; Swing and the AI illustration have no brand icon and carry their own glyph.

export type StackGroupId = 'front' | 'back' | 'cms' | 'desk' | 'site';

export type StackTile = {
  name: string;
  note: string;
  glyph?: { path: string; color: string };
};

export type StackGroup = {
  id: StackGroupId;
  title: string;
  subtitle: string;
  tiles: StackTile[];
};

const SWING_GLYPH = {
  path: 'M3 4h18a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm1 5v9h16V9H4zm1-3v1.5h1.5V6H5zm3 0v1.5h1.5V6H8z',
  color: 'var(--primary-light)',
};

/** A framed picture (frame, mountain and sun as one filled path): the hero scene is an AI illustration edited by the owner (D13), not a Blender render. */
const ILLUSTRATION_GLYPH = {
  path: 'M3 4h18a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM4 6v12h16V6zM5 17l4-5 3 3 2-2 5 4zM8.5 7.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 1 1 0-3z',
  color: 'var(--primary-light)',
};

export const STACK_GROUPS = [
  {
    id: 'front',
    title: 'Frontend',
    subtitle: 'Interfaces y sitios',
    tiles: [
      { name: 'Next.js', note: 'SaaS · este portafolio' },
      { name: 'TypeScript', note: 'Frontend y API del SaaS' },
      { name: 'Tailwind CSS', note: 'SaaS · Selgesur' },
      { name: 'Astro', note: 'Sitio Selgesur' },
    ],
  },
  {
    id: 'back',
    title: 'Backend',
    subtitle: 'APIs y datos',
    tiles: [
      { name: 'Node.js', note: 'API REST del SaaS' },
      { name: 'Express', note: 'API REST del SaaS' },
      { name: 'MongoDB', note: 'Datos del SaaS' },
    ],
  },
  {
    id: 'cms',
    title: 'Contenido',
    subtitle: 'CMS headless',
    tiles: [
      { name: 'Strapi', note: 'Este portafolio' },
      { name: 'WordPress', note: 'Contenido de Selgesur' },
    ],
  },
  {
    id: 'desk',
    title: 'Escritorio',
    subtitle: 'Donde empecé',
    tiles: [
      { name: 'Java', note: 'Demos de operaciones' },
      { name: 'Swing', note: 'Aplicación veterinaria', glyph: SWING_GLYPH },
    ],
  },
  {
    id: 'site',
    title: 'Este sitio',
    subtitle: 'Lo que estás viendo',
    tiles: [
      { name: 'Next.js', note: 'Páginas e ISR' },
      { name: 'Strapi', note: 'Contenido editable' },
      { name: 'Ilustración IA', note: 'Escena editada por mí', glyph: ILLUSTRATION_GLYPH },
    ],
  },
] satisfies readonly StackGroup[];

/** Projects a tool is used in: its note lists them separated by « · » («SaaS · este portafolio» is two). The back of its tejuela shows it. */
export function projectCount(tile: StackTile): number {
  return tile.note.split(' · ').length;
}

export function projectCountLabel(count: number): string {
  return `${count} ${count === 1 ? 'proyecto' : 'proyectos'}`;
}
