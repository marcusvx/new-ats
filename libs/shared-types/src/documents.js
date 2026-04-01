"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ApplicationDocumentSchema = exports.CandidateDocumentSchema = void 0;
const zod_1 = require("zod");
// ──────────────────────────────────────────────
// candidates_v1 document shape
// ──────────────────────────────────────────────
exports.CandidateDocumentSchema = zod_1.z.object({
  id: zod_1.z.string().uuid(),
  full_name: zod_1.z.string(),
  current_title: zod_1.z.string().nullish(),
  location: zod_1.z.string().nullish(),
  seniority: zod_1.z
    .enum(["Intern", "Junior", "Mid", "Senior", "Lead", "Principal"])
    .nullish(),
  skills: zod_1.z.array(zod_1.z.string()).default([]),
  certifications: zod_1.z.array(zod_1.z.string()).default([]),
  experience_text: zod_1.z.string().default(""),
  applied_job_ids: zod_1.z.array(zod_1.z.string()).default([]),
  last_applied_job_title: zod_1.z.string().nullish(),
  tags: zod_1.z.array(zod_1.z.string()).default([]),
  created_at: zod_1.z.string().datetime(),
  updated_at: zod_1.z.string().datetime(),
  // populated in Phase 5
  profile_vector: zod_1.z.array(zod_1.z.number()).nullish(),
});
// ──────────────────────────────────────────────
// applications_v1 document shape
// ──────────────────────────────────────────────
exports.ApplicationDocumentSchema = zod_1.z.object({
  id: zod_1.z.string().uuid(),
  job_id: zod_1.z.string().uuid(),
  candidate_id: zod_1.z.string().uuid(),
  candidate_name: zod_1.z.string(),
  candidate_skills: zod_1.z.array(zod_1.z.string()).default([]),
  candidate_tags: zod_1.z.array(zod_1.z.string()).default([]),
  current_stage_name: zod_1.z.string().nullish(),
  status: zod_1.z.enum(["active", "hired", "rejected", "withdrawn"]),
  score: zod_1.z.number().int().nullish(),
  applied_at: zod_1.z.string().datetime(),
  form_answers_text: zod_1.z.string().default(""),
  updated_at: zod_1.z.string().datetime(),
});
//# sourceMappingURL=documents.js.map
