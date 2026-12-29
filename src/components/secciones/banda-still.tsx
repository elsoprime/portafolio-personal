import { cssVars } from '@/lib/css-vars';
import type { Estado } from '@/lib/atmosfera';
import { anchosDelStill, type EscenaRecursos } from '@/lib/secciones-recursos';

/** One state's still of a scene: the scene (the painting name in public/secciones/) and the aspect the img declares. The srcset widths
 *  are those the scene's canvas could also load on each profile (`anchosDelStill`, secciones-recursos.ts). */
export type ImagenBanda = { nombre: EscenaRecursos; ancho: number; alto: number };
export type ImagenesBanda = Record<Estado, ImagenBanda>;
export type BandaProps = { estado: Estado; fase: number; encima: string; debajo: string };

const ESTADOS: readonly Estado[] = ['dia', 'atardecer', 'noche'];
/** Full width on desktop; on a phone the band is 320 px tall, so the painting covers it about 750 px wide. */
const SIZES = '(max-width: 900px) 750px, 100vw';
const MOVIL = '(max-width: 900px)';
const lista = (nombre: string, anchos: readonly number[], formato: 'avif' | 'webp'): string => anchos.map((w) => `/secciones/${nombre}-${w}.${formato} ${w}w`).join(', ');

/**
 * The server still of a band (S17): the picture of the dominant state at the rendered hour, the other two beside it hidden (display
 * none until the hour calls them — nothing loads until it does, and the follower switches `data-estado` without a React render).
 * Decorative: `aria-hidden`, `data-banda`/`data-estado`/`data-fase` for the e2e and the scene units, lazy, no layout shift (the img
 * declares the painting's aspect, the band crops it with cover). The scene units (T4b–T4d) mount their canvas over this wrapper.
 */
export function BandaStill({ id, estado, fase, encima, debajo, imagenes }: BandaProps & { id: string; imagenes: ImagenesBanda }) {
  return (
    <div
      className='band'
      data-banda={id}
      data-estado={estado}
      data-fase={fase.toFixed(3)}
      aria-hidden='true'
      style={cssVars({ '--encima': encima, '--debajo': debajo })}
    >
      {ESTADOS.map((est) => {
        const imagen = imagenes[est];
        const nombre = `${imagen.nombre}-${est}`;
        const escritorio = anchosDelStill(imagen.nombre, 'desktop');
        const movil = anchosDelStill(imagen.nombre, 'mobile');
        return (
          <picture key={est} className={`banda-still banda-still-${est}`}>
            <source type='image/avif' media={MOVIL} srcSet={lista(nombre, movil, 'avif')} sizes={SIZES} />
            <source type='image/avif' srcSet={lista(nombre, escritorio, 'avif')} sizes={SIZES} />
            <source type='image/webp' media={MOVIL} srcSet={lista(nombre, movil, 'webp')} sizes={SIZES} />
            <img
              className='reveal'
              src={`/secciones/${nombre}-${imagen.ancho}.webp`}
              srcSet={lista(nombre, escritorio, 'webp')}
              sizes={SIZES}
              width={imagen.ancho}
              height={imagen.alto}
              alt=''
              loading='lazy'
              decoding='async'
            />
          </picture>
        );
      })}
    </div>
  );
}
