import Link from 'next/link';
import { ProjectCard } from '@/components/projects/project-card';
import { Section } from '@/components/section';
import type { Project } from '@/types/content';

const HOME_PROJECTS = 3;

/** Proyectos on the home: part of the walk through the hours, with the second band after it (the iglesia scene), unlike /proyectos. */
export function ProjectsSection({ projects }: { projects: Project[] }) {
  return (
    <Section id='proyectos' kicker='ls proyectos/' title='Proyectos' walk>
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
    </Section>
  );
}
