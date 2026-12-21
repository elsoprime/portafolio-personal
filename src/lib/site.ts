import { visibleSections } from './sections';
import { getSiteProfile } from './profile';
import { getExperiences } from './strapi';

/** Public name and role (S11), as the hero shows them; the document title and the share card use them. */
export const SITE_NAME = 'Esteban Leonardo';
export const SITE_ROLE = 'Desarrollador Full Stack';
/** Default page description: the About and hero copy of the profile, nothing new (S11). */
export const SITE_DESCRIPTION =
  'Esteban Leonardo, desarrollador full stack en Ancud, Chiloé. Diseño y construyo productos web completos: la interfaz que ves y la API que la sostiene.';

/** Data every page needs: the profile and which home sections exist (for the navbar and the home page). */
export async function getSiteContext() {
  const [profile, experiences] = await Promise.all([getSiteProfile(), getExperiences()]);
  const sections = visibleSections({
    hasExperiences: experiences.length > 0,
    hasGithub: Boolean(profile.githubUrl),
  });
  return { profile, experiences, sections };
}
