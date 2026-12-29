import { ChiloeAdentro } from '@/components/secciones/chiloe-adentro';
import { EscenaSeguidora } from '@/components/secciones/escena-seguidora';
import { FaroAncud } from '@/components/secciones/faro-ancud';
import { IglesiaBahia } from '@/components/secciones/iglesia-bahia';
import { getPageWalk } from '@/components/secciones/page-walk';
import type { BandaProps } from '@/components/secciones/banda-still';
import type { MensajeBosqueProps } from '@/components/secciones/bosque/mensaje-bosque';
import { bordesBanda } from '@/lib/atmosfera';
import { cssVars } from '@/lib/css-vars';
import { getSiteContext } from '@/lib/site';

type SectionProps = {
  id: string;
  /** Shell command shown above the title, e.g. `cat sobre-mi.md`. */
  kicker: string;
  title: string;
  /**
   * Part of the scene of the home (owner's L9, one single hour for everything). Every home section is; /proyectos renders the same
   * `proyectos` id on its own page, so that one id opts out of the scene there (projects-section.tsx).
   */
  walk?: boolean;
  children?: React.ReactNode;
};

/**
 * The band or still that follows a section (S17): Chiloé adentro after Stack, Iglesia y bahía after Proyectos, the Faro de Ancud
 * after Contacto (contact + footer). Each one is the scene unit's own component (T4b–T4d plug in there); T4a renders their server
 * still of the dominant state.
 */
const BANDA_DESEMPUES: Record<string, ((props: BandaProps & { mensaje?: MensajeBosqueProps }) => React.ReactNode) | null> = {
  stack: ChiloeAdentro,
  proyectos: IglesiaBahia,
  contacto: FaroAncud,
};

/**
 * A home section (fix-puerta-retrato T3, B): the title carved on a wooden plaque, its number on a tejuela. The plaque swings in on
 * its nails as it scrolls into view (`.reveal`). On the home (walk, owner's L9) it paints the single scene hour (atmosfera.ts):
 * the canvas colours, the AA inks of the hour and the tone, followed by its band's still when it has one; the first one mounts the
 * client follower of the atmosphere.
 */
export async function Section({ id, kicker, title, walk = id !== 'proyectos', children }: SectionProps) {
  const [{ sections, profile }, escena] = await Promise.all([getSiteContext(), getPageWalk()]);
  const num = sections.find((section) => section.id === id)?.num.replace(/\.$/, '');
  const primero = walk && sections[0]?.id === id;
  const Banda = walk ? (BANDA_DESEMPUES[id] ?? null) : null;
  // What lies above the faro's top edge is what precedes Contacto: a band (banda2 after Proyectos) or a section (Trayectoria).
  const previa = sections[sections.findIndex((section) => section.id === id) - 1]?.id;
  const tras = previa && BANDA_DESEMPUES[previa] ? 'banda' : 'seccion';
  const bordes = bordesBanda(id === 'contacto' ? 'faro' : '', escena.colores, tras);

  return (
    <>
      {primero ? <EscenaSeguidora /> : null}
      <section
        className='section'
        id={id}
        aria-labelledby={`t-${id}`}
        data-escena={walk ? id : undefined}
        data-tone={walk ? escena.tono : undefined}
        style={
          walk
            ? cssVars({
                '--base': escena.colores.base,
                '--end': escena.colores.fin,
                '--tinte': escena.colores.tinte,
                '--tinta': escena.tinta.texto,
                '--tinta-fuerte': escena.tinta.fuerte,
                '--tinta-suave': escena.tinta.suave,
                '--tinta-acento': escena.tinta.acento,
                '--tinta-primario': escena.tinta.primario,
              })
            : undefined
        }
      >
        <header className='sec-head'>
          <p className='kicker reveal-type'>
            <span className='prompt'>~$</span> {kicker}
          </p>
          <div className='plaque reveal'>
            {num ? (
              <span className='tejuela-num' aria-hidden='true'>
                {num}
              </span>
            ) : null}
            <h2 className='section-title' id={`t-${id}`} tabIndex={-1}>
              {title}
            </h2>
          </div>
        </header>
        {children}
      </section>
      {Banda ? (
        <Banda
          estado={escena.estado}
          fase={escena.fase}
          encima={bordes.encima}
          debajo={bordes.debajo}
          tras={tras}
          mensaje={{ titulo: profile.forestTitle, texto: profile.forestMessage }}
        />
      ) : null}
    </>
  );
}
