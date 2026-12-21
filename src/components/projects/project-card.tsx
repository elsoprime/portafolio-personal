import Image from 'next/image';
import { TechLogo } from '@/components/tech-logo';
import { cssVars } from '@/lib/css-vars';
import { projectBadge, projectInitials } from '@/lib/projects-view';
import type { Project } from '@/types/content';

// Colors of the illustrative card (artboard), cycled by position.
const ILLUSTRATIVE_PALETTE = [
  { m1: '#2b1d5c', m2: '#06d6a0' },
  { m1: '#5c3a12', m2: '#ffb36b' },
  { m1: '#0c3b3f', m2: '#a78bfa' },
] as const;

export function ProjectCard({ project, index }: { project: Project; index: number }) {
  const palette = ILLUSTRATIVE_PALETTE[index % ILLUSTRATIVE_PALETTE.length] ?? ILLUSTRATIVE_PALETTE[0];

  return (
    <article className='project-card' style={cssVars({ '--i': index })}>
      {project.previewUrl ? (
        <div className='project-media has-image'>
          <Image
            src={project.previewUrl}
            alt={`Captura de ${project.title}`}
            fill
            sizes='(max-width: 900px) 100vw, 380px'
          />
        </div>
      ) : (
        // D2: no real screenshot yet, so the illustrative layout, labelled as such.
        <div className='project-media' style={cssVars({ '--m1': palette.m1, '--m2': palette.m2 })} aria-hidden='true'>
          <span>{projectInitials(project.title)}</span>
          <small>Vista ilustrativa</small>
        </div>
      )}
      <div className='project-body'>
        <span className='project-badge'>{projectBadge(project.tags, project.category)}</span>
        <h3 className='project-title'>{project.title}</h3>
        <p className='project-excerpt'>{project.excerpt}</p>
        {project.tech.length > 0 ? (
          <ul className='tech-list' aria-label='Tecnologías'>
            {project.tech.map((item) => (
              <li className='tech' key={item}>
                <TechLogo name={item} />
                {item}
              </li>
            ))}
          </ul>
        ) : null}
        {project.github || project.live ? (
          <div className='view-links'>
            {project.github ? (
              <a href={project.github} target='_blank' rel='noreferrer'>
                Repositorio ↗
              </a>
            ) : null}
            {project.live ? (
              <a href={project.live} target='_blank' rel='noreferrer'>
                Sitio ↗
              </a>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}
