'use client';

import Image from 'next/image';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ProjectObjectArt } from '@/components/project-object-art';
import { enterHouse, selectProject } from '@/components/house-store';
import { adjacentProject } from '@/lib/project-objects';
import type { HousePanel, ProjectObject } from '@/types/house';

type Props = {
  panels: readonly HousePanel[];
  panel: HousePanel;
  project: string | null;
  /** `restoreFocus` false when the visitor is going to a page section instead of back to the label. */
  onLeave: (restoreFocus?: boolean) => void;
};

const FOCUSABLE = 'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';

function ProjectLinks({ project }: { project: ProjectObject }) {
  if (!project.github && !project.live) return null;
  return (
    <p className='hp-links'>
      {project.github ? (
        <a className='pill' href={project.github} target='_blank' rel='noreferrer'>
          Repositorio ↗
        </a>
      ) : null}
      {project.live ? (
        <a className='pill' href={project.live} target='_blank' rel='noreferrer'>
          Sitio ↗
        </a>
      ) : null}
    </p>
  );
}

/** The project opened inside its object: the real screenshot when there is one (D2), else the illustrative layout, labelled. */
function ProjectDetail({ project }: { project: ProjectObject }) {
  return (
    <>
      {project.previewUrl ? (
        <figure className='object-preview has-image'>
          <Image src={project.previewUrl} alt={`Captura de ${project.title}`} fill sizes='470px' />
        </figure>
      ) : (
        <figure className='object-preview' data-kind={project.kind}>
          <ProjectObjectArt kind={project.kind} className='object-art object-art-large' />
          <figcaption>Vista ilustrativa</figcaption>
        </figure>
      )}
      <div className='mini'>
        <span className='badge'>{project.status}</span>
        <p>{project.excerpt}</p>
      </div>
      {project.description ? <p>{project.description}</p> : null}
      {project.tech.length > 0 ? (
        <ul className='tech-list' aria-label='Tecnologías'>
          {project.tech.map((item) => (
            <li className='tech' key={item}>
              {item}
            </li>
          ))}
        </ul>
      ) : null}
      <ProjectLinks project={project} />
      <p className='hp-links'>
        <button className='pill' type='button' onClick={() => selectProject(null)}>
          ← Volver a los objetos
        </button>
      </p>
    </>
  );
}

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
        {selected ? <ProjectDetail project={selected} /> : <PanelBody panel={panel} />}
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
