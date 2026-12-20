import {
  siAstro,
  siBlender,
  siCplusplus,
  siCss,
  siDocker,
  siExpress,
  siFigma,
  siHtml5,
  siJavascript,
  siMongodb,
  siMysql,
  siNestjs,
  siNextdotjs,
  siNodedotjs,
  siOpenjdk,
  siPostgresql,
  siPython,
  siReact,
  siRedis,
  siSass,
  siStrapi,
  siTailwindcss,
  siTypescript,
  siVuedotjs,
  siWebgl,
  siWordpress,
  type SimpleIcon,
} from 'simple-icons';

type TechBrand = {
  path: string;
  hex: string;
  title: string;
  /** CSS color for the glyph: the brand hex, or the theme text color when the brand is black. */
  color: string;
};

const techBrandMap: Record<string, SimpleIcon> = {
  nextjs: siNextdotjs,
  nextdotjs: siNextdotjs,
  react: siReact,
  typescript: siTypescript,
  javascript: siJavascript,
  nodejs: siNodedotjs,
  nodedotjs: siNodedotjs,
  express: siExpress,
  nestjs: siNestjs,
  postgresql: siPostgresql,
  mongodb: siMongodb,
  mysql: siMysql,
  redis: siRedis,
  docker: siDocker,
  strapi: siStrapi,
  tailwind: siTailwindcss,
  tailwindcss: siTailwindcss,
  figma: siFigma,
  astro: siAstro,
  vue: siVuedotjs,
  vuedotjs: siVuedotjs,
  html: siHtml5,
  html5: siHtml5,
  css: siCss,
  sass: siSass,
  python: siPython,
  cpp: siCplusplus,
  cplusplus: siCplusplus,
  wordpress: siWordpress,
  java: siOpenjdk,
  webgl: siWebgl,
  blender: siBlender,
};

// Brand colors the artboard overrides (simple-icons ships OpenJDK in black).
const brandColorOverrides: Record<string, string> = {
  java: '#E76F00',
};

const techAliases: Record<string, string> = {
  next: 'nextjs',
  nextjs14: 'nextjs',
  nextjs15: 'nextjs',
  nextjs16: 'nextjs',
  reactjs: 'react',
  ts: 'typescript',
  tsx: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  node: 'nodejs',
  nodedotjs: 'nodejs',
  expressjs: 'express',
  nest: 'nestjs',
  nestjsframework: 'nestjs',
  postgres: 'postgresql',
  postgre: 'postgresql',
  postgresql14: 'postgresql',
  postgresql15: 'postgresql',
  postgresql16: 'postgresql',
  mongodbatlas: 'mongodb',
  mongo: 'mongodb',
  mdb: 'mongodb',
  tailwind: 'tailwindcss',
  tailwindcssv4: 'tailwindcss',
  vuejs: 'vue',
  html: 'html5',
  c: 'cplusplus',
  cplus: 'cplusplus',
  cplusplus: 'cplusplus',
  cpp: 'cplusplus',
  wp: 'wordpress',
  openjdk: 'java',
};

function normalizeTechName(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\+\+/g, 'pp')
    .replace(/[+]/g, 'plus')
    .replace(/[.\s/_-]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function resolveCanonicalKey(normalized: string): string {
  if (techBrandMap[normalized]) {
    return normalized;
  }

  const alias = techAliases[normalized];
  if (alias) {
    return alias;
  }

  if (normalized.includes('next')) return 'nextjs';
  if (normalized.includes('react')) return 'react';
  if (normalized.includes('typescript')) return 'typescript';
  if (normalized.includes('javascript')) return 'javascript';
  if (normalized.includes('node')) return 'nodejs';
  if (normalized.includes('postgres')) return 'postgresql';
  if (normalized.includes('mongo')) return 'mongodb';
  if (normalized.includes('tailwind')) return 'tailwindcss';
  if (normalized.includes('docker')) return 'docker';
  if (normalized.includes('strapi')) return 'strapi';
  if (normalized.includes('python')) return 'python';
  if (normalized.includes('cpp') || normalized.includes('cplusplus')) return 'cplusplus';

  return normalized;
}

export function getTechBrand(name: string): TechBrand | null {
  const normalized = normalizeTechName(name);
  const key = resolveCanonicalKey(normalized);
  const icon = techBrandMap[key];

  if (!icon) return null;

  return {
    path: icon.path,
    hex: icon.hex,
    title: icon.title,
    color: brandColorOverrides[key] ?? (icon.hex === '000000' ? 'var(--text-strong)' : `#${icon.hex}`),
  };
}
