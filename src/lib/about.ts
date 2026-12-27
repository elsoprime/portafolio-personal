import type { Profile } from '@/types/content';

export type AboutSegment = { text: string; kind: 'text' | 'name' | 'highlight' };

const HIGHLIGHTS = ['full stack', 'código y diseño'];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Splits the `about` paragraph so the name is bold and the key phrases are highlighted (artboard). */
export function highlightAbout(about: string, name: string): AboutSegment[] {
  const phrases = [name, ...HIGHLIGHTS].filter((phrase) => phrase.length > 0);
  const pattern = new RegExp(`(${phrases.map(escapeRegExp).join('|')})`, 'i');
  return about
    .split(pattern)
    .filter((text) => text.length > 0)
    .map((text): AboutSegment => {
      if (text.toLowerCase() === name.toLowerCase()) return { text, kind: 'name' };
      if (HIGHLIGHTS.includes(text.toLowerCase())) return { text, kind: 'highlight' };
      return { text, kind: 'text' };
    });
}

export type WhoamiRow = { label: string; value: string };

/** `whoami --resumen` rows. Only profile data plus the fixed place and focus of the artboard. */
export function whoamiRows(profile: Pick<Profile, 'headline' | 'hobbies'>): WhoamiRow[] {
  const rows: WhoamiRow[] = [
    { label: 'rol', value: profile.headline.toLowerCase() },
    { label: 'base', value: 'Ancud, Chiloé' },
    { label: 'enfoque', value: 'código + diseño' },
  ];
  if (profile.hobbies.length > 0) {
    rows.push({ label: 'fuera del editor', value: profile.hobbies.join(' · ') });
  }
  return rows;
}

export type AboutCard = {
  /** File name shown in the window bar (`~/sobre-mi/<file>.md`). */
  file: string;
  command: string;
  tag?: string;
  title: string;
  text?: string;
};

export const ABOUT_CARDS: AboutCard[] = [
  {
    file: 'productos.md',
    command: 'cat productos.md',
    tag: 'SaaS',
    title: 'Productos completos',
    text: 'La interfaz y la API del mismo sistema, como en el prototipo SaaS.',
  },
  {
    file: 'contenido.md',
    command: 'cat contenido.md',
    tag: 'CMS',
    title: 'Contenido sin tocar código',
    text: 'Sitios conectados a un CMS headless: WordPress en Selgesur, Strapi en este portafolio.',
  },
  {
    file: 'interfaces.md',
    command: 'cat interfaces.md',
    tag: 'Ilustración IA',
    title: 'Interfaces con carácter',
    text: 'Una ilustración generada con IA y editada por mí, con hora y clima reales de Ancud.',
  },
];

const SLUG_MAX = 24;

function slugify(value: string): string {
  const full = value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (full.length <= SLUG_MAX) return full || 'nota';
  // Cut at the last whole word that fits; a single over-long word keeps the hard cut.
  const cut = full.slice(0, SLUG_MAX + 1);
  const lastDash = cut.lastIndexOf('-');
  const slug = lastDash > 0 ? cut.slice(0, lastDash) : full.slice(0, SLUG_MAX);
  return slug || 'nota';
}

/** Terminal cards: from the profile's `solve` list, or the artboard's three when it is empty. */
export function aboutCards(solve: readonly string[]): AboutCard[] {
  if (solve.length === 0) return ABOUT_CARDS;
  return solve.slice(0, 3).map((item) => {
    const [title = item, ...rest] = item.split(/:\s+/);
    const text = rest.join(': ');
    const slug = slugify(title);
    return {
      file: `${slug}.md`,
      command: `cat ${slug}.md`,
      title,
      ...(text ? { text } : {}),
    };
  });
}
