import { Navbar } from '@/components/layout/navbar';
import { ScrollEffects } from '@/components/layout/scroll-effects';
import { FOOTER_SEGMENT, getPageWalk } from '@/components/secciones/page-walk';
import { cssVars } from '@/lib/css-vars';
import { getSiteContext } from '@/lib/site';
import { fetchAncudWeather } from '@/lib/weather';

export async function SiteFrame({ children }: { children: React.ReactNode }) {
  const [{ profile, sections }, weather, walk] = await Promise.all([getSiteContext(), fetchAncudWeather(), getPageWalk()]);
  // The last stretch of the walk of the home (A, lámina v3); only the home's stylesheet rules paint it (`main:has(> #hero) + footer`).
  const pie = walk.layout.segments.find((segment) => segment.id === FOOTER_SEGMENT);

  return (
    <>
      <a className='skip' href='#contenido'>
        Saltar al contenido
      </a>
      <div className='scroll-progress' aria-hidden='true' />
      <ScrollEffects />
      <Navbar sections={sections} />
      <main id='inicio'>{children}</main>
      <footer
        className='stagger'
        data-walk={pie ? FOOTER_SEGMENT : undefined}
        data-tone={pie?.tone}
        style={pie ? cssVars({ '--from': pie.from, '--to': pie.to }) : undefined}
      >
        <span>{'</>'} Construido y diseñado por {profile.displayName}</span>
        <span>Desde Ancud, Chiloé · paisaje inspirado en Chiloé</span>
        <span>Ilustración generada con IA y editada por {profile.displayName}</span>
        {weather ? (
          <span>
            Clima:{' '}
            <a href='https://open-meteo.com/' rel='noopener noreferrer' target='_blank'>
              Open-Meteo
            </a>{' '}
            (CC BY 4.0)
          </span>
        ) : null}
      </footer>
    </>
  );
}
