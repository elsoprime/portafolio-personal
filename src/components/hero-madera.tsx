import Link from 'next/link';
import { ConsoleButton } from '@/components/console-button';
import { CALEUCHE_IMAGE } from '@/lib/hero-image';
import './hero-madera.css';

/*
 * The hero controls in the «madera de palafito» of option 04 (stage botones-pala-dalca, P7 · S7, S8; design/muelle-opcion-04/01-muelle.html).
 * The wood and the engraving are CSS (hero-madera.css); each control carries a decorative `.madera-carving` (aria-hidden), the scene that
 * fades in on hover, focus and touch: the Caleuche's crossing, the treasure and the compass. The scenes repeat the label as a light or gold
 * copy, so the control's own text (its accessible name) never changes colour.
 */

const GITHUB_MARK =
  'M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z';

/** «Explorar proyectos →»: two carved cuts; on hover the night channel where the Caleuche sails in (its picture is fetched on that first hover: the scene is display: none until then). */
export function ExplorarMadera() {
  return (
    <Link className='madera madera-cta' href='/#proyectos'>
      <span className='madera-label'>Explorar proyectos →</span>
      <span className='madera-carving madera-crossing' aria-hidden='true'>
        <svg viewBox='0 0 197 48' preserveAspectRatio='none'>
          <path fill='#070b18' opacity='.72' d='M2 30l10-4 7 1 9-3 18 6 16-2 22 4 19-3 19 2 21-4 11 3 22-6 7 2 11-5v14H2Z' />
          <path fill='#070b18' opacity='.7' d='M2 32h193v14H2Z' />
          <path stroke='var(--foam)' strokeWidth='.55' opacity='.6' d='M4 32h67m9 0h31m-81 4h27m8 0h4m21-1h16m17 2h17m39-4h15M14 40h12m51 3h17m12-1h19m40 0h17' />
          <path className='madera-wake' stroke='var(--foam)' strokeWidth='1.2' d='M10 38q9-1 19 0t22 0 22 0 22 0 22 0 28-1' />
          <path className='madera-wake' stroke='var(--foam)' strokeWidth='1.2' opacity='.6' d='M25 42l10-1m10 0h10m6 0h4m21 0h12m9 0h8m7-1h10m5 1h7' />
          <path className='madera-glimmer' stroke='#ffdfa2' strokeWidth='.9' d='M144 39h14m-11 2h7m-8 2h4m4 0h2m-8 2h3' />
          <path fill='#f8fafc' d='M15 7h1v1h-1zM44 5h1v1h-1zM95 6h1v1h-1zM112 8h1v1h-1zM136 6h1v1h-1zM150 10h1v1h-1z' />
          <path className='madera-star' d='M182 5a4.8 4.8 0 1 0 4 7 5.1 5.1 0 0 1-4-7Z' />
        </svg>
        <span className='voyage-title'>
          Explorar proyectos <span className='voyage-arrow'>→</span>
        </span>
        <span className='madera-caleuche' style={{ backgroundImage: `url(${CALEUCHE_IMAGE})` }}>
          <span className='madera-windows' />
        </span>
      </span>
    </Link>
  );
}

/** «Abrir consola» with its `>_` and carved inner frame; on hover the treasure: dark inlay, gold letters and frame, three sparkles. */
export function ConsoleMadera({ className }: { className: string }) {
  return (
    <ConsoleButton className={`madera madera-console ${className}`}>
      <span className='madera-glyph' aria-hidden='true'>
        {'>_'}
      </span>
      <span className='madera-label'>Abrir consola</span>
      <span className='madera-carving madera-treasure' aria-hidden='true'>
        <span className='madera-gold'>
          <span className='madera-glyph'>{'>_'}</span>
          <span>Abrir consola</span>
        </span>
        <svg viewBox='0 0 160 48' preserveAspectRatio='none'>
          <rect className='madera-gold-frame' x='6' y='6' width='148' height='36' rx='3.4' stroke='#ffb04f' strokeWidth='1.4' />
          <path className='madera-star madera-key-light' d='M18 13l.8 4.2L23 18l-4.2.8L18 23l-.8-4.2L13 18l4.2-.8Z' />
          <path className='madera-star madera-edge-light' d='M140 0l1 5 6 1-6 1-1 6-1-6-6-1 6-1Z' />
          <path className='madera-star madera-foot-light' d='M110 38l.8 3.2 3.2.8-3.2.8-.8 3.2-.8-3.2-3.2-.8 3.2-.8Z' />
        </svg>
      </span>
    </ConsoleButton>
  );
}

/** GitHub: a timber disc with the mark engraved; on hover a compass rose turns to north (ember tip). */
export function GithubMadera({ href, label }: { href: string; label: string }) {
  return (
    <a className='madera madera-github' href={href} aria-label={label}>
      <svg className='madera-carving' viewBox='0 0 44 44' aria-hidden='true' focusable='false'>
        <circle cx='22' cy='22' r='20' stroke='#433224' strokeWidth='2.5' />
        <circle className='madera-gilt' cx='22' cy='22' r='20' strokeWidth='1.2' />
        <g className='madera-compass'>
          <circle cx='22' cy='22' r='18' stroke='var(--light)' strokeDasharray='1 3.7124' />
          <path className='madera-inlay' d='M22-5l3 8-3 4-3-4Z M22 48l-3-7 3-4 3 4Z M-4 22l7-3 4 3-4 3Z M48 22l-7 3-4-3 4-3Z' />
          <path d='M22-4v10l-2.3-3Z' fill='#d9531e' />
        </g>
        <path className='madera-star' d='M35 3l1 4 4 1-4 1-1 4-1-4-4-1 4-1Z' />
      </svg>
      <svg className='madera-mark' viewBox='0 0 16 16' aria-hidden='true' focusable='false'>
        <path d={GITHUB_MARK} />
      </svg>
    </a>
  );
}
