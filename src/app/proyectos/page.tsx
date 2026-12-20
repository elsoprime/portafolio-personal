import Link from 'next/link';
import { Section } from '@/components/section';
import { SiteFrame } from '@/components/layout/site-frame';
import { TechLogo } from '@/components/tech-logo';
import { getProjects } from '@/lib/strapi';

const categoryLabels: Record<string, string> = {
  automation: 'Automatizacion',
  dashboard: 'Dashboard y Analitica',
  website: 'Website',
  ecommerce: 'E-commerce',
  internal_system: 'Sistema Interno',
  mobile: 'Movil',
};

export default async function ProyectosPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const params = await searchParams;
  const selectedCategory = params.category?.toLowerCase() ?? 'all';
  const projects = await getProjects();
  const categories = Array.from(new Set(projects.map((project) => project.category)));
  const filtered =
    selectedCategory === 'all' ? projects : projects.filter((project) => project.category === selectedCategory);

  return (
    <SiteFrame>
      <div className='content' id='contenido'>
        <Section id='proyectos' kicker='ls /proyectos' title='Proyectos'>
          <nav className='project-filters' aria-label='Filtrar por categoría'>
            <Link className='pill' href='/proyectos' aria-current={selectedCategory === 'all' ? 'true' : undefined}>
              Todos
            </Link>
            {categories.map((category) => (
              <Link
                className='pill'
                key={category}
                href={`/proyectos?category=${encodeURIComponent(category)}`}
                aria-current={selectedCategory === category ? 'true' : undefined}
              >
                {categoryLabels[category] ?? category}
              </Link>
            ))}
          </nav>
          <div className='project-grid'>
            {filtered.map((project) => (
              <article className='project-card' key={project.id}>
                <div className='project-body'>
                  <span className='project-badge'>{categoryLabels[project.category] ?? project.category}</span>
                  <h3 className='project-title'>{project.title}</h3>
                  <p className='project-excerpt'>{project.excerpt}</p>
                  <ul className='tech-list'>
                    {project.tech.map((item) => (
                      <li className='tech' key={item}>
                        <TechLogo name={item} />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </div>
        </Section>
      </div>
    </SiteFrame>
  );
}
