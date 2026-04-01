import { z } from "zod";

// ──────────────────────────────────────────────
// Base event wrapper
// ──────────────────────────────────────────────

export const BaseEventSchema = z.object({
  eventId: z.string().uuid(),
  occurredAt: z.string().datetime(),
  lsn: z.string(),
});

// ──────────────────────────────────────────────
// Candidate events
// ──────────────────────────────────────────────

export const CandidateUpdatedEventSchema = BaseEventSchema.extend({
  type: z.literal("candidate.updated"),
  payload: z.object({
    id: z.string().uuid(),
    fullName: z.string(),
    email: z.string(),
    phone: z.string().nullish(),
    location: z.string().nullish(),
    currentTitle: z.string().nullish(),
    seniority: z
      .enum(["Intern", "Junior", "Mid", "Senior", "Lead", "Principal"])
      .nullish(),
    linkedinUrl: z.string().nullish(),
    updatedAt: z.string().datetime(),
  }),
});

export type CandidateUpdatedEvent = z.infer<typeof CandidateUpdatedEventSchema>;

// ──────────────────────────────────────────────
// Work experience events
// ──────────────────────────────────────────────

export const WorkExperienceUpdatedEventSchema = BaseEventSchema.extend({
  type: z.literal("work_experience.updated"),
  payload: z.object({
    id: z.string().uuid(),
    candidateId: z.string().uuid(),
    company: z.string(),
    title: z.string(),
    description: z.string().nullish(),
    startDate: z.string().datetime(),
    endDate: z.string().datetime().nullish(),
    updatedAt: z.string().datetime(),
  }),
});

export type WorkExperienceUpdatedEvent = z.infer<
  typeof WorkExperienceUpdatedEventSchema
>;

// ──────────────────────────────────────────────
// Application events
// ──────────────────────────────────────────────

export const ApplicationCreatedEventSchema = BaseEventSchema.extend({
  type: z.literal("application.created"),
  payload: z.object({
    id: z.string().uuid(),
    candidateId: z.string().uuid(),
    jobId: z.string().uuid(),
    currentStageId: z.string().uuid().nullish(),
    status: z.enum(["active", "hired", "rejected", "withdrawn"]),
    score: z.number().int().nullish(),
    appliedAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  }),
});

export type ApplicationCreatedEvent = z.infer<
  typeof ApplicationCreatedEventSchema
>;

export const ApplicationStatusChangedEventSchema = BaseEventSchema.extend({
  type: z.literal("application.status_changed"),
  payload: z.object({
    id: z.string().uuid(),
    candidateId: z.string().uuid(),
    jobId: z.string().uuid(),
    previousStatus: z.enum(["active", "hired", "rejected", "withdrawn"]),
    newStatus: z.enum(["active", "hired", "rejected", "withdrawn"]),
    currentStageId: z.string().uuid().nullish(),
    updatedAt: z.string().datetime(),
  }),
});

export type ApplicationStatusChangedEvent = z.infer<
  typeof ApplicationStatusChangedEventSchema
>;

// ──────────────────────────────────────────────
// Tag events
// ──────────────────────────────────────────────

export const CandidateTagUpdatedEventSchema = BaseEventSchema.extend({
  type: z.literal("candidate_tag.updated"),
  payload: z.object({
    candidateId: z.string().uuid(),
    tags: z.array(z.string()),
    updatedAt: z.string().datetime(),
  }),
});

export type CandidateTagUpdatedEvent = z.infer<
  typeof CandidateTagUpdatedEventSchema
>;

// Union of all events
export const AnyEventSchema = z.discriminatedUnion("type", [
  CandidateUpdatedEventSchema,
  WorkExperienceUpdatedEventSchema,
  ApplicationCreatedEventSchema,
  ApplicationStatusChangedEventSchema,
  CandidateTagUpdatedEventSchema,
]);

export type AnyEvent = z.infer<typeof AnyEventSchema>;
