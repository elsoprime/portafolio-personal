'use client';

import { useEffect } from 'react';

// Shown when content cannot be loaded (for example, when Strapi is unavailable).
export default function ErrorPage({
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  // A failed /cocina replaces the pier mid-transition: lift the dark curtain it drew, or this page stays hidden under it.
  useEffect(() => {
    delete document.documentElement.dataset.kitchenLeaving;
  }, []);

  return (
    <main className='content'>
      <section className='section'>
        <p className='kicker'>
          <span className='prompt'>~$</span> status
        </p>
        <h1 className='section-title'>Contenido no disponible</h1>
        <p className='lead' style={{ marginBottom: 22 }}>
          No pudimos cargar esta página. Intentá de nuevo en unos minutos.
        </p>
        <button type='button' className='cta-primary' onClick={() => unstable_retry()}>
          Reintentar
        </button>
      </section>
    </main>
  );
}
