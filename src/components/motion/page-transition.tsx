'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

type PageTransitionProps = {
  children: ReactNode;
};

const PAGE_TRANSITIONS_ENABLED =
  process.env.NEXT_PUBLIC_ENABLE_PAGE_TRANSITIONS !== 'false';

export function PageTransition({ children }: PageTransitionProps) {
  const pathname = usePathname();
  const shouldReduceMotion = useReducedMotion();

  if (!PAGE_TRANSITIONS_ENABLED) {
    return <>{children}</>;
  }

  const initial = shouldReduceMotion
    ? { opacity: 0 }
    : { opacity: 0, y: 12 };
  const animate = shouldReduceMotion
    ? { opacity: 1 }
    : { opacity: 1, y: 0 };
  const exit = shouldReduceMotion
    ? { opacity: 0 }
    : { opacity: 0, y: -6 };
  const duration = shouldReduceMotion ? 0.14 : 0.24;

  return (
    <AnimatePresence mode='wait' initial={false}>
      <motion.main
        key={pathname}
        className='page-transition'
        initial={initial}
        animate={animate}
        exit={exit}
        transition={{ duration, ease: [0.25, 0.46, 0.45, 0.94] }}
      >
        {children}
      </motion.main>
    </AnimatePresence>
  );
}
