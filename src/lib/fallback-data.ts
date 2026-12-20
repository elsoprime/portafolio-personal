import type { Profile } from '@/types/content';

export const fallbackProfile: Profile & { portraitUrl: string } = {
  displayName: 'Tu Nombre',
  headline: 'Desarrollador Full-Stack',
  availability: 'Disponible para nuevos retos',
  heroCommand: 'cat profile.md',
  heroDescription:
    'Diseño y construyo productos web con foco en experiencia, rendimiento y arquitectura mantenible.',
  contactEmail: 'tu@email.com',
  githubUrl: 'https://github.com/tu-usuario',
  linkedinUrl: 'https://www.linkedin.com/in/tu-usuario',
  solve: [
    'Convierto requerimientos difusos en interfaces claras y medibles.',
    'Acelero frontends sin sacrificar calidad técnica ni accesibilidad.',
    'Diseño arquitectura pragmática para iterar rápido sin deuda descontrolada.',
  ],
  skills: [
    { name: 'Next.js', level: 'avanzado', group: 'Core Stack' },
    { name: 'TypeScript', level: 'avanzado', group: 'Core Stack' },
    { name: 'React', level: 'avanzado', group: 'Core Stack' },
    { name: 'Node.js', level: 'intermedio', group: 'Especialidad' },
    { name: 'Strapi', level: 'intermedio', group: 'Especialidad' },
    { name: 'PostgreSQL', level: 'intermedio', group: 'Especialidad' },
  ],
  education: {
    title: 'Ingeniería en Informática',
    institution: 'Tu institución',
    period: '2019 - 2024',
    highlight: 'Enfoque en desarrollo web y arquitectura de software',
  },
  about: undefined,
  hobbies: [],
  portraitUrl: '/profile-placeholder.svg',
  portraitOpacity: 0.92,
  portraitBlur: 10,
  portraitScale: 1,
  portraitX: 0,
  portraitY: 0,
  maskStop: 72,
};
