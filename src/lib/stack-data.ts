// Stack bento, as in the accepted artboard: each tool is tied to the project where it is used.
// Icons come from simple-icons through getTechBrand; Swing has no brand icon and carries its own glyph.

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
      { name: 'WebGL', note: 'Muelle hecho a mano' },
    ],
  },
] satisfies readonly StackGroup[];
