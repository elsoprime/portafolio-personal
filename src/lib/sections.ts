// Home page sections, in artboard order. The navbar links to the ones that are rendered.
const SECTION_DEFS = [
  { id: 'sobre-mi', label: 'Sobre mí' },
  { id: 'stack', label: 'Stack' },
  { id: 'proyectos', label: 'Proyectos' },
  { id: 'trayectoria', label: 'Trayectoria' },
  { id: 'contacto', label: 'Contacto' },
] as const;

export type SectionId = (typeof SECTION_DEFS)[number]['id'];

export type NavSection = { id: SectionId; label: string; num: string };

type SectionAvailability = {
  /** Trayectoria is hidden while there are no experiences. */
  hasExperiences: boolean;
  /** Contacto is GitHub only, so it needs `profile.githubUrl`. */
  hasGithub: boolean;
};

/** Sections to render and link, numbered 01., 02. ... except Contacto, which uses "_" (artboard). */
export function visibleSections({ hasExperiences, hasGithub }: SectionAvailability): NavSection[] {
  const visible = SECTION_DEFS.filter((section) => {
    if (section.id === 'trayectoria') return hasExperiences;
    if (section.id === 'contacto') return hasGithub;
    return true;
  });
  let counter = 0;
  return visible.map((section) => {
    if (section.id === 'contacto') return { ...section, num: '_' };
    counter += 1;
    return { ...section, num: `${String(counter).padStart(2, '0')}.` };
  });
}
