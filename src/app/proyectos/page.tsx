import type { Metadata, ResolvingMetadata } from 'next';
import Link from 'next/link';
import { SiteFrame } from '@/components/layout/site-frame';
import { ProjectCard } from '@/components/projects/project-card';
import { Section } from '@/components/section';
import { parseCategory } from '@/lib/project-category';
import { categoryLabel } from '@/lib/projects-view';
import { SITE_NAME } from '@/lib/site';
import { getProjects } from '@/lib/strapi';

const LEAD = 'Implementaciones reales enfocadas en rendimiento, UX y arquitectura mantenible.';

// One canonical for every ?category= filter: they are views of this page, not separate pages.
export async function generateMetadata(_props: unknown, parent: ResolvingMetadata): Promise<Metadata> {
  const { openGraph } = await parent;
  return {
    title: 'Proyectos',
    description: `Proyectos de ${SITE_NAME}. ${LEAD}`,
    alternates: { canonical: '/proyectos' },
    openGraph: { ...openGraph, url: '/proyectos' },
  };
}

export default async function ProyectosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const selected = parseCategory((await searchParams).category);
  const projects = await getProjects();
  const categories = Array.from(new Set(projects.map((project) => project.category)));
  const visible = selected ? projects.filter((project) => project.category === selected) : projects;

  return (
    <SiteFrame>
      <div className='content' id='contenido'>
        <Section id='proyectos' kicker='ls /proyectos' title='Proyectos'>
          <p className='lead' style={{ marginBottom: 22 }}>
            {LEAD}
          </p>
          {categories.length > 1 ? (
            <nav className='project-filters' aria-label='Filtrar por categoría'>
              <Link className='pill' href='/proyectos' aria-current={selected === null ? 'true' : undefined}>
                Todos
              </Link>
              {categories.map((category) => (
                <Link
                  className='pill'
                  key={category}
                  href={`/proyectos?category=${encodeURIComponent(category)}`}
                  aria-current={selected === category ? 'true' : undefined}
                >
                  {categoryLabel(category)}
                </Link>
              ))}
            </nav>
          ) : null}
          {visible.length > 0 ? (
            <div className='project-grid stagger'>
              {visible.map((project, index) => (
                <ProjectCard key={project.id} project={project} index={index} />
              ))}
            </div>
          ) : (
            <p className='lead'>
              {projects.length > 0
                ? 'No hay proyectos en esta categoría.'
                : 'Pronto vas a encontrar mis proyectos en esta sección.'}
            </p>
          )}
        </Section>
      </div>
    </SiteFrame>
  );
}
