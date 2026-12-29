import { BandaStill, type BandaProps, type ImagenesBanda } from './banda-still';
import './iglesia-bahia.css';

/**
 * Iglesia y bahía (banda2, after Proyectos — S17). T4a: the server still of the church trio, the dominant state at the visit's hour.
 * This file is where the scene unit plugs in (T4b): Marea de luz — the mixed sky, the live sun and moon (`astros` of atmosfera.ts),
 * the bruma in banks and the leaves, driven by `atmosfera-store` and paused by `use-escena-animable`.
 */

const IGLESIA = {
  nombre: 'iglesia',
  anchos: [780, 1200, 1440],
  ancho: 1440,
  alto: 617,
} as const;

const IMAGENES: ImagenesBanda = { dia: IGLESIA, atardecer: IGLESIA, noche: IGLESIA };

export function IglesiaBahia({ estado, fase, encima, debajo }: BandaProps) {
  return <BandaStill id='banda2' estado={estado} fase={fase} encima={encima} debajo={debajo} imagenes={IMAGENES} />;
}
