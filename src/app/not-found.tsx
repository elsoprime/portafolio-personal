import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Página no encontrada',
};

// Unknown routes (404). Next adds `noindex` to this page; the layout around it is the site's root layout.
export default function NotFound() {
  return (
    <main className='content'>
      <section className='section'>
        <p className='kicker'>
          <span className='prompt'>~$</span> status 404
        </p>
        <h1 className='section-title'>Página no encontrada</h1>
        <p className='lead' style={{ marginBottom: 22 }}>
          La dirección que buscás no existe o cambió de lugar.
        </p>
        <Link className='cta-primary' href='/'>
          Volver al inicio
        </Link>
      </section>
    </main>
  );
}
