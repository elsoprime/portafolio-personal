import { chronological, formatPeriod } from '@/lib/experience-view';
import { HOUSE_TAGS, resolveTarget } from '@/lib/house-tags';
import { projectBadge } from '@/lib/projects-view';
import type { Experience, Photo, Profile, Project } from '@/types/content';
import type { HousePanel, PanelPhoto, PanelProject, TrajectoryItem } from '@/types/house';

/**
 * What each house shows, from the same server data as the page sections (S5, S11): only what Strapi has published, nothing
 * invented. The result is plain data for the client panel and the console (`cat <casa>` prints `summary`).
 */

type Input = {
  profile: Pick<Profile, 'about' | 'hobbies' | 'githubUrl' | 'displayName'>;
  projects: readonly Project[];
  photos: readonly Photo[];
  experiences: readonly Experience[];
  /** Ids of the home sections that are rendered (see `visibleSections`). */
  sectionIds: readonly string[];
};

const INTROS = {
  projects: 'Cada objeto de esta casa guarda un proyecto. Elige uno para abrirlo:',
  about: 'Quién construye este muelle.',
  gallery: 'Mi hobby es la fotografía. Estas fotos son mías.',
  contact: 'La radio está encendida. Mi trabajo público y lo que voy construyendo está en GitHub.',
} as const;

const NO_PROJECTS = 'Aún no hay proyectos publicados.';
const NO_PHOTOS = 'Aún no hay fotos publicadas.';
const NO_MORE_ABOUT = 'Aún no hay más información publicada.';
const NO_LINKS = 'Aún no hay enlaces publicados.';

const projectsOf = (projects: readonly Project[]): PanelProject[] =>
  projects.map((project) => ({ slug: project.slug, title: project.title, status: projectBadge(project.tags, project.category), excerpt: project.excerpt }));

const trajectoryOf = (experiences: readonly Experience[]): TrajectoryItem[] =>
  chronological(experiences).map((experience) => ({ period: formatPeriod(experience.startDate, experience.endDate), role: experience.role, company: experience.company }));

const photosOf = (photos: readonly Photo[]): PanelPhoto[] =>
  photos.map((photo) => ({ id: photo.id, title: photo.title, ...(photo.place ? { place: photo.place } : {}), alt: photo.alt, imageUrl: photo.imageUrl }));

export function buildHousePanels({ profile, projects, photos, experiences, sectionIds }: Input): [HousePanel, HousePanel, HousePanel, HousePanel] {
  const available = new Set<string>(sectionIds);
  if (photos.length > 0) available.add('fotos');
  const anchorOf = (index: 0 | 1 | 2 | 3): string | null => resolveTarget(HOUSE_TAGS[index].targets, (id) => available.has(id));
  const [proyectos, sobreMi, galeria, contacto] = HOUSE_TAGS;

  const panelProjects = projectsOf(projects);
  const trajectory = trajectoryOf(experiences);
  const panelPhotos = photosOf(photos);
  const github = profile.githubUrl ? { label: profile.githubUrl.replace(/^https?:\/\//, ''), href: profile.githubUrl } : undefined;

  const aboutSummary = [
    ...(profile.about ? [profile.about] : []),
    ...trajectory.map((item) => `Trayectoria: ${item.period} · ${item.role} en ${item.company}`),
    ...(profile.hobbies.length > 0 ? [`Hobbies: ${profile.hobbies.join(' · ')}`] : []),
  ];

  return [
    {
      kind: 'projects',
      ...base(proyectos, INTROS.projects, anchorOf(0), panelProjects.length > 0 ? panelProjects.map((project) => `• ${project.title} [${project.status}]`) : [NO_PROJECTS]),
      projects: panelProjects,
      empty: NO_PROJECTS,
    },
    {
      kind: 'about',
      ...base(sobreMi, INTROS.about, anchorOf(1), aboutSummary.length > 0 ? aboutSummary : [NO_MORE_ABOUT]),
      about: profile.about,
      trajectory,
      hobbies: [...profile.hobbies],
    },
    {
      kind: 'gallery',
      ...base(galeria, INTROS.gallery, anchorOf(2), panelPhotos.length > 0 ? panelPhotos.map((photo) => `• ${photo.title}${photo.place ? ` · ${photo.place}` : ''}`) : [NO_PHOTOS]),
      photos: panelPhotos,
      empty: `${NO_PHOTOS} Pronto las vas a ver aquí.`,
    },
    {
      kind: 'contact',
      ...base(contacto, INTROS.contact, anchorOf(3), github ? [`GitHub: ${github.label}`] : [NO_LINKS]),
      github,
    },
  ];
}

function base(tag: (typeof HOUSE_TAGS)[number], intro: string, anchor: string | null, summary: string[]) {
  return { index: tag.index, id: tag.id, casa: tag.casa, title: tag.title, intro, anchor, summary };
}
