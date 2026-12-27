import type { Metadata } from 'next';
import { preload } from 'react-dom';
import { HabitacionScene } from '@/components/room/habitacion-scene';
import { approximateSunHours, getAncudClock } from '@/lib/ancud-time';
import { env } from '@/lib/env';
import { ROOM_PICTURES } from '@/lib/room-habitacion';
import { vitrinaTrophies } from '@/lib/room-vitrina';
import { WALL_SIZES, type WindowView } from '@/lib/room-pictures';
import { computeSceneInputs } from '@/lib/scene-inputs';
import { parseSceneOverride } from '@/lib/scene-override';
import { getProjects } from '@/lib/strapi';
import { fetchAncudWeather } from '@/lib/weather';

export const metadata: Metadata = {
  title: 'La habitación',
  description: 'La habitación del palafito amarillo: el escritorio, la cama, los libros y la ventana al golfo de Ancud.',
  alternates: { canonical: '/habitacion' },
};

/**
 * Asks for the front wall and the view of the window that shows at this hour, as `/cocina` does (AVIF only, with the srcset and sizes of
 * the `<picture>`): one file each, the ones the room waits for. The other view loads with the document at low priority. It must run before
 * the page awaits anything, or the hints miss the HTML head: so the hour is the seasonal one (the weather's sunrise and sunset differ by
 * minutes, at twilight only) and the dev `?hora` does not move it.
 */
function preloadFront(view: WindowView): void {
  const front = ROOM_PICTURES.faceSrcSet('frente', 'avif');
  preload(front.split(' ')[0] ?? '', { as: 'image', type: 'image/avif', fetchPriority: 'high', imageSrcSet: front, imageSizes: WALL_SIZES });
  const window = ROOM_PICTURES.windowSrcSet('avif', view);
  preload(window.split(' ')[0] ?? '', { as: 'image', type: 'image/avif', fetchPriority: 'high', imageSrcSet: window, imageSizes: ROOM_PICTURES.windowSizes() });
}

/**
 * The yellow house opens onto the room (T1b). Rendered per visit: the window shows the day or the night of the real hour of Ancud, as the Hero
 * (HERO_SCENE_NOW in dev and tests; the dev-only `?hora=dia|noche` pins it, parsed with Zod and ignored in production). The vitrina shows
 * the published projects that have an object (T2).
 */
export default async function HabitacionPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const now = env.HERO_SCENE_NOW ? new Date(env.HERO_SCENE_NOW) : new Date();
  preloadFront(computeSceneInputs({ now, weather: null }).time.t >= 0.5 ? 'night' : 'day');
  const query = await searchParams;
  const search = new URLSearchParams(Object.entries(query).flatMap(([key, value]): [string, string][] => (typeof value === 'string' ? [[key, value]] : [])));
  const override = parseSceneOverride(search.toString(), process.env.NODE_ENV === 'development');
  const [weather, projects] = await Promise.all([fetchAncudWeather(), getProjects()]);
  const sun = weather ? { sunrise: weather.sunrise, sunset: weather.sunset } : approximateSunHours(getAncudClock(now));
  const night = computeSceneInputs({ now, weather, override }).time.t;
  return (
    <main id='contenido'>
      {/* The window follows the clock only when nothing pins the hour. */}
      <HabitacionScene night={night} sun={sun} live={override.time === undefined && env.HERO_SCENE_NOW === undefined} trophies={vitrinaTrophies(projects)} />
    </main>
  );
}
