import type { z } from 'zod';
import type {
  ExperienceSchema,
  MitoSchema,
  PhotoSchema,
  ProfileSchema,
  ProjectSchema,
  SkillSchema,
} from '@/lib/strapi-schemas';

export { MitoSchema } from '@/lib/strapi-schemas';
export type Mito = z.output<typeof MitoSchema>;

// Domain types are the output of the Strapi schemas (src/lib/strapi-schemas.ts); never hand-written.
export type Project = z.output<typeof ProjectSchema>;
export type Artifact = NonNullable<Project['artifact']>;
/** The figure identifies a myth independently of any project. */
export type Carving = Mito['figura'];
export type Profile = z.output<typeof ProfileSchema>;
export type ProfileSkill = Profile['skills'][number];
export type ProfileEducation = NonNullable<Profile['education']>;
export type Photo = z.output<typeof PhotoSchema>;
export type Experience = z.output<typeof ExperienceSchema>;
export type Skill = z.output<typeof SkillSchema>;
