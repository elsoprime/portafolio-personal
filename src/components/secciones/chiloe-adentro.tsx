import { BandaStill, type BandaProps, type ImagenesBanda } from './banda-still';
import './chiloe-adentro.css';

/**
 * Chiloé adentro (banda1, after Stack — S17). T4a: the server still of the woodland trio, the dominant state at the visit's hour.
 * This file is where the scene unit plugs in (T4c): the five 2.5D layers drawn on the 1914 × 822 mask coordinates over the mix of
 * the three paintings, the bruma and the glass, driven by `atmosfera-store` and paused by `use-escena-animable`.
 */

export const BOSQUE = {
  nombre: 'bosque',
  anchos: [780, 1200, 1440],
  ancho: 1440,
  alto: 618,
} as const;

const IMAGENES: ImagenesBanda = { dia: BOSQUE, atardecer: BOSQUE, noche: BOSQUE };

export function ChiloeAdentro({ estado, fase, encima, debajo }: BandaProps) {
  return <BandaStill id='banda1' estado={estado} fase={fase} encima={encima} debajo={debajo} imagenes={IMAGENES} />;
}
