'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { KitchenRoom } from '@/components/kitchen-room';
import { ProjectFicha } from '@/components/project-ficha';
import { markKitchenReturn } from '@/lib/kitchen-entry';
import type { ProjectObject } from '@/types/house';
import { shelfForPanel } from '@/lib/project-shelf';
import './project-kitchen.css';

/**
 * La cocina sureña (S1–S4, M7): the interior scene of the palafito rojo, mounted full-size by the `/cocina` route (the red
 * house of the pier zooms into it, L6). It is a first-person room (`KitchenRoom`): the visitor looks around from a fixed
 * point; the left wall holds the shelf. Each figura mitológica that the CMS assigned to a published project (`carving`
 * set and `onShelf`) stands on it as a button; choosing one opens its ficha, whose content is the house panel's own
 * `ProjectDetail` — this component never renders project content (S1: no duplicated content).
 * The catalogue link to /proyectos is always visible (S3): the kitchen exhibits a selection, the catalogue lists
 * everything, and a project never needs a figure to exist. Without assignments the shelf is honestly empty (S4): nothing
 * is invented, and the demonstration shelf (?repisa=demo) is development-only test data, labelled as such.
 * Every figure is named by its visually hidden text («Figura: Proyecto»); the artwork of the room is decorative.
 */

export function ProjectKitchen({ projects }: { projects: readonly ProjectObject[] }) {
  // The talla whose ficha is open, and the element that opened it (the focus goes back there on close).
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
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
        <KitchenRoom shelf={shelf} selectedSlug={selected?.slug ?? null} onSelect={open} onLeave={returnToPier} />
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
