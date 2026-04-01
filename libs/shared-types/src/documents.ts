import { z } from "zod";

// ──────────────────────────────────────────────
// candidates_v1 document shape
// ──────────────────────────────────────────────

export const CandidateDocumentSchema = z.object({
  id: z.string().uuid(),
  full_name: z.string(),
  current_title: z.string().nullish(),
  location: z.string().nullish(),
  seniority: z
    .enum(["Intern", "Junior", "Mid", "Senior", "Lead", "Principal"])
    .nullish(),
  skills: z.array(z.string()).default([]),
  certifications: z.array(z.string()).default([]),
  experience_text: z.string().default(""),
  applied_job_ids: z.array(z.string()).default([]),
  last_applied_job_title: z.string().nullish(),
  tags: z.array(z.string()).default([]),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
  // populated in Phase 5
  profile_vector: z.array(z.number()).nullish(),
});

export type CandidateDocument = z.infer<typeof CandidateDocumentSchema>;

// ──────────────────────────────────────────────
// applications_v1 document shape
// ──────────────────────────────────────────────

export const ApplicationDocumentSchema = z.object({
  id: z.string().uuid(),
  job_id: z.string().uuid(),
  candidate_id: z.string().uuid(),
  candidate_name: z.string(),
  candidate_skills: z.array(z.string()).default([]),
  candidate_tags: z.array(z.string()).default([]),
  current_stage_name: z.string().nullish(),
  status: z.enum(["active", "hired", "rejected", "withdrawn"]),
  score: z.number().int().nullish(),
  applied_at: z.string().datetime(),
  form_answers_text: z.string().default(""),
  updated_at: z.string().datetime(),
});

export type ApplicationDocument = z.infer<typeof ApplicationDocumentSchema>;
