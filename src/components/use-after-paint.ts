import { useEffect, useState } from 'react';

/** False until the page has painted and the browser is idle (after `load`): for work that must not compete with the LCP. */
export function useAfterPaint(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    let cancelIdle = (): void => {};
    const schedule = (): void => {
      if (typeof window.requestIdleCallback === 'function') {
        const id = window.requestIdleCallback(() => !cancelled && setReady(true), { timeout: 2000 });
        cancelIdle = () => window.cancelIdleCallback(id);
      } else {
        const id = window.setTimeout(() => !cancelled && setReady(true), 300);
        cancelIdle = () => window.clearTimeout(id);
      }
    };
    if (document.readyState === 'complete') schedule();
    else window.addEventListener('load', schedule, { once: true });
    return () => {
      cancelled = true;
      window.removeEventListener('load', schedule);
      cancelIdle();
    };
  }, []);
  return ready;
}
