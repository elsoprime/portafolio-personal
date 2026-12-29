import { BandaStill, type BandaProps, type ImagenesBanda } from './banda-still';
import './faro-ancud.css';

/**
 * Faro de Ancud (contacto y pie — S17). T4a: the server still of the faro trio, the dominant state at the visit's hour, mounted
 * after the Contacto section so it reads as contact + footer. This file is where the scene unit plugs in (T4d): the animated ocean
 * sampling the already-mixed frame, the foam on the cliffs, the beam (`haz` of atmosfera.ts), driven by `atmosfera-store` and
 * paused by `use-escena-animable`. The visual work of the faro is NOT part of T4a — only the still and the seam.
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
  return <BandaStill id='faro' estado={estado} fase={fase} encima={encima} debajo={debajo} imagenes={IMAGENES} />;
}
