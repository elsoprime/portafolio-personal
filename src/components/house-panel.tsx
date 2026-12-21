'use client';

import Image from 'next/image';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ProjectObjectArt } from '@/components/project-object-art';
import { ProjectDetail, ProjectLinks } from '@/components/project-ficha-detail';
import { enterHouse, selectProject } from '@/components/house-store';
import { adjacentProject } from '@/lib/project-objects';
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
            <ul className='object-list' aria-label='Objetos de la casa'>
              {panel.projects.map((project) => (
                <li className='object-card' key={project.slug} data-kind={project.kind}>
                  <button className='object-open' type='button' onClick={() => selectProject(project.slug)}>
                    <ProjectObjectArt kind={project.kind} />
                    <span className='object-text'>
                      <span className='badge'>{project.objectName}</span>
                      <b>{project.title}</b>
                      <span className='object-status'>{project.status}</span>
                      <span className='object-excerpt'>{project.excerpt}</span>
                      {project.tech.length > 0 ? <span className='object-tech'>{project.tech.join(' · ')}</span> : null}
                    </span>
                  </button>
                  <ProjectLinks project={project} />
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
export function HousePanelView({ panels, panel, project, onLeave }: Props) {
  const rootRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const selected = panel.kind === 'projects' && project !== null ? panel.projects.find((candidate) => candidate.slug === project) : undefined;
  const slugs = panel.kind === 'projects' ? panel.projects.map((candidate) => candidate.slug) : [];

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [panel.index, selected?.slug]);

  // Inside a project the arrows go through the projects; otherwise through the four houses.
  const go = (step: 1 | -1): void => {
    if (selected) {
      const slug = adjacentProject(slugs, selected.slug, step);
      if (slug) selectProject(slug);
      return;
    }
    const next = panels[(panel.index + step + panels.length) % panels.length];
    if (next) enterHouse(next.index);
  };

  // Every Tab inside the panel is moved here, not by the browser: Safari/WebKit skips links on Tab by default, so it stepped
  // past the last button out of the dialog (and never reached the GitHub link). From the heading, Tab goes to the first control.
  const trapTab = (event: React.KeyboardEvent): void => {
    if (event.key !== 'Tab') return;
    const items = [...(rootRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter((item) => item.getClientRects().length > 0);
    if (items.length === 0) return;
    event.preventDefault();
    const current = items.findIndex((item) => item === document.activeElement);
    const step = event.shiftKey ? -1 : 1;
    const next = current === -1 ? (event.shiftKey ? items.length - 1 : 0) : (current + step + items.length) % items.length;
    items[next]?.focus();
  };

  return createPortal(
    <aside className='house-panel' ref={rootRef} role='dialog' aria-modal='true' aria-labelledby='hp-title' data-house={panel.index} data-kind={panel.kind} data-project={selected?.slug} onKeyDown={trapTab}>
      <div className='hp-head'>
        <div>
          <p className='eyebrow'>
            {String(panel.index + 1).padStart(2, '0')} · {selected ? `${panel.title} · ${selected.objectName}` : panel.casa}
          </p>
          <h2 id='hp-title' tabIndex={-1} ref={headingRef}>
            {selected ? selected.title : panel.title}
          </h2>
        </div>
        <button className='pill' type='button' onClick={() => onLeave()}>
          Salir<span className='sr-only'> del palafito y volver al muelle</span> · Esc
        </button>
      </div>
      {/* Focusable so the keyboard can scroll it when the content is taller than the panel. */}
      <div className='hp-body' tabIndex={0} role='region' aria-label={`Contenido de ${selected ? selected.title : panel.title}`}>
        {selected ? <ProjectDetail project={selected} onBack={() => selectProject(null)} /> : <PanelBody panel={panel} />}
      </div>
      <div className='hp-foot'>
        <button className='pill' type='button' onClick={() => go(-1)}>
          {selected ? '← Proyecto anterior' : '← Casa anterior'}
        </button>
        <button className='pill' type='button' onClick={() => go(1)}>
          {selected ? 'Proyecto siguiente →' : 'Casa siguiente →'}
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
