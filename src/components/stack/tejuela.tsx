'use client';

import { useState } from 'react';

type TejuelaProps = {
  name: string;
  /** «2 proyectos», from the tile's note (projectCountLabel). */
  count: string;
  note: string;
  /** Painted face: one of the three worn shingles of the sprite (tejuela-sprite.tsx). */
  variant: 'a' | 'b' | 'c';
};

/**
 * A technology as a tejuela (T3, C): hover and keyboard focus turn it to its raw-wood back (CSS); a tap, Enter or Space pins it turned
 * (aria-pressed). Reduced motion turns it without the flip (globals.css).
 */
export function Tejuela({ name, count, note, variant }: TejuelaProps) {
  const [pressed, setPressed] = useState(false);
  return (
    <button className='tj' type='button' aria-pressed={pressed} onClick={() => setPressed((value) => !value)}>
      <span className='tj-in'>
        <span className='face front'>
          <svg className='wood' aria-hidden='true' focusable='false'>
            <use href={`#tj-${variant}`} />
          </svg>
          <b>{name}</b>
          <span className='turn' aria-hidden='true'>
            ↻
          </span>
        </span>
        <span className='face back'>
          <svg className='wood' aria-hidden='true' focusable='false'>
            <use href='#tj-bare' />
          </svg>
          <b>{count}</b>
          <small>{note}</small>
        </span>
      </span>
    </button>
  );
}
