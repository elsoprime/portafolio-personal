/**
 * The pure sky of Marea de luz (banda2 — odd/tasks/bandas-secciones.md T4b): the printed-disk patches, the edge
 * feathers, the shore mask, the live-astro inks, the bruma banks and the mobile crop, transcribed from the approved
 * canvas (design/bandas-secciones/entrega-chiloe-v2/referencia.html, `sea` with i = 1 — the iglesia band). The printed
 * sun and moon of the day and night paintings are hidden under a cloud patch taken from the same sky; the patches were
 * re-measured on the shipped stills (`public/secciones/iglesia-*.avif`, 1440 × 617 native drawn into the lab's
 * 1440 × 618 canvas): the night patch [529, 89] covers the printed moon (measured disc centre (533, 90)) and the day
 * patch [491, 79] covers the printed sun's clouded glow exactly as the approved lab rendered it — the live sun and moon
 * of `atmosfera.astros(…, 1)` are the only astros the visitor sees.
 *
 * These constants sit beside `recorrido-chiloe.ts` (which the three scene units share); the orchestrator may fold them
 * into it at integration. Pure: the unit tests pin every literal; the scene unit (`iglesia/marea-de-luz.tsx`) paints.
 */

/** The lab's seeded generator (referencia.html `randomSource`): an LCG the bruma banks and the leaves share, in order. */
export function crearAzar(semilla: number): () => number {
  let seed = semilla;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const limitar = (x: number): number => Math.min(1, Math.max(0, x));

/** The value noise of the plume tiles (referencia.html: a 128² grid of the seed-531 stream, bilinear smoothstep). */
export function crearRuido(): (x: number, y: number) => number {
  const grains = crearAzar(531);
  const grid = Float32Array.from({ length: 16384 }, grains);
  return (x: number, y: number): number => {
    const a = Math.floor(x);
    const b = Math.floor(y);
    const u = x - a;
    const v = y - b;
    const s = u * u * (3 - 2 * u);
    const t = v * v * (3 - 2 * v);
    const j = (b & 127) * 128;
    const k = ((b + 1) & 127) * 128;
    const l = a & 127;
    const r = (a + 1) & 127;
    const filaA = (grid[j + l] ?? 0) * (1 - s) + (grid[j + r] ?? 0) * s;
    const filaB = (grid[k + l] ?? 0) * (1 - s) + (grid[k + r] ?? 0) * s;
    return filaA * (1 - t) + filaB * t;
  };
}

// ---------- The sky of the iglesia band (1440 × 618, `LIENZO.lienzo.iglesia`) ----------

/** Which printed disk each painting of the trio carries and where its cloud patch comes from (`{ dx }` to the right). */
export const PARCHES = {
  dia: { x: 491, y: 79, r: 52, dx: 102 },
  noche: { x: 529, y: 89, r: 48, dx: 104 },
  atardecer: null,
} as const satisfies Record<'dia' | 'noche' | 'atardecer', { x: number; y: number; r: number; dx: number } | null>;

/** The vertical destination-in stops of the lab's `feather`: the sky and the coast fade into the sections around them. */
export function DESBEZADO(frente: boolean): ReadonlyArray<readonly [number, number]> {
  return [
    [0, 0],
    [0.045, 0.24],
    [0.16, 1],
    [0.77, 1],
    [0.91, frente ? 0.35 : 0.08],
    [0.985, 0],
    [1, 0],
  ];
}

/** The shore mask of the iglesia band (the lab's land gradient, i = 1): transparent above 47 %, opaque below 59 %. */
export const TITULO_COSTA = { desde: 0.47, hasta: 0.59 } as const;

/** The warm wash the sky paints over the trio, from the top down to 375 px (the lab's `wash`). */
export const TINTE_ALTURA = 375 as const;

/** The inks of the live sun and moon (the lab's glow gradients, radii and disc fills). */
export const ASTRO = {
  sol: { radio: 30, glow: 190, nucleo: '#fff8bbff', medio: '#ffcc728c', disco: '#fff8cee0' },
  luna: { radio: 23, glow: 107, nucleo: '#dcf5ffff', medio: '#a8e0ff64', disco: '#eef9ffed' },
} as const;

/** The warm wash the sky paints over the trio, 375 px from the top (the lab's `wash`): day, warm and night triples. */
export function tinteCielo(fase: number): { rgb: [number, number, number]; alfa: number } {
  const warm = 1 - Math.abs(1 - fase);
  const dusk = limitar(fase - 1);
  const rgb = [115, 156, 203].map(
    (v, j) => Math.round(v * (1 - warm - dusk) + [129, 52, 78][j]! * warm + [6, 19, 51][j]! * dusk),
  ) as [number, number, number];
  return { rgb, alfa: 0.4 - 0.28 * warm };
}

/** The lab's binary night flag (the bruma drops to ×0.72, the leaves change inks) — the clock, not the section tone. */
export function esNoche(hora: number): boolean {
  return hora >= 20 || hora < 7;
}

// ---------- The bruma: banks of plume tiles falling through the band ----------

/** The bruma planes: low-res canvases the CSS stretches over the band (soft mist, as painted in the lab). */
export const LIENZO_BAHO = { w: 700, h: 216 } as const;

/** One plume tile: 224 × 104 of seeded fbm noise, three tiles per band. */
export const PLUMA = { w: 224, h: 104, semillas: [3, 18, 47] } as const;

export type BancoBruma = {
  z: 0 | 1 | 2;
  x: number;
  offset: number;
  wave: number;
  scale: number;
  speed: number;
  shape: 0 | 1 | 2;
};

/** The 51 banks of the iglesia band from the lab's stream (seed 155 + 1), in order — the leaves continue the stream. */
export function bancosDeBruma(azar: () => number): BancoBruma[] {
  return Array.from({ length: 51 }, (_, j) => {
    const z = (j % 3) as 0 | 1 | 2;
    return {
      z,
      x: azar(),
      offset: azar(),
      wave: azar() * 6.28,
      scale: 0.72 + azar() * 0.56,
      speed: 0.8 + azar() * 0.45,
      shape: Math.floor(azar() * 3) as 0 | 1 | 2,
    };
  });
}

export type PosicionBanco = { age: number; x: number; y: number; w: number; h: number; rotacion: number; alfa: number };

/** Where a bank is at `seconds` with `drop` accumulated: drift, fall, wave, size, wobble and alpha. The far banks (z 0)
 *  hover over the bay, the near ones sweep the whole band (the lab's `mist`, i = 1: bottoms 78, 130 and −48). */
export function posicionBanco(banco: BancoBruma, seconds: number, drop: number, noche: boolean, densidad: number): PosicionBanco {
  const z = banco.z;
  const age = (banco.offset + drop * banco.speed * (0.028 + z * 0.017)) % 1;
  const x = ((banco.x + seconds * (0.003 + z * 0.004) + 0.036 * Math.sin(banco.wave + seconds * 0.27)) % 1) * 1010 - 155;
  const bottom = z === 0 ? 78 : z === 1 ? 130 : -48;
  const y = bottom + age * (z === 2 ? 149 : 90) + Math.sin(seconds * 0.53 + banco.wave) * 5;
  const w = (335 + z * 40) * banco.scale * (0.86 + age * 0.32);
  const h = (54 + z * 22) * banco.scale;
  const rotacion = 0.052 * Math.sin(seconds * 0.36 + banco.wave);
  const alfa = limitar(Math.sin(age * Math.PI) * [0.84, 0.73, 0.49][z]! * (noche ? 0.72 : 1) * densidad / 100);
  return { age, x, y, w, h, rotacion, alfa };
}

// ---------- The mobile crop ----------

/** The lab paints the iglesia band over a 753-wide slice centred on 37 % of the painting on a phone (the church stays
 *  in view); on a desk the whole 1440-wide canvas. */
export const RECORTES = { escritorio: { ancho: 1440, centro: 0 }, movil: { ancho: 753, centro: 0.37 } } as const;

export function recorte(movil: boolean): { ancho: number; desplazamiento: number } {
  const r = movil ? RECORTES.movil : RECORTES.escritorio;
  return { ancho: r.ancho, desplazamiento: (1440 - r.ancho) * r.centro };
}
