import { BandaStill, type BandaProps, type ImagenesBanda } from './banda-still';
import { BosqueLienzo } from './bosque/bosque-lienzo';
import { MensajeBosque, type MensajeBosqueProps } from './bosque/mensaje-bosque';
import './chiloe-adentro.css';

/**
 * Chiloé adentro (banda1, after Stack — S17): the server still of the woodland trio (the dominant state at the visit's hour: serves
 * without JS, holds the layout, CLS 0) with the canvas scene of T4c over it — five 2.5D planes cut from the mix of the three
 * paintings, parallax, interior mist and glass (`bosque/`), driven by `atmosfera-store` and paused by `use-escena-animable`.
 */

export const BOSQUE = {
  nombre: 'bosque',
  ancho: 1440,
  alto: 618,
} as const;

const IMAGENES: ImagenesBanda = { dia: BOSQUE, atardecer: BOSQUE, noche: BOSQUE };

export function ChiloeAdentro({ estado, fase, encima, debajo, mensaje }: BandaProps & { mensaje?: MensajeBosqueProps }) {
  return (
    <>
      <BandaStill id='banda1' estado={estado} fase={fase} encima={encima} debajo={debajo} imagenes={IMAGENES} />
      <MensajeBosque {...mensaje} />
      <BosqueLienzo />
    </>
  );
}
