'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { inFace } from '@/components/kitchen-box';
import { KitchenRoom } from '@/components/kitchen-room';
import { Vitrina, VitrinaFicha } from '@/components/room/vitrina';
import { cssVars } from '@/lib/css-vars';
import { ROOM_HOUSE, markHouseReturn } from '@/lib/kitchen-entry';
import { adjacentProject } from '@/lib/project-objects';
import { ROOM_ARIA_LABEL, ROOM_DOOR, ROOM_LABELS, ROOM_LAMP, ROOM_MUG_STEAM, ROOM_PICTURES } from '@/lib/room-habitacion';
import type { FaceRect } from '@/lib/room-pictures';
import type { VitrinaTrophy } from '@/lib/room-vitrina';
import { ROOM_ZONES, type RoomObjectSlug } from '@/lib/room-walls';
import { computeSceneInputs } from '@/lib/scene-inputs';
import '@/components/project-kitchen.css';
import './habitacion.css';

/** How long the warm veil of the entry takes to fade off the room (the CSS transition of `html[data-kitchen-leaving='habitacion-llegada']`). */
const ARRIVAL_MS = 450;
/** The veil never waits longer than this for the room to decode: past it the blurred room shows under the fading glow. */
const VEIL_MAX_MS = 1200;

/** A keyed zone of a wall is transparent: something dark and quiet stands behind it (T2 and T3 fill them: the books, the portrait, the console). */
function Backing({ zone, rect }: { zone: string; rect: FaceRect }) {
  // A hair larger than the zone, so no edge pixel of the hole shows the room behind the wall.
  const pad = 0.15;
  return <span className='room-backing' data-zone={zone} aria-hidden='true' style={inFace({ x: rect.x - pad, y: rect.y - pad, w: rect.w + pad * 2, h: rect.h + pad * 2 })} />;
}

/** The living details of the desk (direction A): the warm glow of the lamp, which «turns on» when the room arrives, and the steam of the mug. */
function DeskLife() {
  return (
    <>
      <span className='room-lamp-glow' data-layer='lamp-glow' aria-hidden='true' style={inFace(ROOM_LAMP)} />
      <span className='room-steam' data-layer='steam' aria-hidden='true' style={inFace(ROOM_MUG_STEAM)}>
        <i />
        <i />
        <i />
      </span>
    </>
  );
}

/** Lifts the warm veil of the entry (D-a): it fades off the room, then the attribute goes. Anything else left on the page is lifted at once. */
function liftVeil(): void {
  const html = document.documentElement;
  const clear = (): void => {
    delete html.dataset.kitchenLeaving;
    html.style.removeProperty('--veil-x');
    html.style.removeProperty('--veil-y');
  };
  if (html.dataset.kitchenLeaving !== 'habitacion') {
    if (html.dataset.kitchenLeaving !== 'habitacion-llegada') clear();
    return;
  }
  html.dataset.kitchenLeaving = 'habitacion-llegada';
  window.setTimeout(() => {
    if (html.dataset.kitchenLeaving === 'habitacion-llegada') clear();
  }, ARRIVAL_MS);
}

/**
 * The yellow house's room (T1b): the first-person box of the kitchen with the owner's four walls, the day and night views of the window
 * (`night` from the server, then every minute from the clock of Ancud when `live`), the lamp and the steam on the desk, and the door and
 * «Volver al muelle» back to the pier with the focus on the yellow-house label. The vitrina of the exit wall shows the projects (T2): each
 * object opens its ficha, and closing it gives the focus back to the object of the project it was showing.
 */
export function HabitacionScene({ night: initialNight, sun, live, trophies }: { night: number; sun: { sunrise: number; sunset: number }; live: boolean; trophies: readonly VitrinaTrophy[] }) {
  const [night, setNight] = useState(initialNight);
  const [lit, setLit] = useState(false);
  const [selectedSlug, setSelectedSlug] = useState<RoomObjectSlug | null>(null);
  const buttons = useRef(new Map<RoomObjectSlug, HTMLButtonElement>());
  const { sunrise, sunset } = sun;
  const selected = trophies.find((trophy) => trophy.slug === selectedSlug);

  const close = useCallback(() => setSelectedSlug(null), []);
  const step = (by: 1 | -1): void => {
    if (!selectedSlug) return;
    const next = adjacentProject(trophies.map((trophy) => trophy.slug), selectedSlug, by);
    const found = trophies.find((trophy) => trophy.slug === next);
    if (found) setSelectedSlug(found.slug);
  };
  const buttonRef = useCallback((slug: RoomObjectSlug, button: HTMLButtonElement | null) => {
    if (button) buttons.current.set(slug, button);
    else buttons.current.delete(slug);
  }, []);

  // Closing the ficha gives the focus back to the object it was showing (after «Anterior / Siguiente», that object).
  const lastShown = useRef<RoomObjectSlug | null>(null);
  useEffect(() => {
    if (selectedSlug) {
      lastShown.current = selectedSlug;
      return;
    }
    if (!lastShown.current) return;
    buttons.current.get(lastShown.current)?.focus({ preventScroll: true });
    lastShown.current = null;
  }, [selectedSlug]);

  useEffect(() => {
    if (!live) return;
    const tick = (): void => setNight(computeSceneInputs({ now: new Date(), weather: { state: 'despejado', sunrise, sunset } }).time.t);
    const timer = window.setInterval(tick, 60_000);
    return () => window.clearInterval(timer);
  }, [live, sunrise, sunset]);

  // Arriving through the warm veil: it waits for the room (onReady) but never long.
  useEffect(() => {
    const timer = window.setTimeout(liftVeil, VEIL_MAX_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const arrive = useCallback(() => {
    setLit(true);
    liftVeil();
  }, []);

  const returnToPier = (): void => {
    try {
      markHouseReturn(window.sessionStorage, ROOM_HOUSE);
    } catch {
      // Storage blocked: the link still goes back, only the focus mark is lost.
    }
  };

  return (
    <section className='kitchen-scene room-scene' aria-labelledby='room-title' data-lamp={lit ? 'on' : undefined} style={cssVars({ '--night': night.toFixed(3) })}>
      <div className='kitchen-world' inert={selected !== undefined}>
        <KitchenRoom
          pictures={ROOM_PICTURES}
          night={night}
          ariaLabel={ROOM_ARIA_LABEL}
          labels={ROOM_LABELS}
          door={ROOM_DOOR}
          onLeave={returnToPier}
          onReady={arrive}
          under={{
            frente: <Backing zone='screen' rect={ROOM_ZONES.screen.rect} />,
            izquierda: <Backing zone='photo' rect={ROOM_ZONES.photo.rect} />,
            derecha: <Backing zone='shelf' rect={ROOM_ZONES.shelf.rect} />,
          }}
          layers={{ frente: <DeskLife />, salida: <Vitrina trophies={trophies} selected={selectedSlug} onSelect={setSelectedSlug} buttonRef={buttonRef} /> }}
        />
        <div className='kitchen-overlay'>
          <h1 id='room-title'>
            <small>MAREA / PALAFITO AMARILLO</small>
            La habitación
          </h1>
        </div>
        <nav className='kitchen-nav' aria-label='Salidas de la habitación'>
          <Link className='pill kitchen-back' href='/' onClick={returnToPier}>
            <span aria-hidden='true'>←</span> Volver al muelle
          </Link>
        </nav>
      </div>
      {selected ? <VitrinaFicha trophy={selected} onStep={step} onClose={close} /> : null}
    </section>
  );
}
