import { BandaStill, type BandaProps, type ImagenesBanda } from './banda-still';
import { FaroEscena } from './faro/faro-escena';
import './faro-ancud.css';

/**
 * Faro de Ancud (contact and footer — S17, T4d): the server still of the faro trio, the dominant state at the visit's hour, right after
 * the Contacto section, which the stylesheet lays over it (faro-ancud.css). `FaroEscena` (client) mounts over the still the coast
 * canvas with the trio's mixed frame, the animated water that samples it, the foam on the reefs and the beam, driven by the single
 * atmosphere (`atmosfera-store`) and paused by `use-escena-animable`. Without JS, or with reduced motion, the still is the scene.
 */

const FARO_COSTA = {
  nombre: 'faro',
  anchos: [780, 1200, 1344],
  ancho: 1440,
  alto: 810,
} as const;

const FARO_ATARDECER = {
  nombre: 'faro',
  anchos: [780, 1200, 1440],
  ancho: 1440,
  alto: 810,
} as const;

const IMAGENES: ImagenesBanda = { dia: FARO_COSTA, atardecer: FARO_ATARDECER, noche: FARO_COSTA };

export function FaroAncud({ estado, fase, encima, debajo }: BandaProps) {
  return (
    <>
      <BandaStill id='faro' estado={estado} fase={fase} encima={encima} debajo={debajo} imagenes={IMAGENES} />
      <FaroEscena fase={fase} />
    </>
  );
}
