import { visibleSections } from './sections';
import { getSiteProfile } from './profile';
import { getExperiences } from './strapi';

/** Data every page needs: the profile and which home sections exist (for the navbar and the home page). */
export async function getSiteContext() {
  const [profile, experiences] = await Promise.all([getSiteProfile(), getExperiences()]);
  const sections = visibleSections({
    hasExperiences: experiences.length > 0,
    hasGithub: Boolean(profile.githubUrl),
  });
  return { profile, experiences, sections };
}
