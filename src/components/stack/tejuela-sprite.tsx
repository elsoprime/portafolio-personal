/**
 * The shingle art of the Stack wall (T3, C; lámina 03-pagina-escritorio-v2, burned marks of v3), defined once and drawn by every tejuela with <use>: the
 * rounded shingle in raw wood, its paint (var(--c), the course colour) worn at the edges, procedural grain, shading, the nails. Wood,
 * outline and nail colours are the madera literals of design/system.md. Decorative.
 */
const SHAPE = 'M3 2H165V88C165 131 138 152 84 153C30 152 3 131 3 88Z';
const PAINT = 'M7 6H161V88C161 127 136 148 84 149C32 148 7 127 7 88Z';
const RIM = 'M3 88C3 131 30 152 84 153C138 152 165 131 165 88';

/** Wood grain: long dark streaks, fine fibres and pale flecks out of two fractal noises. */
function Grain({ id, seed, dark = [2.6, -1.42], fine = [3.2, -2.1] }: { id: string; seed: number; dark?: [number, number]; fine?: [number, number] }) {
  return (
    <filter id={id} x='0' y='0' width='1' height='1' colorInterpolationFilters='sRGB'>
      <feTurbulence type='fractalNoise' baseFrequency='.48 .016' numOctaves={3} seed={seed} result='n' />
      <feTurbulence type='fractalNoise' baseFrequency='1.4 .05' numOctaves={1} seed={seed + 5} result='f' />
      <feColorMatrix in='n' type='matrix' values={`0 0 0 0 .24 0 0 0 0 .13 0 0 0 0 .06 ${dark[0]} 0 0 0 ${dark[1]}`} result='dark' />
      <feColorMatrix in='f' type='matrix' values={`0 0 0 0 .24 0 0 0 0 .13 0 0 0 0 .06 ${fine[0]} 0 0 0 ${fine[1]}`} result='fine' />
      <feColorMatrix in='n' type='matrix' values='0 0 0 0 1 0 0 0 0 .93 0 0 0 0 .83 -2.4 0 0 0 .98' result='light' />
      <feMerge>
        <feMergeNode in='light' />
        <feMergeNode in='dark' />
        <feMergeNode in='fine' />
      </feMerge>
    </filter>
  );
}

/** Worn paint: a wavy edge and chips near the rim, where the raw wood shows. */
function Worn({ id, seed }: { id: string; seed: number }) {
  return (
    <filter id={id} x='-6%' y='-6%' width='112%' height='112%' colorInterpolationFilters='sRGB'>
      <feTurbulence type='fractalNoise' baseFrequency='.06 .045' numOctaves={3} seed={seed} result='n' />
      <feDisplacementMap in='SourceGraphic' in2='n' scale={10} xChannelSelector='R' yChannelSelector='G' result='d' />
      <feTurbulence type='fractalNoise' baseFrequency='.09' numOctaves={2} seed={seed + 9} result='s' />
      <feColorMatrix in='s' type='matrix' values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 20 0 0 0 -13.6' result='spots' />
      <feMorphology in='SourceAlpha' operator='erode' radius={17} result='inner' />
      <feComposite in='spots' in2='inner' operator='out' result='chips' />
      <feComposite in='d' in2='chips' operator='out' />
    </filter>
  );
}

/**
 * Pyrography (lámina v3): the mark burned into the paint. A rough, charred edge (noise displacement), the ink #2a1608 at .85, a darker
 * inner rim and a scorch halo around it: dark wood on the light paints (`burn-l`), pale scorched paint on the dark ones (`burn-d`).
 */
function Burn({ id, scorch, scorchOpacity }: { id: string; scorch: string; scorchOpacity: number }) {
  return (
    <filter id={id} x='-25%' y='-25%' width='150%' height='150%' colorInterpolationFilters='sRGB'>
      <feTurbulence type='fractalNoise' baseFrequency='1.7' numOctaves={2} seed={7} result='n' />
      <feDisplacementMap in='SourceAlpha' in2='n' scale={0.9} xChannelSelector='R' yChannelSelector='G' result='rough' />
      <feGaussianBlur in='rough' stdDeviation={0.16} result='soft' />
      <feMorphology in='soft' operator='dilate' radius={0.6} result='wide' />
      <feGaussianBlur in='wide' stdDeviation={0.75} result='halo' />
      <feFlood floodColor={scorch} floodOpacity={scorchOpacity} />
      <feComposite in2='halo' operator='in' result='scorch' />
      <feFlood floodColor='#2a1608' floodOpacity={0.85} />
      <feComposite in2='soft' operator='in' result='ink' />
      <feOffset in='soft' dx={0.4} dy={0.5} result='off' />
      <feComposite in='soft' in2='off' operator='out' result='edge' />
      <feGaussianBlur in='edge' stdDeviation={0.3} result='edgeb' />
      <feFlood floodColor='#140805' floodOpacity={0.55} />
      <feComposite in2='edgeb' operator='in' />
      <feComposite in2='soft' operator='in' result='inner' />
      <feMerge>
        <feMergeNode in='scorch' />
        <feMergeNode in='ink' />
        <feMergeNode in='inner' />
      </feMerge>
    </filter>
  );
}

function Nails({ at }: { at: Array<[number, number]> }) {
  return at.map(([cx, cy]) => (
    <g key={cx}>
      <circle cx={cx} cy={cy} r='3.6' fill='#3d2110' opacity='.45' />
      <circle cx={cx} cy={cy - 1} r='3.2' fill='url(#tj-nail)' />
    </g>
  ));
}

const TWO_NAILS: Array<[number, number]> = [
  [44, 47],
  [124, 48],
];
const PAINTED: Array<{ id: string; nails: Array<[number, number]> }> = [
  { id: 'a', nails: TWO_NAILS },
  { id: 'b', nails: [[84, 46]] },
  { id: 'c', nails: [[38, 48], [130, 46]] },
];

/** `marks`: the brand marks the wall burns (Simple Icons paths, 24 × 24), each defined once and drawn with <use href='#id'>. */
export function TejuelaSprite({ marks }: { marks: Array<{ id: string; path: string }> }) {
  return (
    <svg className='sprite' aria-hidden='true' focusable='false'>
      <defs>
        <Burn id='burn-l' scorch='#6b3f23' scorchOpacity={0.32} />
        <Burn id='burn-d' scorch='#e2c491' scorchOpacity={0.62} />
        <path id='tj-shape' d={SHAPE} />
        <path id='tj-paint-shape' d={PAINT} />
        <clipPath id='tj-clip'>
          <path d={SHAPE} />
        </clipPath>
        <linearGradient id='tj-raw' x1='0' y1='0' x2='0' y2='1'>
          <stop offset='0' stopColor='#e2c491' />
          <stop offset='1' stopColor='#c39461' />
        </linearGradient>
        <linearGradient id='tj-back' x1='0' y1='0' x2='0' y2='1'>
          <stop offset='0' stopColor='#f1e4c8' />
          <stop offset='1' stopColor='#e3cc9f' />
        </linearGradient>
        <linearGradient id='tj-shade' x1='0' y1='0' x2='0' y2='1'>
          <stop offset='0' stopColor='#ffedd3' stopOpacity='.2' />
          <stop offset='.3' stopColor='#ffedd3' stopOpacity='0' />
          <stop offset='.8' stopColor='#3d2110' stopOpacity='0' />
          <stop offset='1' stopColor='#3d2110' stopOpacity='.28' />
        </linearGradient>
        <radialGradient id='tj-nail' cx='.35' cy='.35' r='.75'>
          <stop offset='0' stopColor='#f6dfa4' />
          <stop offset='.55' stopColor='#b98b57' />
          <stop offset='1' stopColor='#5b3a22' />
        </radialGradient>
        <Grain id='tj-grain-1' seed={4} />
        <Grain id='tj-grain-2' seed={31} />
        <Grain id='tj-grain-3' seed={58} />
        <Grain id='tj-grain-raw' seed={77} dark={[2.99, -1.633]} fine={[3.68, -2.415]} />
        <Worn id='tj-worn-1' seed={12} />
        <Worn id='tj-worn-2' seed={40} />
        <Worn id='tj-worn-3' seed={66} />
      </defs>
      {PAINTED.map(({ id, nails }, index) => (
        <symbol id={`tj-${id}`} key={id} viewBox='0 0 168 156' preserveAspectRatio='none'>
          <use href='#tj-shape' fill='url(#tj-raw)' />
          <use href='#tj-paint-shape' style={{ fill: 'var(--c)' }} filter={`url(#tj-worn-${index + 1})`} clipPath='url(#tj-clip)' />
          <rect width='168' height='156' filter={`url(#tj-grain-${index + 1})`} clipPath='url(#tj-clip)' opacity='.62' />
          <use href='#tj-shape' fill='url(#tj-shade)' />
          <path d={RIM} fill='none' stroke='#3d2110' strokeOpacity='.42' strokeWidth='9' clipPath='url(#tj-clip)' />
          <path d={RIM} transform='translate(0 -6)' fill='none' stroke='#ffedd3' strokeOpacity='.22' strokeWidth='1.5' clipPath='url(#tj-clip)' />
          <use href='#tj-shape' fill='none' stroke='#3d2110' strokeWidth='1.6' vectorEffect='non-scaling-stroke' />
          <Nails at={nails} />
        </symbol>
      ))}
      {marks.map(({ id, path }) => (
        <symbol id={id} key={id} viewBox='0 0 24 24'>
          <path d={path} />
        </symbol>
      ))}
      <symbol id='tj-bare' viewBox='0 0 168 156' preserveAspectRatio='none'>
        <use href='#tj-shape' fill='url(#tj-back)' />
        <rect width='168' height='156' filter='url(#tj-grain-raw)' clipPath='url(#tj-clip)' opacity='.6' />
        <use href='#tj-shape' fill='url(#tj-shade)' />
        <path d={RIM} fill='none' stroke='#6b3f23' strokeOpacity='.35' strokeWidth='8' clipPath='url(#tj-clip)' />
        <use href='#tj-shape' fill='none' stroke='#5b3a22' strokeWidth='1.6' vectorEffect='non-scaling-stroke' />
        <Nails at={TWO_NAILS} />
      </symbol>
    </svg>
  );
}
