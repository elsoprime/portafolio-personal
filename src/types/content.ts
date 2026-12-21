import type { z } from 'zod';
import type {
  ExperienceSchema,
  PhotoSchema,
  ProfileSchema,
  ProjectSchema,
  SkillSchema,
} from '@/lib/strapi-schemas';

// Domain types are the output of the Strapi schemas (src/lib/strapi-schemas.ts); never hand-written.
export type Project = z.output<typeof ProjectSchema>;
export type Artifact = NonNullable<Project['artifact']>;
/** Optional mythological carving of the cocina repisa (S3): Strapi's `carving`. */
export type Carving = NonNullable<Project['carving']>;
export type Profile = z.output<typeof ProfileSchema>;
export type ProfileSkill = Profile['skills'][number];
export type ProfileEducation = NonNullable<Profile['education']>;
export type Photo = z.output<typeof PhotoSchema>;
export type Experience = z.output<typeof ExperienceSchema>;
export type Skill = z.output<typeof SkillSchema>;
