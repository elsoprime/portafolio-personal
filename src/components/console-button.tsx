'use client';

import { closeConsole, openConsole, preloadConsole, useConsoleOpen } from '@/components/console-store';

/** Opens the console: the navbar "Consola" and the hero "Abrir consola" pill (the artboard's two buttons). */
export function ConsoleButton({ className, label }: { className: string; label: string }) {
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
      <kbd>~</kbd> {label}
    </button>
  );
}
