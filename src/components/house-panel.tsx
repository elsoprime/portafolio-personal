'use client';

import Image from 'next/image';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { enterHouse } from '@/components/house-store';
import type { HousePanel } from '@/types/house';

type Props = {
  panels: readonly HousePanel[];
  panel: HousePanel;
  project: string | null;
  /** `restoreFocus` false when the visitor is going to a page section instead of back to the label. */
  onLeave: (restoreFocus?: boolean) => void;
};

const FOCUSABLE = 'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';

function PanelBody({ panel }: { panel: HousePanel }) {
  switch (panel.kind) {
    case 'projects':
      return (
        <>
          <p>{panel.intro}</p>
          {panel.projects.length > 0 ? (
            <ul className='hp-list'>
              {panel.projects.map((project) => (
                <li className='mini' key={project.slug}>
                  <span className='badge'>{project.status}</span>
                  <h3>{project.title}</h3>
                  <p>{project.excerpt}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className='hp-note'>{panel.empty}</p>
          )}
        </>
      );
    case 'about':
      return (
        <>
          {panel.about ? <p>{panel.about}</p> : <p>{panel.intro}</p>}
          {panel.trajectory.length > 0 ? (
            <div className='mini'>
              <span className='badge'>Trayectoria</span>
              <ul className='hp-trajectory' aria-label='Trayectoria'>
                {panel.trajectory.map((item) => (
                  <li key={`${item.period}-${item.company}`}>
                    <b>{item.role}</b> · {item.company}
                    <small>{item.period}</small>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {panel.hobbies.length > 0 ? (
            <div className='mini'>
              <span className='badge'>Fuera del editor</span>
              <p>{panel.hobbies.join(' · ')}</p>
            </div>
          ) : null}
        </>
      );
    case 'gallery':
      return (
        <>
          <p>{panel.intro}</p>
          {panel.photos.length > 0 ? (
            <ul className='photo-list'>
              {panel.photos.map((photo) => (
                <li key={photo.id}>
                  <Image src={photo.imageUrl} alt={photo.alt} width={96} height={72} sizes='96px' />
                  <span>
                    <b>{photo.title}</b>
                    {photo.place ? <small>{photo.place}</small> : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className='hp-note'>{panel.empty}</p>
          )}
        </>
      );
    case 'contact':
      return (
        <>
          <p>{panel.intro}</p>
          {panel.github ? (
            <p className='hp-links'>
              <a className='pill' href={panel.github.href} target='_blank' rel='noreferrer'>
                {panel.github.label} ↗
              </a>
            </p>
          ) : null}
        </>
      );
  }
}

/**
 * The house panel (S5): a modal dialog over the zoomed picture, labelled by its heading, which takes the focus on open and
 * on every change of house. Desktop: a card on the left; phones: a bottom sheet (the HUD is hidden while a house is entered).
 * Esc and the focus return are handled by `HouseLayer`; Tab stays inside the dialog.
 */
export function HousePanelView({ panels, panel, onLeave }: Props) {
  const rootRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [panel.index]);

  const go = (step: 1 | -1): void => {
    const next = panels[(panel.index + step + panels.length) % panels.length];
    if (next) enterHouse(next.index);
  };

  const trapTab = (event: React.KeyboardEvent): void => {
    if (event.key !== 'Tab') return;
    const items = [...(rootRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && (document.activeElement === first || document.activeElement === headingRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <aside className='house-panel' ref={rootRef} role='dialog' aria-modal='true' aria-labelledby='hp-title' data-house={panel.index} data-kind={panel.kind} onKeyDown={trapTab}>
      <div className='hp-head'>
        <div>
          <p className='eyebrow'>
            {String(panel.index + 1).padStart(2, '0')} · {panel.casa}
          </p>
          <h2 id='hp-title' tabIndex={-1} ref={headingRef}>
            {panel.title}
          </h2>
        </div>
        <button className='pill' type='button' onClick={() => onLeave()}>
          Salir<span className='sr-only'> del palafito y volver al muelle</span> · Esc
        </button>
      </div>
      {/* Focusable so the keyboard can scroll it when the content is taller than the panel. */}
      <div className='hp-body' tabIndex={0} role='region' aria-label={`Contenido de ${panel.title}`}>
        <PanelBody panel={panel} />
      </div>
      <div className='hp-foot'>
        <button className='pill' type='button' onClick={() => go(-1)}>
          ← Casa anterior
        </button>
        <button className='pill' type='button' onClick={() => go(1)}>
          Casa siguiente →
        </button>
        {panel.anchor ? (
          <a
            className='pill'
            href={`#${panel.anchor}`}
            onClick={(event) => {
              event.preventDefault();
              const id = panel.anchor;
              delete document.documentElement.dataset.houseOpen;
              onLeave(false);
              if (id) window.location.hash = id;
            }}
          >
            Ver sección completa ↓
          </a>
        ) : null}
      </div>
    </aside>,
    document.body,
  );
}
