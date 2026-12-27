'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { KitchenRoom } from '@/components/kitchen-room';
import { ProjectFicha } from '@/components/project-ficha';
import { markKitchenReturn } from '@/lib/kitchen-entry';
import type { Mito } from '@/types/content';
import './project-kitchen.css';

/** The room always displays its carvings; only published myths open a ficha. */
export function ProjectKitchen({ myths }: { myths: readonly Mito[] }) {
  const [selectedFigure, setSelectedFigure] = useState<Mito['figura'] | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    delete document.documentElement.dataset.kitchenLeaving;
  }, []);

  const selected = myths.find((myth) => myth.figura === selectedFigure);
  const open = (myth: Mito, button: HTMLButtonElement): void => {
    opener.current = button;
    setSelectedFigure(myth.figura);
  };
  const close = (): void => setSelectedFigure(null);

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
        <KitchenRoom myths={myths} selectedFigure={selected?.figura ?? null} onSelect={open} onLeave={returnToPier} />
        <div className='kitchen-overlay'>
          <h1 id='kitchen-title'>
            <small>MAREA / PALAFITO ROJO</small>
            La cocina
          </h1>
        </div>
        <nav className='kitchen-nav' aria-label='Salidas de la cocina'>
          <Link className='pill kitchen-back' href='/' onClick={returnToPier}>
            <span aria-hidden='true'>←</span> Volver al muelle
          </Link>
        </nav>
      </div>
      {selected ? <ProjectFicha myth={selected} onClose={close} /> : null}
    </section>
  );
}
