import { cssVars } from '@/lib/css-vars';
import type { Estado } from '@/lib/atmosfera';

/** One state's still of a scene: the painting name in public/secciones/, its srcset widths and the aspect the img declares. */
export type ImagenBanda = { nombre: string; anchos: readonly number[]; ancho: number; alto: number };
export type ImagenesBanda = Record<Estado, ImagenBanda>;
export type BandaProps = { estado: Estado; fase: number; encima: string; debajo: string };

const ESTADOS: readonly Estado[] = ['dia', 'atardecer', 'noche'];
/** Full width on desktop; on a phone the band is 320 px tall, so the painting covers it about 750 px wide. */
const SIZES = '(max-width: 900px) 750px, 100vw';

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
        const mayor = imagen.anchos[imagen.anchos.length - 1] ?? imagen.ancho;
        return (
          <picture key={est} className={`banda-still banda-still-${est}`}>
            <source type='image/avif' srcSet={imagen.anchos.map((w) => `/secciones/${nombre}-${w}.avif ${w}w`).join(', ')} sizes={SIZES} />
            <img
              className='reveal'
              src={`/secciones/${nombre}-${mayor}.webp`}
              srcSet={imagen.anchos.map((w) => `/secciones/${nombre}-${w}.webp ${w}w`).join(', ')}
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
