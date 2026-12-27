import type { Metadata, ResolvingMetadata } from 'next';
import { preload } from 'react-dom';
import { ProjectKitchen } from '@/components/project-kitchen';
import { KITCHEN_SIZES, faceSrcSet, windowSizes, windowSrcSet } from '@/lib/kitchen-pictures';
import { getMyths } from '@/lib/strapi';

export async function generateMetadata(_props: unknown, parent: ResolvingMetadata): Promise<Metadata> {
  const { openGraph } = await parent;
  return {
    title: 'La cocina',
    description: 'La cocina sureña del palafito rojo y los mitos de Chiloé.',
    alternates: { canonical: '/cocina' },
    openGraph: { ...openGraph, url: '/cocina' },
  };
}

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

/** The red house opens onto the kitchen and its published myths. */
export default async function CocinaPage() {
  preloadFront();
  const myths = await getMyths();
  return (
    <main id='contenido'>
      <ProjectKitchen myths={myths} />
    </main>
  );
}
