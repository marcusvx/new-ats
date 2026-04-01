"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AnyEventSchema =
  exports.CandidateTagUpdatedEventSchema =
  exports.ApplicationStatusChangedEventSchema =
  exports.ApplicationCreatedEventSchema =
  exports.WorkExperienceUpdatedEventSchema =
  exports.CandidateUpdatedEventSchema =
  exports.BaseEventSchema =
    void 0;
const zod_1 = require("zod");
// ──────────────────────────────────────────────
// Base event wrapper
// ──────────────────────────────────────────────
exports.BaseEventSchema = zod_1.z.object({
  eventId: zod_1.z.string().uuid(),
  occurredAt: zod_1.z.string().datetime(),
  lsn: zod_1.z.string(),
});
// ──────────────────────────────────────────────
// Candidate events
// ──────────────────────────────────────────────
exports.CandidateUpdatedEventSchema = exports.BaseEventSchema.extend({
  type: zod_1.z.literal("candidate.updated"),
  payload: zod_1.z.object({
    id: zod_1.z.string().uuid(),
    fullName: zod_1.z.string(),
    email: zod_1.z.string(),
    phone: zod_1.z.string().nullish(),
    location: zod_1.z.string().nullish(),
    currentTitle: zod_1.z.string().nullish(),
    seniority: zod_1.z
      .enum(["Intern", "Junior", "Mid", "Senior", "Lead", "Principal"])
      .nullish(),
    linkedinUrl: zod_1.z.string().nullish(),
    updatedAt: zod_1.z.string().datetime(),
  }),
});
// ──────────────────────────────────────────────
// Work experience events
// ──────────────────────────────────────────────
exports.WorkExperienceUpdatedEventSchema = exports.BaseEventSchema.extend({
  type: zod_1.z.literal("work_experience.updated"),
  payload: zod_1.z.object({
    id: zod_1.z.string().uuid(),
    candidateId: zod_1.z.string().uuid(),
    company: zod_1.z.string(),
    title: zod_1.z.string(),
    description: zod_1.z.string().nullish(),
    startDate: zod_1.z.string().datetime(),
    endDate: zod_1.z.string().datetime().nullish(),
    updatedAt: zod_1.z.string().datetime(),
  }),
});
// ──────────────────────────────────────────────
// Application events
// ──────────────────────────────────────────────
exports.ApplicationCreatedEventSchema = exports.BaseEventSchema.extend({
  type: zod_1.z.literal("application.created"),
  payload: zod_1.z.object({
    id: zod_1.z.string().uuid(),
    candidateId: zod_1.z.string().uuid(),
    jobId: zod_1.z.string().uuid(),
    currentStageId: zod_1.z.string().uuid().nullish(),
    status: zod_1.z.enum(["active", "hired", "rejected", "withdrawn"]),
    score: zod_1.z.number().int().nullish(),
    appliedAt: zod_1.z.string().datetime(),
    updatedAt: zod_1.z.string().datetime(),
  }),
});
exports.ApplicationStatusChangedEventSchema = exports.BaseEventSchema.extend({
  type: zod_1.z.literal("application.status_changed"),
  payload: zod_1.z.object({
    id: zod_1.z.string().uuid(),
    candidateId: zod_1.z.string().uuid(),
    jobId: zod_1.z.string().uuid(),
    previousStatus: zod_1.z.enum(["active", "hired", "rejected", "withdrawn"]),
    newStatus: zod_1.z.enum(["active", "hired", "rejected", "withdrawn"]),
    currentStageId: zod_1.z.string().uuid().nullish(),
    updatedAt: zod_1.z.string().datetime(),
  }),
});
// ──────────────────────────────────────────────
// Tag events
// ──────────────────────────────────────────────
exports.CandidateTagUpdatedEventSchema = exports.BaseEventSchema.extend({
  type: zod_1.z.literal("candidate_tag.updated"),
  payload: zod_1.z.object({
    candidateId: zod_1.z.string().uuid(),
    tags: zod_1.z.array(zod_1.z.string()),
    updatedAt: zod_1.z.string().datetime(),
  }),
});
// Union of all events
exports.AnyEventSchema = zod_1.z.discriminatedUnion("type", [
  exports.CandidateUpdatedEventSchema,
  exports.WorkExperienceUpdatedEventSchema,
  exports.ApplicationCreatedEventSchema,
  exports.ApplicationStatusChangedEventSchema,
  exports.CandidateTagUpdatedEventSchema,
]);
//# sourceMappingURL=events.js.map
