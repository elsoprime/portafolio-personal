import type { PointerEventHandler } from 'react';
import { WEATHER_FX } from '@/lib/hero-fx';
import { phaseOpacities, phaseWeights } from '@/lib/hero-phase';
import { GEO, PLATE, bandPoint } from '@/lib/hud-clock';
import type { WeatherState } from '@/lib/weather';

/** The live drawing of the arc clock (lámina 03): the sky behind the plate's arch window, and over the plate the hour pips, the real-time notch, the ribbon line and the drag ring. */

const VIEW_BOX = `0 0 ${PLATE.width} ${PLATE.height}`;
const f1 = (n: number): string => n.toFixed(1);

const { window: win, band, porthole, ribbon } = GEO;
const RO = win.r + win.bleed;
const SKY_TOP = win.cy - RO;
const SKY_FOOT = win.foot + win.bleed;
const SKY_BOX = { x: f1(win.cx - RO), y: f1(SKY_TOP), width: f1(2 * RO), height: f1(SKY_FOOT - SKY_TOP) };
const WINDOW_PATH = `M${f1(win.cx - RO)} ${f1(SKY_FOOT)}L${f1(win.cx - RO)} ${f1(win.cy)}A${f1(RO)} ${f1(RO)} 0 0 1 ${f1(win.cx + RO)} ${f1(win.cy)}L${f1(win.cx + RO)} ${f1(SKY_FOOT)}Z`;

/** Deterministic stars (a small LCG) in the visible ring, between the porthole frame and the arch rim: every load paints the same sky. */
const STARS = (() => {
  let seed = 7;
  const rnd = (): number => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const rIn = porthole.r + 8;
  const rOut = win.r - 6;
  return Array.from({ length: 54 }, () => {
    const a = Math.PI * (0.01 + 0.98 * rnd());
    const r = rIn + rnd() * (rOut - rIn);
    return { cx: f1(win.cx + r * Math.cos(a)), cy: f1(win.cy - r * Math.sin(a)), r: (0.9 + rnd() * 1.4).toFixed(2), warm: rnd() > 0.6 };
  });
})();

/** The sky of the window: the same day / tarde / night weights as the hero pictures, the stars with the night and a veil with the weather. */
export function ArcSky({ t, weather }: { t: number; weather: WeatherState }) {
  const opacity = phaseOpacities(t);
  const overcast = WEATHER_FX[weather].overcast;
  const gradient = { gradientUnits: 'userSpaceOnUse', x1: 0, x2: 0, y1: f1(SKY_TOP), y2: f1(SKY_FOOT) } as const;
  return (
    <svg className='hud-cielo' viewBox={VIEW_BOX} aria-hidden='true' focusable='false'>
      <defs>
        <linearGradient id='hud-cielo-dia' {...gradient}>
          <stop offset={0} stopColor='#55a2f0' />
          <stop offset={1} stopColor='#9ecaf5' />
        </linearGradient>
        <linearGradient id='hud-cielo-tarde' {...gradient}>
          <stop offset={0} stopColor='#6d749b' />
          <stop offset={0.62} stopColor='#f69b4a' />
          <stop offset={1} stopColor='#ffdfa2' />
        </linearGradient>
        <linearGradient id='hud-cielo-noche' {...gradient}>
          <stop offset={0} stopColor='#060d1f' />
          <stop offset={1} stopColor='#132d42' />
        </linearGradient>
        <clipPath id='hud-ventana'>
          <path d={WINDOW_PATH} />
        </clipPath>
      </defs>
      <g clipPath='url(#hud-ventana)'>
        <rect {...SKY_BOX} fill='url(#hud-cielo-dia)' />
        <rect {...SKY_BOX} className='hud-fase' fill='url(#hud-cielo-tarde)' opacity={opacity.tarde.toFixed(3)} />
        <rect {...SKY_BOX} className='hud-fase' fill='url(#hud-cielo-noche)' opacity={opacity.night.toFixed(3)} />
        <g className='hud-fase' opacity={(phaseWeights(t).night * (1 - overcast * 0.6)).toFixed(3)}>
          {STARS.map((star, index) => (
            <circle key={index} cx={star.cx} cy={star.cy} r={star.r} fill={star.warm ? '#fff1c2' : 'rgb(190 212 255)'} />
          ))}
        </g>
        <rect {...SKY_BOX} className='hud-fase' fill='#4a5464' opacity={(overcast * 0.45).toFixed(3)} />
      </g>
    </svg>
  );
}

const PIPS = [0, 6, 12, 18, 24].map((hour) => bandPoint(hour * 60));

/** The ribbon line: on the curve of the empty ribbon (a quadratic through its centre), the text baseline a third of its size under the middle. */
const RIBBON_UNITS = 17.5;
const RIBBON_PATH = (() => {
  const ends = (ribbon.top + ribbon.bottom) / 2 + RIBBON_UNITS * 0.34;
  const peak = (ribbon.topPeak + ribbon.bottomPeak) / 2 + RIBBON_UNITS * 0.34;
  return `M${f1(ribbon.x0)} ${f1(ends)}Q${f1((ribbon.x0 + ribbon.x1) / 2)} ${f1(2 * peak - ends)} ${f1(ribbon.x1)} ${f1(ends)}`;
})();

/** The drag area: the ring of sky plus the carved band. */
const HIT_PATH = (() => {
  const out = band.rOut + 10;
  const inner = porthole.r + 6;
  return `M${f1(win.cx - out)} ${f1(win.cy)}A${f1(out)} ${f1(out)} 0 0 1 ${f1(win.cx + out)} ${f1(win.cy)}L${f1(win.cx + inner)} ${f1(win.cy)}A${f1(inner)} ${f1(inner)} 0 0 0 ${f1(win.cx - inner)} ${f1(win.cy)}Z`;
})();

type DragHandlers = { onPointerDown: PointerEventHandler; onPointerMove: PointerEventHandler; onPointerUp: PointerEventHandler; onPointerCancel: PointerEventHandler };

/** Over the plate: hour pips at 00, 06, 12, 18 and 24, the notch of the real Ancud time (Modo explorador only), the ribbon line and the drag ring. */
export function ArcOverlay({ liveMinutes, showNotch, drag }: { liveMinutes: number; showNotch: boolean; drag: DragHandlers }) {
  const notch = bandPoint(liveMinutes, 2);
  return (
    <svg className='hud-vivo hud-pieza' viewBox={VIEW_BOX} aria-hidden='true' focusable='false'>
      <defs>
        <path id='hud-cinta-linea' d={RIBBON_PATH} fill='none' />
      </defs>
      <g fill='#fff4ae' stroke='#140805' strokeWidth='1.2'>
        {PIPS.map((pip, index) => (
          <circle key={index} cx={f1(pip.x)} cy={f1(pip.y)} r={3.2} />
        ))}
      </g>
      {showNotch ? (
        <path
          className='hud-muesca'
          d='M-7 -8L7 -8L0 4Z'
          transform={`translate(${f1(notch.x)} ${f1(notch.y)}) rotate(${f1(notch.deg)})`}
          fill='#fff4ae'
          stroke='#140805'
          strokeWidth='1.6'
          strokeLinejoin='round'
        />
      ) : null}
      <text className='hud-cinta' fill='#f8fafc' textAnchor='middle' fontSize={RIBBON_UNITS} stroke='#140805' strokeOpacity='.45' strokeWidth='1' paintOrder='stroke'>
        <textPath href='#hud-cinta-linea' startOffset='50%'>
          Construyendo desde Ancud, Chiloé
        </textPath>
      </text>
      <path className='hud-hit' d={HIT_PATH} {...drag} />
    </svg>
  );
}

/** Weather glyphs in dark ink for the frosted centre glass (lámina 03). */
export function WeatherIcon({ state }: { state: WeatherState }) {
  return (
    <svg viewBox='0 0 24 24' aria-hidden='true' focusable='false'>
      {state === 'despejado' ? (
        <>
          <circle cx='12' cy='12' r='4.5' fill='#fff4ae' stroke='#d9531e' strokeWidth='1.5' />
          <path d='M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8' stroke='#d9531e' strokeWidth='1.6' strokeLinecap='round' />
        </>
      ) : state === 'nublado' ? (
        <path d='M7 18h10.5a4 4 0 0 0 .4-8 5.5 5.5 0 0 0-10.6-1.2A4.6 4.6 0 0 0 7 18Z' fill='#f8fafc' stroke='#140805' strokeWidth='1.4' />
      ) : state === 'llovizna' ? (
        <>
          <path d='M7 14h10.5a3.6 3.6 0 0 0 .4-7.2 5 5 0 0 0-9.7-1A4.1 4.1 0 0 0 7 14Z' fill='#f8fafc' stroke='#140805' strokeWidth='1.4' />
          <path d='M8.5 17l-.6 1.6M12.5 17l-.6 1.6M16.5 17l-.6 1.6M10.5 20l-.6 1.6M14.5 20l-.6 1.6' stroke='#152c3e' strokeWidth='1.6' strokeLinecap='round' />
        </>
      ) : state === 'lluvia' ? (
        <>
          <path d='M7 13h10.5a3.6 3.6 0 0 0 .4-7.2 5 5 0 0 0-9.7-1A4.1 4.1 0 0 0 7 13Z' fill='#9aa7b8' stroke='#140805' strokeWidth='1.4' />
          <path d='M8.5 15.5l-1.4 4.5M12.5 15.5l-1.4 4.5M16.5 15.5l-1.4 4.5' stroke='#152c3e' strokeWidth='1.8' strokeLinecap='round' />
        </>
      ) : state === 'niebla' ? (
        <path d='M4 8h16M6 12h12M4 16h16M7 20h10' stroke='#140805' strokeWidth='1.8' strokeLinecap='round' />
      ) : (
        <path d='M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h7' fill='none' stroke='#140805' strokeWidth='1.8' strokeLinecap='round' />
      )}
    </svg>
  );
}
