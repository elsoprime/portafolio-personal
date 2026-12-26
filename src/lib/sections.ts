// Home page sections, in artboard order. The navbar links to the ones that are rendered.
// Each keeps its number when another one is hidden; Contacto is «_», the terminal cursor (fix-puerta-retrato L18).
const SECTION_DEFS = [
  { id: 'sobre-mi', label: 'Sobre mí', num: '01.' },
  { id: 'stack', label: 'Stack', num: '02.' },
  { id: 'proyectos', label: 'Proyectos', num: '03.' },
  { id: 'trayectoria', label: 'Trayectoria', num: '04.' },
  { id: 'contacto', label: 'Contacto', num: '_' },
] as const;

export type SectionId = (typeof SECTION_DEFS)[number]['id'];

export type NavSection = { id: SectionId; label: string; num: string };

type SectionAvailability = {
  /** Trayectoria is hidden while there are no experiences. */
  hasExperiences: boolean;
  /** Contacto is GitHub only, so it needs `profile.githubUrl`. */
  hasGithub: boolean;
};

/** Sections to render and link, in order, with their fixed numbers (01. to 04., «_» for Contacto). */
export function visibleSections({ hasExperiences, hasGithub }: SectionAvailability): NavSection[] {
  return SECTION_DEFS.filter((section) => {
    if (section.id === 'trayectoria') return hasExperiences;
    if (section.id === 'contacto') return hasGithub;
    return true;
  }).map((section) => ({ ...section }));
}
