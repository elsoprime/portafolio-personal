import type { CSSProperties } from 'react';

/** Inline style that only sets CSS custom properties (for example `--i` for staggered reveals). */
export function cssVars(vars: Record<`--${string}`, string | number>): CSSProperties {
  return vars;
}
