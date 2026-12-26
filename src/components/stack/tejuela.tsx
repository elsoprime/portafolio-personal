'use client';

import { useState } from 'react';

/**
 * A technology as a tejuela (T3, C): hover and keyboard focus turn it to its raw-wood back (CSS); a tap, Enter or Space pins it turned
 * (aria-pressed). Reduced motion turns it without the flip (globals.css). Only the button is client code: its two faces (the burned mark,
 * the name, the projects) are rendered by the server (stack-section.tsx) and passed in.
 */
export function Tejuela({ children }: { children: React.ReactNode }) {
  const [pressed, setPressed] = useState(false);
  return (
    <button className='tj' type='button' aria-pressed={pressed} onClick={() => setPressed((value) => !value)}>
      <span className='tj-in'>{children}</span>
    </button>
  );
}
