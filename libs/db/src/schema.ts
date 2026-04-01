import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  integer,
  boolean,
  pgEnum,
  index,
  primaryKey,
  customType,
  jsonb,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// ──────────────────────────────────────────────
// Custom PostGIS geography(POINT, 4326) type
// ──────────────────────────────────────────────

export const geographyPoint = customType<{
  data: string; // WKT/WKB string as-stored
  driverData: string;
}>({
  dataType() {
    return "geography(POINT, 4326)";
  },
});

// ──────────────────────────────────────────────
// Enums
// ──────────────────────────────────────────────

export const seniorityEnum = pgEnum("seniority", [
  "Intern",
  "Junior",
  "Mid",
  "Senior",
  "Lead",
  "Principal",
]);

export const applicationStatusEnum = pgEnum("application_status", [
  "active",
  "hired",
  "rejected",
  "withdrawn",
]);

export const remoteTypeEnum = pgEnum("remote_type", [
  "on_site",
  "hybrid",
  "remote",
  "remote_global",
]);

// ──────────────────────────────────────────────
// Candidate
// ──────────────────────────────────────────────

export const candidate = pgTable(
  "candidates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    fullName: varchar("full_name", { length: 255 }).notNull(),
    email: varchar("email", { length: 255 }).notNull().unique(),
    phone: varchar("phone", { length: 50 }),
    // ── Location ─────────────────────────────
    city: text("city"),
    state: text("state"), // ISO code: "SP", "RJ"
    country: text("country").notNull().default("BR"),
    postalCode: text("postal_code"),
    location: geographyPoint("location"), // coords for radius search
    addressDisplay: text("address_display"), // human-readable, no index
    // ── Other fields ─────────────────────────
    currentTitle: varchar("current_title", { length: 255 }),
    seniority: seniorityEnum("seniority"),
    linkedinUrl: varchar("linkedin_url", { length: 512 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    index("idx_candidate_city_state").on(t.city, t.state),
    index("idx_candidate_country").on(t.country),
    // Partial GIST index — only rows that have coordinates
    index("idx_candidate_location")
      .using("gist", t.location)
      .where(sql`${t.location} IS NOT NULL`),
  ],
);

// ──────────────────────────────────────────────
// Work Experience
// ──────────────────────────────────────────────

export const workExperience = pgTable(
  "work_experiences",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    candidateId: uuid("candidate_id")
      .notNull()
      .references(() => candidate.id, { onDelete: "cascade" }),
    company: varchar("company", { length: 255 }).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    startDate: timestamp("start_date").notNull(),
    endDate: timestamp("end_date"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("idx_work_experience_candidate").on(t.candidateId)],
);

// ──────────────────────────────────────────────
// Skill  (normalized — "React" exists once)
// ──────────────────────────────────────────────

export const skill = pgTable("skills", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 100 }).notNull().unique(),
  slug: varchar("slug", { length: 100 }).notNull().unique(), // "react", "node-js"
});

export const candidateSkill = pgTable(
  "candidates_skills",
  {
    candidateId: uuid("candidate_id")
      .notNull()
      .references(() => candidate.id, { onDelete: "cascade" }),
    skillId: uuid("skill_id")
      .notNull()
      .references(() => skill.id),
    yearsOfExperience: integer("years_of_experience"),
  },
  (t) => [
    primaryKey({ columns: [t.candidateId, t.skillId] }),
    index("idx_candidate_skill_candidate").on(t.candidateId),
    index("idx_candidate_skill_skill").on(t.skillId), // reverse lookup
  ],
);

// ──────────────────────────────────────────────
// Tag  (normalized — each tag name exists once)
// ──────────────────────────────────────────────

export const tag = pgTable("tags", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 100 }).notNull().unique(),
  slug: varchar("slug", { length: 100 }).notNull().unique(),
});

export const candidateTag = pgTable(
  "candidates_tags",
  {
    candidateId: uuid("candidate_id")
      .notNull()
      .references(() => candidate.id, { onDelete: "cascade" }),
    tagId: uuid("tag_id")
      .notNull()
      .references(() => tag.id),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.candidateId, t.tagId] })],
);

// ──────────────────────────────────────────────
// Pipeline  (reusable stage template)
// ──────────────────────────────────────────────

export const pipeline = pgTable("pipelines", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 100 }).notNull(), // "Engineering", "Sales"
  isDefault: boolean("is_default").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const pipelineStage = pgTable("pipelines_stages", {
  id: uuid("id").primaryKey().defaultRandom(),
  pipelineId: uuid("pipeline_id")
    .notNull()
    .references(() => pipeline.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 100 }).notNull(), // "Screening", "Tech Interview"
  order: integer("order").notNull(),
  stageType: varchar("stage_type", { length: 50 }), // "screening" | "interview" | "offer"
});

// ──────────────────────────────────────────────
// Job
// ──────────────────────────────────────────────

export const job = pgTable(
  "jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    requirements: text("requirements"),
    pipelineId: uuid("pipeline_id").references(() => pipeline.id),
    // ── Location ─────────────────────────────
    city: text("city"),
    state: text("state"),
    country: text("country").notNull().default("BR"),
    location: geographyPoint("location"),
    remoteType: remoteTypeEnum("remote_type"),
    addressDisplay: text("address_display"),
    // ─────────────────────────────────────────
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    index("idx_job_city_state").on(t.city, t.state),
    index("idx_job_country").on(t.country),
    index("idx_job_location")
      .using("gist", t.location)
      .where(sql`${t.location} IS NOT NULL`),
  ],
);

// ──────────────────────────────────────────────
// Application
// ──────────────────────────────────────────────

export const application = pgTable(
  "applications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    candidateId: uuid("candidate_id")
      .notNull()
      .references(() => candidate.id, { onDelete: "cascade" }),
    jobId: uuid("job_id")
      .notNull()
      .references(() => job.id, { onDelete: "cascade" }),
    // Points to a pipeline stage (not a per-job stage)
    currentStageId: uuid("current_stage_id").references(() => pipelineStage.id),
    status: applicationStatusEnum("status").notNull().default("active"),
    score: integer("score"),
    formAnswers: jsonb("form_answers").$type<Record<string, string>>(),
    appliedAt: timestamp("applied_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    index("idx_application_candidate").on(t.candidateId),
    index("idx_application_job").on(t.jobId),
    index("idx_application_job_stage").on(t.jobId, t.currentStageId),
    index("idx_application_job_status").on(t.jobId, t.status),
  ],
);

// ──────────────────────────────────────────────
// Candidate View Audit
// ──────────────────────────────────────────────

export const candidateViewAudit = pgTable(
  "candidates_view_audits",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    candidateId: uuid("candidate_id")
      .notNull()
      .references(() => candidate.id, { onDelete: "cascade" }),
    viewedBy: uuid("viewed_by").notNull(), // recruiter user ID
    jobId: uuid("job_id").references(() => job.id), // context — which job
    source: varchar("source", { length: 50 }), // "screening" | "talent_pool" | "recommendation"
    viewedAt: timestamp("viewed_at").defaultNow().notNull(),
  },
  (t) => [
    index("idx_audit_candidate").on(t.candidateId, t.viewedAt),
    index("idx_audit_viewer").on(t.viewedBy, t.viewedAt),
  ],
);
