import Image from 'next/image';
import Link from 'next/link';
import { Reveal } from '@/components/motion/reveal';
import { TechLogo } from '@/components/tech-logo';
import { SiteFrame } from '@/components/site-frame';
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

  const categories = Array.from(
    new Set(projects.map((project) => project.category).filter(Boolean)),
  );

  const filteredProjects =
    selectedCategory === 'all'
      ? projects
      : projects.filter((project) => project.category === selectedCategory);

  return (
    <SiteFrame>
      <Reveal>
        <section className='subpage-hero'>
          <p className='kicker'>~$ ls /proyectos</p>
          <h1 className='title compact'>Proyectos</h1>
          <p className='subcopy'>
            Implementaciones reales enfocadas en rendimiento, UX y arquitectura mantenible.
          </p>
        </section>
      </Reveal>

      <Reveal delay={0.08}>
        <section className='project-filters'>
          <Link
            className={`filter-pill ${selectedCategory === 'all' ? 'active' : ''}`.trim()}
            href='/proyectos'
          >
            Todos
          </Link>
          {categories.map((category) => (
            <Link
              className={`filter-pill ${selectedCategory === category ? 'active' : ''}`.trim()}
              key={category}
              href={`/proyectos?category=${encodeURIComponent(category)}`}
            >
              {categoryLabels[category] ?? category}
            </Link>
          ))}
        </section>
      </Reveal>

      <Reveal delay={0.12}>
        <section className='projects'>
          {filteredProjects.length > 0 ? (
            <div className='project-grid'>
              {filteredProjects.map((project, idx) => (
                <Reveal key={project.id} delay={0.05 * idx}>
                  <article
                    className={`project-card ${project.featured ? 'featured' : ''}`.trim()}
                  >
                    <div className='project-card-header'>
                      <span className='project-badge'>
                        {categoryLabels[project.category] ?? project.category}
                      </span>
                    </div>
                    <div className='project-media'>
                      {project.thumbnailUrl ? (
                        <Image
                          className='project-thumb'
                          src={project.thumbnailUrl}
                          alt={`Preview de ${project.title}`}
                          width={960}
                          height={540}
                        />
                      ) : (
                        <div className='project-thumb-fallback' aria-hidden='true'>
                          <span className='project-fallback-label'>PREVIEW</span>
                        </div>
                      )}
                    </div>
                    <h2 className='project-title'>{project.title}</h2>
                    <p className='project-excerpt'>{project.excerpt}</p>

                    <div className='tech-list'>
                      {project.tech.slice(0, 6).map((item) => (
                        <span className='tech' key={`${project.id}-${item}`}>
                          <TechLogo name={item} />
                          {item}
                        </span>
                      ))}
                    </div>

                    {project.tags.length > 0 && (
                      <div className='tech-list'>
                        {project.tags.slice(0, 3).map((tag) => (
                          <span className='tech' key={`${project.id}-tag-${tag}`}>
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </article>
                </Reveal>
              ))}
            </div>
          ) : (
            <article className='project-card'>
              <h2 className='project-title'>Sin proyectos en esta categoría</h2>
              <p className='project-excerpt'>
                {projects.length > 0
                  ? 'Probá con otro filtro para ver más proyectos.'
                  : 'Pronto vas a encontrar mis proyectos en esta sección.'}
              </p>
            </article>
          )}
        </section>
      </Reveal>
    </SiteFrame>
  );
}
