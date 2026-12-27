import type { MetadataRoute } from 'next';
import { env } from '@/lib/env';

/** The public pages; `/proyectos?category=` filters share the `/proyectos` canonical and are not listed. */
const PATHS = ['/', '/proyectos', '/cocina', '/habitacion'];

export default function sitemap(): MetadataRoute.Sitemap {
  return PATHS.map((path) => ({ url: new URL(path, env.NEXT_PUBLIC_SITE_URL).href }));
}
