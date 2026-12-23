'use client';

import type { ReactNode } from 'react';
import { closeConsole, openConsole, preloadConsole, useConsoleOpen } from '@/components/console-store';

/** Opens the console: the hero «Abrir consola» on a desktop and the navbar one on a phone (hero-madera.tsx draws what is inside). */
export function ConsoleButton({ className, children }: { className: string; children: ReactNode }) {
  const open = useConsoleOpen();
  return (
    <button
      className={className}
      type='button'
      data-console-button=''
      aria-controls='console'
      aria-expanded={open}
      onPointerEnter={() => void preloadConsole()}
      onFocus={() => void preloadConsole()}
      onClick={(event) => (open ? closeConsole() : openConsole(event.currentTarget))}
    >
      {children}
    </button>
  );
}
