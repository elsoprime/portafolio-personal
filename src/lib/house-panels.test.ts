import { describe, expect, it } from 'vitest';
import { buildHousePanels } from './house-panels';
import { ProjectSchema, PhotoSchema, ExperienceSchema } from './strapi-schemas';
import projectsFixture from './__fixtures__/projects.json';
import photosFixture from './__fixtures__/photos.json';
import experiencesFixture from './__fixtures__/experiences.json';
import type { Experience, Photo, Profile, Project } from '@/types/content';

const projects: Project[] = projectsFixture.data.map((row) => ProjectSchema.parse(row));
const photos: Photo[] = photosFixture.data.map((row) => PhotoSchema.parse(row));
const experiences: Experience[] = experiencesFixture.data.map((row) => ExperienceSchema.parse(row));

const profile: Pick<Profile, 'about' | 'hobbies' | 'githubUrl' | 'displayName'> = {
  displayName: 'Esteban Leonardo',
  about: 'Soy Esteban Leonardo, desarrollador full stack en Ancud.',
  hobbies: ['fotografía', 'videojuegos'],
  githubUrl: 'https://github.com/elsoprime',
};
const SECTIONS = ['sobre-mi', 'stack', 'proyectos', 'trayectoria', 'contacto'];

const full = () => buildHousePanels({ profile, projects, myths: [], photos, experiences, sectionIds: SECTIONS });

describe('buildHousePanels', () => {
  it('lists only published myth names while retaining projects for direct console access', () => {
    const myths = [
      { id: 3, documentId: 'c', figura: 'camahueto' as const, nombre: 'Camahueto', origen: 'Origen', impacto: 'Impacto', publishedAt: '2026-01-01' },
      { id: 1, documentId: 't', figura: 'trauco' as const, nombre: 'Trauco', origen: 'Origen', impacto: 'Impacto', publishedAt: '2026-01-01' },
    ];
    const [panel] = buildHousePanels({ profile, projects, photos, experiences, myths, sectionIds: SECTIONS });
    expect(panel?.summary).toEqual(['• Camahueto', '• Trauco']);
    expect(panel?.kind === 'projects' && panel.projects).toHaveLength(projects.length);
    expect(panel?.kind === 'projects' && panel.myths).toEqual(['Camahueto', 'Trauco']);
    const [empty] = buildHousePanels({ profile, projects, photos, experiences, myths: [], sectionIds: SECTIONS });
    expect(empty?.kind === 'projects' && empty.myths).toEqual([]);
    expect(empty?.summary.join(' ')).not.toContain(projects[0]?.title);
  });

  it('builds the four houses in order, with the hero labels', () => {
    const panels = full();
    expect(panels.map((panel) => [panel.index, panel.id, panel.title, panel.casa])).toEqual([
      [0, 'proyectos', 'Mitos de Chiloé', 'casa roja'],
      [1, 'sobre-mi', 'Sobre mí', 'casa amarilla'],
      [2, 'galeria', 'Galería', 'casa turquesa'],
      [3, 'contacto', 'Contacto', 'casa verde'],
    ]);
  });

  it('retains project details for direct console access while the myth summary is empty', () => {
    const [panel] = full();
    expect(panel?.kind).toBe('projects');
    if (panel?.kind !== 'projects') return;
    expect(panel.projects).toHaveLength(projects.length);
    const first = panel.projects[0];
    expect(first).toMatchObject({ slug: projects[0]?.slug, title: projects[0]?.title, status: 'Prototipo', excerpt: projects[0]?.excerpt, kind: 'libro', objectName: 'Libro de registros' });
    expect(panel.summary).toEqual(['Aún no hay mitos publicados.']);
    expect(panel.anchor).toBe('proyectos');
  });

  it('keeps the project catalogue empty and reports no published myths', () => {
    const [panel] = buildHousePanels({ profile, projects: [], myths: [], photos, experiences, sectionIds: SECTIONS });
    expect(panel?.kind === 'projects' && panel.projects).toEqual([]);
    expect(panel?.summary).toEqual(['Aún no hay mitos publicados.']);
  });

  it('Sobre mí carries the about text, the trajectory (oldest first) and the hobbies', () => {
    const panel = full()[1];
    expect(panel?.kind).toBe('about');
    if (panel?.kind !== 'about') return;
    expect(panel.about).toBe(profile.about);
    expect(panel.hobbies).toEqual(['fotografía', 'videojuegos']);
    expect(panel.trajectory).toEqual([{ period: 'mar 2024 — actualidad', role: 'Desarrollador Full Stack', company: 'Empresa Ejemplo' }]);
    expect(panel.summary).toEqual([profile.about, 'Trayectoria: mar 2024 — actualidad · Desarrollador Full Stack en Empresa Ejemplo', 'Hobbies: fotografía · videojuegos']);
  });

  it('Sobre mí invents nothing when the profile has no about, no hobbies and there are no experiences', () => {
    const panel = buildHousePanels({ profile: { ...profile, about: undefined, hobbies: [] }, projects, myths: [], photos, experiences: [], sectionIds: SECTIONS })[1];
    expect(panel?.kind === 'about' && [panel.about, panel.trajectory, panel.hobbies]).toEqual([undefined, [], []]);
    expect(panel?.summary).toEqual(['Aún no hay más información publicada.']);
  });

  it('Galería lists the photo titles and places with their image', () => {
    const panel = full()[2];
    expect(panel?.kind).toBe('gallery');
    if (panel?.kind !== 'gallery') return;
    expect(panel.photos).toEqual([{ id: 1, title: 'Amanecer en el muelle', place: 'Dalcahue', alt: 'Muelle de madera con bruma al amanecer', imageUrl: photos[0]?.imageUrl }]);
    expect(panel.summary).toEqual(['• Amanecer en el muelle · Dalcahue']);
    expect(panel.anchor).toBe('fotos');
  });

  it('Galería has an empty state, and links to Sobre mí while the page has no photo section', () => {
    const panel = buildHousePanels({ profile, projects, myths: [], photos: [], experiences, sectionIds: SECTIONS })[2];
    expect(panel?.kind === 'gallery' && panel.photos).toEqual([]);
    expect(panel?.kind === 'gallery' && panel.empty).toBe('Aún no hay fotos publicadas. Pronto las vas a ver aquí.');
    expect(panel?.summary).toEqual(['Aún no hay fotos publicadas.']);
    expect(panel?.anchor).toBe('sobre-mi');
  });

  it('Contacto is the GitHub link only', () => {
    const panel = full()[3];
    expect(panel?.kind === 'contact' && panel.github).toEqual({ label: 'github.com/elsoprime', href: 'https://github.com/elsoprime' });
    expect(panel?.summary).toEqual(['GitHub: github.com/elsoprime']);
    expect(panel?.anchor).toBe('contacto');
  });

  it('Contacto without a GitHub url has no link and no section to go to', () => {
    const panel = buildHousePanels({ profile: { ...profile, githubUrl: undefined }, projects, myths: [], photos, experiences, sectionIds: ['sobre-mi'] })[3];
    expect(panel?.kind === 'contact' && panel.github).toBeUndefined();
    expect(panel?.summary).toEqual(['Aún no hay enlaces publicados.']);
    expect(panel?.anchor).toBe('sobre-mi');
  });

  it('never carries a mail or LinkedIn contact (D3)', () => {
    expect(JSON.stringify(full())).not.toMatch(/mailto|linkedin|@gmail/i);
  });
});
