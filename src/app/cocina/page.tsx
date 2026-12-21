import type { Metadata } from 'next';
import { ProjectKitchen } from '@/components/project-kitchen';
import { projectObjects } from '@/lib/project-objects';
import { getProjects } from '@/lib/strapi';

export const metadata: Metadata = {
  title: 'La cocina',
  description: 'La cocina sureña del palafito rojo: cada talla guarda un proyecto.',
  alternates: { canonical: '/cocina' },
};

/** The scene of the red house (L6): the pier zooms into it and lands here. Projects come the same way as on `/`. */
export default async function CocinaPage() {
  const projects = projectObjects(await getProjects());
  return (
    <main id='contenido'>
      <ProjectKitchen projects={projects} />
    </main>
  );
}
