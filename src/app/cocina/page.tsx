import type { Metadata } from 'next';
import { preload } from 'react-dom';
import { ProjectKitchen } from '@/components/project-kitchen';
import { KITCHEN_SIZES, faceSrcSet, windowSizes, windowSrcSet } from '@/lib/kitchen-pictures';
import { projectObjects } from '@/lib/project-objects';
import { getProjects } from '@/lib/strapi';

export const metadata: Metadata = {
  title: 'La cocina',
  description: 'La cocina sureña del palafito rojo: cada talla guarda un proyecto.',
  alternates: { canonical: '/cocina' },
};

/**
 * Asks for the front wall and the view of its window before the `<img>`s are parsed, with the srcset and sizes of the `<picture>`, so the
 * browser fetches one file for each (the same it would pick). Only the AVIF: a `type` link is skipped by a browser that cannot decode it
 * (it then takes the WebP from the picture), and a second link would download both in the others.
 */
function preloadFront(): void {
  const front = faceSrcSet('frente', 'avif');
  preload(front.split(' ')[0] ?? '', { as: 'image', type: 'image/avif', fetchPriority: 'high', imageSrcSet: front, imageSizes: KITCHEN_SIZES });
  const view = windowSrcSet('avif');
  preload(view.split(' ')[0] ?? '', { as: 'image', type: 'image/avif', fetchPriority: 'high', imageSrcSet: view, imageSizes: windowSizes() });
}

/** The scene of the red house (L6): the pier zooms into it and lands here. Projects come the same way as on `/`. */
export default async function CocinaPage() {
  preloadFront();
  const projects = projectObjects(await getProjects());
  return (
    <main id='contenido'>
      <ProjectKitchen projects={projects} />
    </main>
  );
}
