'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Caleuche, Frames, inFace } from '@/components/kitchen-box';
import { KitchenRoom } from '@/components/kitchen-room';
import { KitchenLive } from './kitchen-live';
import { useKitchenEnvironment } from './kitchen-environment';
import { ProjectFicha } from '@/components/project-ficha';
import { KITCHEN_LABELS } from '@/lib/kitchen-camera';
import { KITCHEN_HOUSE, markHouseReturn } from '@/lib/kitchen-entry';
import { CARVING_ORDER, KITCHEN_PICTURES, carvingBox, doorBox } from '@/lib/kitchen-pictures';
import type { Carving, Mito } from '@/types/content';
import './project-kitchen.css';

const KITCHEN_ARIA_LABEL = 'Cocina: arrastra para girar o usa las flechas del teclado. Inicio vuelve al frente.';

/** A carving of the bookcase: a real button over the left wall when its myth is published (reaching it with the keyboard turns the view to the wall), decoration otherwise. */
function CarvingSprite({ myth, carving, selected, onSelect }: { myth: Mito | undefined; carving: Carving; selected: boolean; onSelect: (myth: Mito, opener: HTMLButtonElement) => void }) {
  const style = { ...inFace(carvingBox(carving)), backgroundImage: `url(/interior/${carving}.webp)` };
  const artwork = <><span className='carving-contact' /><span className='carving-figure'><span className='carving-shine' style={{ maskImage: style.backgroundImage }} /></span></>;
  if (!myth) return <span className='kitchen-carving' style={style} data-carving={carving} aria-hidden='true'>{artwork}</span>;
  const reset = (button: HTMLButtonElement): void => {
    button.style.removeProperty('--carving-angle');
    button.style.removeProperty('--carving-light');
  };
  const tilt = (event: PointerEvent<HTMLButtonElement>): void => {
    if (event.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches || event.buttons) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (!bounds.width) return;
    const position = Math.max(-1, Math.min(1, ((event.clientX - bounds.left) / bounds.width) * 2 - 1));
    event.currentTarget.style.setProperty('--carving-angle', `${position * 3}deg`);
    event.currentTarget.style.setProperty('--carving-light', `${50 + position * 20}%`);
  };
  return (
    <button
      className={`kitchen-hotspot${selected ? ' is-selected' : ''}`}
      type='button'
      style={style}
      data-carving={carving}
      onPointerMove={tilt}
      onPointerLeave={(event) => reset(event.currentTarget)}
      onPointerCancel={(event) => reset(event.currentTarget)}
      onPointerDown={(event) => reset(event.currentTarget)}
      onClick={(event) => { reset(event.currentTarget); onSelect(myth, event.currentTarget); }}
      aria-haspopup='dialog'
      aria-expanded={selected}
    >
      {artwork}
      <span className='sr-only'>{myth.nombre}</span>
    </button>
  );
}

/** The room always displays its carvings; only published myths open a ficha. */
export function ProjectKitchen({ myths }: { myths: readonly Mito[] }) {
  const [selectedFigure, setSelectedFigure] = useState<Mito['figura'] | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    delete document.documentElement.dataset.kitchenLeaving;
  }, []);

  const environment = useKitchenEnvironment();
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
      markHouseReturn(window.sessionStorage, KITCHEN_HOUSE);
    } catch {
      // Storage blocked: the link still goes back, only the focus mark is lost.
    }
  };

  return (
    <section className='kitchen-scene' aria-labelledby='kitchen-title' style={{ '--kitchen-shadow': 1 - (environment?.ambient ?? 1) } as React.CSSProperties}>
      <div className='kitchen-world' inert={selected !== undefined}>
        <KitchenRoom
          pictures={KITCHEN_PICTURES}
          ariaLabel={KITCHEN_ARIA_LABEL}
          labels={KITCHEN_LABELS}
          door={doorBox()}
          onLeave={returnToPier}
          layers={{
            frente: <KitchenLive environment={environment} />,
            izquierda: (
              <>
                <Frames />
                <Caleuche />
                {CARVING_ORDER.map((carving) => (
                  <CarvingSprite key={carving} myth={myths.find((myth) => myth.figura === carving)} carving={carving} selected={selected?.figura === carving} onSelect={open} />
                ))}
              </>
            ),
          }}
        />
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
