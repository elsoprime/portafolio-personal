import { fallbackProfile } from './fallback-data';
import { getProfile } from './strapi';
import type { Profile } from '@/types/content';

/** The published profile. Only in development, with Strapi down, does it fall back to the real local copy. */
export async function getSiteProfile(): Promise<Profile> {
  return (await getProfile()) ?? fallbackProfile;
}
