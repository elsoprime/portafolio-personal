export type Project = {
  id: number;
  title: string;
  excerpt: string;
  tech: string[];
  category: string;
  tags: string[];
  github?: string;
  live?: string;
  featured?: boolean;
};

export type Post = {
  id: number;
  title: string;
  excerpt: string;
  tags: string[];
  readTime?: number;
};

export type ProfileSkill = {
  name: string;
  level: string;
  group: string;
};

export type ProfileEducation = {
  title: string;
  institution: string;
  period: string;
  highlight: string;
};

export type Profile = {
  displayName: string;
  headline: string;
  availability: string;
  heroCommand: string;
  heroDescription: string;
  contactEmail: string;
  githubUrl: string;
  linkedinUrl: string;
  solve: string[];
  skills: ProfileSkill[];
  education: ProfileEducation;
  portraitUrl: string;
  portraitOpacity: number;
  portraitBlur: number;
  portraitScale: number;
  portraitX: number;
  portraitY: number;
  maskStop: number;
};

export const fallbackProjects: Project[] = [
  {
    id: 1,
    title: 'E-Commerce Headless',
    excerpt:
      'Plataforma B2B con catálogo dinámico, checkout modular y panel editorial conectado a CMS.',
    tech: ['Next.js', 'TypeScript', 'Strapi'],
    category: 'ecommerce',
    tags: ['web', 'full-stack', 'cms'],
    featured: true,
  },
  {
    id: 2,
    title: 'Dashboard de Operaciones',
    excerpt:
      'Panel analítico para monitoreo de métricas, alertas y trazabilidad en tiempo real.',
    tech: ['React', 'PostgreSQL', 'Docker'],
    category: 'dashboard',
    tags: ['kpi', 'analytics', 'operaciones'],
  },
  {
    id: 3,
    title: 'Portal de Contenido',
    excerpt:
      'Sitio editorial optimizado para SEO con routing dinámico y publicación desde CMS.',
    tech: ['App Router', 'ISR', 'SEO'],
    category: 'website',
    tags: ['seo', 'contenido'],
  },
];

export const fallbackProfile: Profile = {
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
  portraitUrl: '/profile-placeholder.svg',
  portraitOpacity: 0.92,
  portraitBlur: 10,
  portraitScale: 1,
  portraitX: 0,
  portraitY: 0,
  maskStop: 72,
};
