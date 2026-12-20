import Link from 'next/link';
import { SiteFrame } from '@/components/layout/site-frame';
import { ProjectCard } from '@/components/projects/project-card';
import { Section } from '@/components/section';
import { parseCategory } from '@/lib/project-category';
import { categoryLabel } from '@/lib/projects-view';
import { getProjects } from '@/lib/strapi';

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
            Implementaciones reales enfocadas en rendimiento, UX y arquitectura mantenible.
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
