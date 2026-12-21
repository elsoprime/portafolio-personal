'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { selectProject, useHouseView } from '@/components/house-store';
import type { ProjectObject } from '@/types/house';
import type { ShelfCarving } from '@/lib/project-shelf';
import { shelfForPanel } from '@/lib/project-shelf';
import './project-kitchen.css';

/**
 * La cocina sureña (S1–S4): the interior scene of the palafito rojo, a reusable component a route mounts full-size
 * (T2b wires the /cocina route and its zoom; this component is only the scene itself). Each figura mitológica that
 * the CMS assigned to a published project (`carving` set and `onShelf`) is an interactive labelled hotspot for that
 * project; the ficha that opens is the panel's own ProjectDetail — this component never renders project content
 * (S1: no duplicated content). The catalogue link to /proyectos is always visible (S3): the kitchen exhibits a
 * selection, the catalogue lists everything, and a project never needs a figure to exist. Without assignments the
 * repisa shows the honest empty scene (S4): nothing is invented, and the demonstration shelf (?repisa=demo) is
 * development-only test data, labelled as such.
 *
 * Decorative artwork: the existing kitchen plate and the carving sprites (interior-lab) are `aria-hidden`; every
 * figure is named by its text label, so nothing depends on the image to be usable. The hotspot geometry is the lab's
 * own (room.css): the buttons sit over the painted carvings.
 */

/** The name of each talla, for the accessible name of its hotspot. */
const CARVING_LABEL: Record<ShelfCarving, string> = { trauco: 'Trauco', pincoya: 'Pincoya' };

function CarvingHotspot({ project, selected }: { project: ProjectObject; selected: boolean }) {
  if (project.carving === null) return null;
  return (
    <button
      className={`kitchen-hotspot${selected ? ' is-selected' : ''}`}
      type='button'
      data-carving={project.carving}
      data-slug={project.slug}
      onClick={() => selectProject(project.slug)}
      aria-pressed={selected}
    >
      <span className='kitchen-figure' aria-hidden='true'>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/interior/${project.carving}.webp`} alt='' width={440} height={489} loading='lazy' draggable={false} />
      </span>
      {/* The real title of the published project: the figure stands for its project (S1). Selectable text. */}
      <span className='kitchen-label'>{project.title}</span>
      <span className='sr-only'>{`${CARVING_LABEL[project.carving]}: ${project.title}`}</span>
    </button>
  );
}

export function ProjectKitchen({ projects }: { projects: readonly ProjectObject[] }) {
  // A selected project (the ficha open) keeps its carving marked while the visitor reads it.
  const { project: selectedSlug } = useHouseView();
  // The demonstration assignments are development-only (?repisa=demo): test data, never part of the page data.
  const [demoAssignments, setDemoAssignments] = useState<Parameters<typeof shelfForPanel>[1]>([]);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'development' || !window.location.search.includes('repisa')) return;
    let cancelled = false;
    void (async () => {
      const { demoShelfAssignments } = await import('@/lib/project-shelf-demo');
      if (cancelled) return;
      setDemoAssignments(demoShelfAssignments({ search: window.location.search, objects: projects, isDevelopment: true }));
    })();
    return () => {
      cancelled = true;
    };
  }, [projects]);

  // The shelf comes from the CMS fields of the catalogue itself (S1, blocker fix): a project assigned in Strapi
  // (carving + onShelf) stands on the repisa without any query; the demo only dresses unassigned projects in dev.
  const shelf = shelfForPanel(projects, demoAssignments);

  return (
    <section className='kitchen-scene' aria-labelledby='kitchen-title'>
      <div className='kitchen-stage'>
        {/* Decorative kitchen artwork (interior-lab/assets/cocina.webp, optimized into public/interior/): already encoded at its widths, next/image would only re-encode it. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          className='kitchen-plate'
          src='/interior/cocina-960.webp'
          srcSet='/interior/cocina-960.webp 960w, /interior/cocina-1672.webp 1672w'
          sizes='100vw'
          alt=''
          width={1672}
          height={941}
          draggable={false}
          aria-hidden='true'
        />
        {shelf.map((project) => (
          <CarvingHotspot key={project.slug} project={project} selected={selectedSlug === project.slug} />
        ))}
        <div className='kitchen-overlay'>
          <h1 id='kitchen-title'>
            <small>MAREA / PALAFITO ROJO</small>
            La cocina
          </h1>
          {(demoAssignments?.length ?? 0) > 0 ? <p className='kitchen-demo-note'>Repisa de demostración: datos de prueba.</p> : null}
          {shelf.length === 0 ? <p className='kitchen-empty'>Nadie está asignado a la repisa todavía.</p> : null}
          {/* S3: the catalogue always exists, with or without tallas on the repisa. */}
          <Link className='pill kitchen-catalogue' href='/proyectos'>
            Ver todos los proyectos <span aria-hidden='true'>→</span>
            <span className='sr-only'>en el catálogo completo</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
