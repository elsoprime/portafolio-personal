import type { Metadata, ResolvingMetadata } from 'next';
import { preload } from 'react-dom';
import { HabitacionScene } from '@/components/room/habitacion-scene';
import { approximateSunHours, getAncudClock } from '@/lib/ancud-time';
import { env } from '@/lib/env';
import { buildHousePanels } from '@/lib/house-panels';
import { shelfBooks } from '@/lib/room-books';
import { ROOM_PICTURES } from '@/lib/room-habitacion';
import { vitrinaTrophies } from '@/lib/room-vitrina';
import { WALL_SIZES, type WindowView } from '@/lib/room-pictures';
import { computeSceneInputs } from '@/lib/scene-inputs';
import { parseSceneOverride } from '@/lib/scene-override';
import { getSiteContext } from '@/lib/site';
import { getMyths, getPhotos, getProjects } from '@/lib/strapi';
import { fetchAncudWeather } from '@/lib/weather';

export async function generateMetadata(_props: unknown, parent: ResolvingMetadata): Promise<Metadata> {
  const { openGraph } = await parent;
  return {
    title: 'La habitación',
    description: 'La habitación del palafito amarillo: el escritorio, la cama, los libros y la ventana al golfo de Ancud.',
    alternates: { canonical: '/habitacion' },
    openGraph: { ...openGraph, url: '/habitacion' },
  };
}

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
 * the published projects that have an object (T2); the shelf the Trayectoria and the photo the portrait (T3). The console gets the pier's
 * own data (the same panels as `/`), so its commands answer the same here.
 */
export default async function HabitacionPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const now = env.HERO_SCENE_NOW ? new Date(env.HERO_SCENE_NOW) : new Date();
  preloadFront(computeSceneInputs({ now, weather: null }).time.t >= 0.5 ? 'night' : 'day');
  const query = await searchParams;
  const search = new URLSearchParams(Object.entries(query).flatMap(([key, value]): [string, string][] => (typeof value === 'string' ? [[key, value]] : [])));
  const override = parseSceneOverride(search.toString(), process.env.NODE_ENV === 'development');
  const [weather, projects, { profile, experiences, sections }, myths, photos] = await Promise.all([fetchAncudWeather(), getProjects(), getSiteContext(), getMyths(), getPhotos()]);
  const panels = buildHousePanels({ profile, projects, myths, photos, experiences, sectionIds: sections.map((section) => section.id) });
  const { displayName, headline, about, hobbies, portraitUrl, portraitAlternateUrl, portraitAspect } = profile;
  const sun = weather ? { sunrise: weather.sunrise, sunset: weather.sunset } : approximateSunHours(getAncudClock(now));
  const night = computeSceneInputs({ now, weather, override }).time.t;
  return (
    <main id='contenido'>
      {/* The window follows the clock only when nothing pins the hour. */}
      <HabitacionScene
        night={night}
        sun={sun}
        live={override.time === undefined && env.HERO_SCENE_NOW === undefined}
        trophies={vitrinaTrophies(projects)}
        books={shelfBooks(experiences, profile.education)}
        profile={{ displayName, headline, about, hobbies, portraitUrl, portraitAlternateUrl, portraitAspect }}
        panels={panels}
      />
    </main>
  );
}
