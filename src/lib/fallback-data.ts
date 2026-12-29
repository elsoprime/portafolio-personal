import type { Profile } from '@/types/content';

// Development-only copy of the real profile, used when Strapi is unreachable (see strapi.ts).
// It repeats what is published in Strapi; nothing here is invented.
export const fallbackProfile: Profile = {
  displayName: 'Esteban Leonardo',
  headline: 'Desarrollador Full Stack',
  availability: undefined,
  heroCommand: 'cat profile.md',
  heroDescription:
    'Diseño y construyo productos web completos: la interfaz que ves y la API que la sostiene.',
  contactEmail: undefined,
  githubUrl: 'https://github.com/elsoprime',
  linkedinUrl: undefined,
  solve: [],
  skills: [],
  education: undefined,
  about:
    'Soy Esteban Leonardo, desarrollador full stack en Ancud, al norte de la Isla Grande de Chiloé. Me mueve el cruce entre código y diseño: que algo funcione bien y también se sienta bien.',
  hobbies: ['diseño', 'programar', 'básquetbol', 'trotar', 'fotografía', 'videojuegos'],
  portraitUrl: undefined,
  portraitAlternateUrl: undefined,
  portraitAspect: undefined,
  portraitOpacity: 0.92,
  portraitBlur: 10,
  portraitScale: 1,
  portraitX: 0,
  portraitY: 0,
  maskStop: 72,
  forestTitle: undefined,
  forestMessage: undefined,
};
