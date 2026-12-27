'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { inFace } from '@/components/kitchen-box';
import { ConsoleHost } from '@/components/console-host';
import { openConsole, preloadConsole } from '@/components/console-store';
import { KitchenRoom } from '@/components/kitchen-room';
import { BookFicha, Books } from '@/components/room/books';
import { AboutFicha, Portrait, type RoomProfile } from '@/components/room/portrait';
import { Vitrina, VitrinaFicha } from '@/components/room/vitrina';
import { cssVars } from '@/lib/css-vars';
import { ROOM_HOUSE, markHouseReturn } from '@/lib/kitchen-entry';
import { adjacentProject } from '@/lib/project-objects';
import type { RoomBook } from '@/lib/room-books';
import { ROOM_ARIA_LABEL, ROOM_DOOR, ROOM_LABELS, ROOM_LAMP, ROOM_MUG_STEAM, ROOM_PC_SCREEN, ROOM_PICTURES } from '@/lib/room-habitacion';
import type { FaceRect } from '@/lib/room-pictures';
import type { VitrinaTrophy } from '@/lib/room-vitrina';
import { ROOM_ZONES, type RoomObjectSlug } from '@/lib/room-walls';
import { computeSceneInputs } from '@/lib/scene-inputs';
import type { HousePanel } from '@/types/house';
import '@/components/project-kitchen.css';
import './habitacion.css';

/** How long the warm veil of the entry takes to fade off the room (the CSS transition of `html[data-kitchen-leaving='habitacion-llegada']`). */
const ARRIVAL_MS = 450;
/** The veil never waits longer than this for the room to decode: past it the blurred room shows under the fading glow. */
const VEIL_MAX_MS = 1200;

/** A keyed zone of a wall is transparent: something dark and quiet stands behind it (the back of the shelf, the frame's, the notebook's screen). */
function Backing({ zone, rect, children }: { zone: string; rect: FaceRect; children?: React.ReactNode }) {
  // A hair larger than the zone, so no edge pixel of the hole shows the room behind the wall.
  const pad = 0.15;
  return (
    <span className='room-backing' data-zone={zone} aria-hidden='true' style={inFace({ x: rect.x - pad, y: rect.y - pad, w: rect.w + pad * 2, h: rect.h + pad * 2 })}>
      {children}
    </span>
  );
}

/** The notebook's screen and the PC's open the site's console (D-c); its UI starts loading when the pointer or the focus gets there. */
function ConsoleSpot({ rect, where }: { rect: FaceRect; where: 'notebook' | 'pc' }) {
  return (
    <button
      className='kitchen-hotspot room-console-spot'
      type='button'
      data-console-spot={where}
      style={inFace(rect)}
      onClick={(event) => openConsole(event.currentTarget)}
      onPointerEnter={() => void preloadConsole()}
      onFocus={() => void preloadConsole()}
      aria-label='Abrir consola'
    />
  );
}

type Open = { kind: 'trophy'; slug: RoomObjectSlug } | { kind: 'book'; key: string } | { kind: 'about' } | null;
/** The key of the button that opened a ficha: the focus goes back to it on close. */
const keyOf = (open: NonNullable<Open>): string => (open.kind === 'trophy' ? `trophy:${open.slug}` : open.kind === 'book' ? `book:${open.key}` : 'photo');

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
 * «Volver al muelle» back to the pier with the focus on the yellow-house label. The vitrina of the exit wall shows the projects (T2); the
 * central shelf of the right wall the Trayectoria, one book per entry, and the frame of the night table the portrait, which opens «Sobre mí»
 * (T3). Each opens its ficha, and closing it gives the focus back to the object it was showing. The notebook and the PC open the console (D-c).
 */
export function HabitacionScene({
  night: initialNight,
  sun,
  live,
  trophies,
  books,
  profile,
  panels,
}: {
  night: number;
  sun: { sunrise: number; sunset: number };
  live: boolean;
  trophies: readonly VitrinaTrophy[];
  books: readonly RoomBook[];
  profile: RoomProfile;
  panels: readonly HousePanel[];
}) {
  const [night, setNight] = useState(initialNight);
  const [lit, setLit] = useState(false);
  const [open, setOpen] = useState<Open>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const { sunrise, sunset } = sun;
  const trophy = open?.kind === 'trophy' ? trophies.find((candidate) => candidate.slug === open.slug) : undefined;
  const book = open?.kind === 'book' ? books.find((candidate) => candidate.key === open.key) : undefined;

  const close = useCallback(() => setOpen(null), []);
  const stepTrophy = (by: 1 | -1): void => {
    const next = trophy ? adjacentProject(trophies.map((candidate) => candidate.slug), trophy.slug, by) : null;
    const found = trophies.find((candidate) => candidate.slug === next);
    if (found) setOpen({ kind: 'trophy', slug: found.slug });
  };
  const stepBook = (by: 1 | -1): void => {
    const next = book ? adjacentProject(books.map((candidate) => candidate.key), book.key, by) : null;
    if (next) setOpen({ kind: 'book', key: next });
  };
  const register = useCallback((key: string, button: HTMLButtonElement | null) => {
    if (button) buttons.current.set(key, button);
    else buttons.current.delete(key);
  }, []);
  const trophyRef = useCallback((slug: RoomObjectSlug, button: HTMLButtonElement | null) => register(`trophy:${slug}`, button), [register]);
  const bookRef = useCallback((key: string, button: HTMLButtonElement | null) => register(`book:${key}`, button), [register]);
  const photoRef = useCallback((button: HTMLButtonElement | null) => register('photo', button), [register]);

  // Closing the ficha gives the focus back to the object it was showing (after «Anterior / Siguiente», that object).
  const lastShown = useRef<string | null>(null);
  useEffect(() => {
    if (open) {
      lastShown.current = keyOf(open);
      return;
    }
    if (!lastShown.current) return;
    buttons.current.get(lastShown.current)?.focus({ preventScroll: true });
    lastShown.current = null;
  }, [open]);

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
      <div className='kitchen-world' inert={open !== null}>
        <KitchenRoom
          pictures={ROOM_PICTURES}
          night={night}
          ariaLabel={ROOM_ARIA_LABEL}
          labels={ROOM_LABELS}
          door={ROOM_DOOR}
          onLeave={returnToPier}
          onReady={arrive}
          under={{
            frente: (
              <Backing zone='screen' rect={ROOM_ZONES.screen.rect}>
                <span className='room-terminal'>
                  &gt;_
                </span>
              </Backing>
            ),
            izquierda: <Backing zone='photo' rect={ROOM_ZONES.photo.rect} />,
            derecha: <Backing zone='shelf' rect={ROOM_ZONES.shelf.rect} />,
          }}
          layers={{
            frente: (
              <>
                <DeskLife />
                <ConsoleSpot rect={ROOM_ZONES.screen.rect} where='notebook' />
              </>
            ),
            izquierda: <Portrait profile={profile} selected={open?.kind === 'about'} onSelect={() => setOpen({ kind: 'about' })} buttonRef={photoRef} />,
            derecha: (
              <>
                <Books books={books} selected={book?.key ?? null} onSelect={(key) => setOpen({ kind: 'book', key })} buttonRef={bookRef} />
                <ConsoleSpot rect={ROOM_PC_SCREEN} where='pc' />
              </>
            ),
            salida: <Vitrina trophies={trophies} selected={trophy?.slug ?? null} onSelect={(slug) => setOpen({ kind: 'trophy', slug })} buttonRef={trophyRef} />,
          }}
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
      {trophy ? <VitrinaFicha trophy={trophy} onStep={stepTrophy} onClose={close} /> : null}
      {book ? <BookFicha book={book} books={books} onStep={stepBook} onClose={close} /> : null}
      {open?.kind === 'about' ? <AboutFicha profile={profile} onClose={close} /> : null}
      <ConsoleHost panels={panels} />
    </section>
  );
}
