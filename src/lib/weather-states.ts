/**
 * The six scene weather states and their artboard labels. Kept free of Zod so client components can
 * list them without pulling the schema into the page's initial JavaScript (`weather.ts` builds the schema from this list).
 */

export const WEATHER_STATES = ['despejado', 'nublado', 'llovizna', 'lluvia', 'niebla', 'viento'] as const;
export type WeatherStateName = (typeof WEATHER_STATES)[number];

/** Artboard labels (lower-cased in the status line). */
export const WEATHER_LABELS = {
  despejado: 'Despejado',
  nublado: 'Nublado',
  llovizna: 'Llovizna',
  lluvia: 'Lluvia',
  niebla: 'Niebla',
  viento: 'Viento',
} as const satisfies Record<WeatherStateName, string>;
