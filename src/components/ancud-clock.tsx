'use client';

import { useEffect, useState } from 'react';
import { formatClock, getAncudClock } from '@/lib/ancud-time';

/**
 * Ancud clock. Renders the server time first (hydration-safe), then corrects it right after mount
 * and ticks on every minute boundary.
 */
export function AncudClock({ initial }: { initial: string }) {
  const [time, setTime] = useState(initial);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const now = new Date();
      setTime(formatClock(getAncudClock(now)));
      timer = setTimeout(tick, 60_000 - (now.getTime() % 60_000) + 50);
    };
    timer = setTimeout(tick, 0);
    return () => clearTimeout(timer);
  }, []);

  return <time id='clock'>{time}</time>;
}
