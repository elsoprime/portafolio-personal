import Link from 'next/link';
import { ProjectCard } from '@/components/projects/project-card';
import { Section } from '@/components/section';
import type { Project } from '@/types/content';

const HOME_PROJECTS = 3;

/** The owner's painting of the palafitos at sunset (scripts/secciones-assets.mjs), 1493 x 640 at the source. */
const BAND_WIDTHS = [780, 1200, 1440];
const bandSrcSet = (format: 'avif' | 'webp') => BAND_WIDTHS.map((width) => `/secciones/atardecer-${width}.${format} ${width}w`).join(', ');
/** Full width on desktop; on a phone the band is 320 px tall, so the painting covers it about 750 px wide. */
const BAND_SIZES = '(max-width: 900px) 750px, 100vw';

export function ProjectsSection({ projects }: { projects: Project[] }) {
  return (
    <Section id='proyectos' kicker='ls proyectos/' title='Proyectos'>
      {projects.length > 0 ? (
        <>
          <div className='project-grid stagger'>
            {projects.slice(0, HOME_PROJECTS).map((project, index) => (
              <ProjectCard key={project.id} project={project} index={index} />
            ))}
          </div>
          <Link className='more-link' href='/proyectos'>
            Ver todos los proyectos →
          </Link>
        </>
      ) : (
        <p className='lead'>Pronto vas a encontrar mis proyectos en esta sección.</p>
      )}
      {/* The sunset between the afternoon of Proyectos and the night below (T3, A): decorative, no text on it, below the fold so lazy. */}
      <div className='horizon' aria-hidden='true'>
        <picture>
          <source type='image/avif' srcSet={bandSrcSet('avif')} sizes={BAND_SIZES} />
          <img
            className='reveal'
            src='/secciones/atardecer-1440.webp'
            srcSet={bandSrcSet('webp')}
            sizes={BAND_SIZES}
            width={1440}
            height={617}
            alt=''
            loading='lazy'
            decoding='async'
          />
        </picture>
      </div>
    </Section>
  );
}
