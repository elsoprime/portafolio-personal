import Image from 'next/image';
import { ProjectObjectArt } from '@/components/project-object-art';
import type { ProjectObject } from '@/types/house';

/** The project content shared by the house panel and the kitchen ficha: one markup, never duplicated (S1, S3). */

export function ProjectLinks({ project }: { project: ProjectObject }) {
  if (!project.github && !project.live) return null;
  return (
    <p className='hp-links'>
      {project.github ? (
        <a className='pill' href={project.github} target='_blank' rel='noreferrer'>
          Repositorio ↗
        </a>
      ) : null}
      {project.live ? (
        <a className='pill' href={project.live} target='_blank' rel='noreferrer'>
          Sitio ↗
        </a>
      ) : null}
    </p>
  );
}

/** The project opened inside its object: the real screenshot when there is one (D2), else the illustrative layout, labelled. `onBack` adds the panel's "back to the objects" button. */
export function ProjectDetail({ project, onBack }: { project: ProjectObject; onBack?: () => void }) {
  return (
    <>
      {project.previewUrl ? (
        <figure className='object-preview has-image'>
          <Image src={project.previewUrl} alt={`Captura de ${project.title}`} fill sizes='470px' />
        </figure>
      ) : (
        <figure className='object-preview' data-kind={project.kind}>
          <ProjectObjectArt kind={project.kind} className='object-art object-art-large' />
          <figcaption>Vista ilustrativa</figcaption>
        </figure>
      )}
      <div className='mini'>
        <span className='badge'>{project.status}</span>
        <p>{project.excerpt}</p>
      </div>
      {project.description ? <p>{project.description}</p> : null}
      {project.tech.length > 0 ? (
        <ul className='tech-list' aria-label='Tecnologías'>
          {project.tech.map((item) => (
            <li className='tech' key={item}>
              {item}
            </li>
          ))}
        </ul>
      ) : null}
      <ProjectLinks project={project} />
      {onBack ? (
        <p className='hp-links'>
          <button className='pill' type='button' onClick={onBack}>
            ← Volver a los objetos
          </button>
        </p>
      ) : null}
    </>
  );
}
