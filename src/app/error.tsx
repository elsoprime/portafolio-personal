'use client';

// Shown when content cannot be loaded (for example, when Strapi is unavailable).
export default function ErrorPage({
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  return (
    <main className='shell'>
      <section className='subpage-hero'>
        <p className='kicker'>~$ status</p>
        <h1 className='title compact'>Contenido no disponible</h1>
        <p className='subcopy'>No pudimos cargar esta página. Intentá de nuevo en unos minutos.</p>
        <button type='button' className='cta-primary' onClick={() => unstable_retry()}>
          Reintentar
        </button>
      </section>
    </main>
  );
}
