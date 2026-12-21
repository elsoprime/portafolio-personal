'use client';

import Link from 'next/link';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ProjectFicha } from '@/components/project-ficha';
import { markKitchenReturn } from '@/lib/kitchen-entry';
import type { Carving } from '@/types/content';
import type { ProjectObject } from '@/types/house';
import { shelfForPanel } from '@/lib/project-shelf';
import './project-kitchen.css';

/**
 * La cocina sureña (S1–S4): the interior scene of the palafito rojo, mounted full-size by the `/cocina` route (the red
 * house of the pier zooms into it, L6). Each figura mitológica that the CMS assigned to a published project
 * (`carving` set and `onShelf`) is an interactive labelled hotspot; choosing one opens its ficha, whose content is the
 * house panel's own `ProjectDetail` — this component never renders project content (S1: no duplicated content).
 * The catalogue link to /proyectos is always visible (S3): the kitchen exhibits a selection, the catalogue lists
 * everything, and a project never needs a figure to exist. Without assignments the repisa shows the honest empty scene
 * (S4): nothing is invented, and the demonstration shelf (?repisa=demo) is development-only test data, labelled as such.
 *
 * Geometry: the stage keeps the plate's 1672/941 aspect ratio (project-kitchen.css), so the hotspots, positioned in
 * percent of the stage, sit over the painted carvings at any viewport. Narrow screens pan horizontally, with the shelf
 * in view by default. Decorative artwork is `aria-hidden`; every figure is named by its visually hidden text («Figura: Proyecto»).
 */

/** The name of each talla, for the accessible name of its hotspot. */
const CARVING_LABEL: Record<Carving, string> = { trauco: 'Trauco', pincoya: 'Pincoya', camahueto: 'Camahueto' };

function CarvingHotspot({ project, selected, onSelect }: { project: ProjectObject; selected: boolean; onSelect: (project: ProjectObject, opener: HTMLButtonElement) => void }) {
  if (project.carving === null) return null;
  return (
    <button
      className={`kitchen-hotspot${selected ? ' is-selected' : ''}`}
      type='button'
      data-carving={project.carving}
      data-slug={project.slug}
      onClick={(event) => onSelect(project, event.currentTarget)}
      aria-haspopup='dialog'
      aria-expanded={selected}
    >
      {/* The painted carving of the plate itself, lifted on hover/focus: the same plate region under a soft mask (no new artwork). */}
      <span className='kitchen-lift' aria-hidden='true'>
        <span className='kitchen-lift-art' />
      </span>
      {/* Ember at the base of the carving (pulses slowly) and the «Ver» tag; the project name is not painted on the shelf. */}
      <span className='kitchen-ember' aria-hidden='true' />
      <span className='kitchen-ver' aria-hidden='true'>Ver</span>
      <span className='sr-only'>{`${CARVING_LABEL[project.carving]}: ${project.title}`}</span>
    </button>
  );
}

export function ProjectKitchen({ projects }: { projects: readonly ProjectObject[] }) {
  // The talla whose ficha is open, and the element that opened it (the focus goes back there on close).
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const panRef = useRef<HTMLDivElement>(null);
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

  // Arrived from the zoom: the curtain the pier drew over the picture lifts, which is the cross-fade into the kitchen.
  useEffect(() => {
    delete document.documentElement.dataset.kitchenLeaving;
  }, []);

  // On a screen narrower than the plate the shelf (right side of the plate) is what the visitor sees first.
  useLayoutEffect(() => {
    const pan = panRef.current;
    if (pan) pan.scrollLeft = pan.scrollWidth;
  }, []);

  // The shelf comes from the CMS fields of the catalogue itself (S1): a project assigned in Strapi (carving + onShelf)
  // stands on the repisa without any query; the demo only dresses unassigned projects in dev.
  const shelf = shelfForPanel(projects, demoAssignments);
  const selected = shelf.find((project) => project.slug === selectedSlug);

  const open = (project: ProjectObject, button: HTMLButtonElement): void => {
    opener.current = button;
    setSelectedSlug(project.slug);
  };
  const close = (): void => setSelectedSlug(null);

  // After the ficha closes the talla is reachable again (the scene was inert behind the dialog): the focus returns to it.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (selected) {
      wasOpen.current = true;
      return;
    }
    if (!wasOpen.current) return;
    wasOpen.current = false;
    opener.current?.focus({ preventScroll: true });
  }, [selected]);

  const returnToPier = (): void => {
    try {
      markKitchenReturn(window.sessionStorage);
    } catch {
      // Storage blocked: the link still goes back, only the focus mark is lost.
    }
  };

  return (
    <section className='kitchen-scene' aria-labelledby='kitchen-title'>
      <div className='kitchen-world' inert={selected !== undefined}>
        <div className='kitchen-pan' ref={panRef} tabIndex={0} role='region' aria-label='Cocina: desplázate para recorrer la escena'>
          <div className='kitchen-stage'>
            {/* Decorative kitchen artwork (interior-lab/assets/cocina.webp, optimized into public/interior/): already encoded at its widths, next/image would only re-encode it. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className='kitchen-plate'
              src='/interior/cocina-960.webp'
              srcSet='/interior/cocina-960.webp 960w, /interior/cocina-1672.webp 1672w'
              sizes='(min-aspect-ratio: 13/10) 100vw, 178svh'
              alt=''
              width={1672}
              height={941}
              draggable={false}
              aria-hidden='true'
            />
            {shelf.map((project) => (
              <CarvingHotspot key={project.slug} project={project} selected={selected?.slug === project.slug} onSelect={open} />
            ))}
          </div>
        </div>
        <div className='kitchen-overlay'>
          <h1 id='kitchen-title'>
            <small>MAREA / PALAFITO ROJO</small>
            La cocina
          </h1>
          {(demoAssignments?.length ?? 0) > 0 ? <p className='kitchen-demo-note'>Repisa de demostración: datos de prueba.</p> : null}
          {shelf.length === 0 ? <p className='kitchen-empty'>Nadie está asignado a la repisa todavía.</p> : null}
        </div>
        <nav className='kitchen-nav' aria-label='Salidas de la cocina'>
          {/* S3: the catalogue always exists, with or without tallas on the repisa. */}
          <Link className='pill kitchen-catalogue' href='/proyectos'>
            Ver todos los proyectos <span aria-hidden='true'>→</span>
            <span className='sr-only'>en el catálogo completo</span>
          </Link>
          <Link className='pill kitchen-back' href='/' onClick={returnToPier}>
            <span aria-hidden='true'>←</span> Volver al muelle
          </Link>
        </nav>
      </div>
      {selected && selected.carving !== null ? <ProjectFicha project={selected} carving={selected.carving} onClose={close} /> : null}
    </section>
  );
}
