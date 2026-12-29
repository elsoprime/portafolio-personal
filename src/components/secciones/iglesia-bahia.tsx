import { BandaStill, type BandaProps, type ImagenesBanda } from './banda-still';
import { MareaDeLuz } from './iglesia/marea-de-luz';
import './iglesia-bahia.css';

/**
 * Iglesia y bahía (banda2, after Proyectos — S17): the approved «Marea de luz» scene (T4b). The server still of the
 * church trio (the dominant state at the visit's hour) stays underneath and serves without JS; the client unit
 * (`iglesia/marea-de-luz.tsx`) mounts its four canvases inside the same band and drives them from the one atmosphere
 * clock: the mixed sky, the live sun and moon, the bruma in banks and the leaves with their pointer gust.
 */

const IGLESIA = {
  nombre: 'iglesia',
  anchos: [780, 1200, 1440],
  ancho: 1440,
  alto: 617,
} as const;

const IMAGENES: ImagenesBanda = { dia: IGLESIA, atardecer: IGLESIA, noche: IGLESIA };

export function IglesiaBahia({ estado, fase, encima, debajo }: BandaProps) {
  return (
    <>
      <BandaStill id='banda2' estado={estado} fase={fase} encima={encima} debajo={debajo} imagenes={IMAGENES} />
      <MareaDeLuz />
    </>
  );
}
