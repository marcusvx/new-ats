CREATE EXTENSION IF NOT EXISTS "postgis";
CREATE TYPE "public"."application_status" AS ENUM('active', 'hired', 'rejected', 'withdrawn');--> statement-breakpoint
CREATE TYPE "public"."remote_type" AS ENUM('on_site', 'hybrid', 'remote', 'remote_global');--> statement-breakpoint
CREATE TYPE "public"."seniority" AS ENUM('Intern', 'Junior', 'Mid', 'Senior', 'Lead', 'Principal');--> statement-breakpoint
CREATE TABLE "applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"candidate_id" uuid NOT NULL,
	"job_id" uuid NOT NULL,
	"current_stage_id" uuid,
	"status" "application_status" DEFAULT 'active' NOT NULL,
	"score" integer,
	"form_answers" jsonb,
	"applied_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "candidates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"full_name" varchar(255) NOT NULL,
	"email" varchar(255) NOT NULL,
	"phone" varchar(50),
	"city" text,
	"state" text,
	"country" text DEFAULT 'BR' NOT NULL,
	"postal_code" text,
	"location" geography(POINT, 4326),
	"address_display" text,
	"current_title" varchar(255),
	"seniority" "seniority",
	"linkedin_url" varchar(512),
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "candidates_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "candidates_skills" (
	"candidate_id" uuid NOT NULL,
	"skill_id" uuid NOT NULL,
	"years_of_experience" integer,
	CONSTRAINT "candidates_skills_candidate_id_skill_id_pk" PRIMARY KEY("candidate_id","skill_id")
);
--> statement-breakpoint
CREATE TABLE "candidates_tags" (
	"candidate_id" uuid NOT NULL,
	"tag_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "candidates_tags_candidate_id_tag_id_pk" PRIMARY KEY("candidate_id","tag_id")
);
--> statement-breakpoint
CREATE TABLE "candidates_view_audits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"candidate_id" uuid NOT NULL,
	"viewed_by" uuid NOT NULL,
	"job_id" uuid,
	"source" varchar(50),
	"viewed_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" varchar(255) NOT NULL,
	"description" text,
	"requirements" text,
	"pipeline_id" uuid,
	"city" text,
	"state" text,
	"country" text DEFAULT 'BR' NOT NULL,
	"location" geography(POINT, 4326),
	"remote_type" "remote_type",
	"address_display" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pipelines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(100) NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pipelines_stages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pipeline_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"order" integer NOT NULL,
	"stage_type" varchar(50)
);
--> statement-breakpoint
CREATE TABLE "skills" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(100) NOT NULL,
	"slug" varchar(100) NOT NULL,
	CONSTRAINT "skills_name_unique" UNIQUE("name"),
	CONSTRAINT "skills_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "tags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(100) NOT NULL,
	"slug" varchar(100) NOT NULL,
	CONSTRAINT "tags_name_unique" UNIQUE("name"),
	CONSTRAINT "tags_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "work_experiences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"candidate_id" uuid NOT NULL,
	"company" varchar(255) NOT NULL,
	"title" varchar(255) NOT NULL,
	"description" text,
	"start_date" timestamp NOT NULL,
	"end_date" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_candidate_id_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."candidates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_current_stage_id_pipelines_stages_id_fk" FOREIGN KEY ("current_stage_id") REFERENCES "public"."pipelines_stages"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidates_skills" ADD CONSTRAINT "candidates_skills_candidate_id_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."candidates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidates_skills" ADD CONSTRAINT "candidates_skills_skill_id_skills_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skills"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidates_tags" ADD CONSTRAINT "candidates_tags_candidate_id_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."candidates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidates_tags" ADD CONSTRAINT "candidates_tags_tag_id_tags_id_fk" FOREIGN KEY ("tag_id") REFERENCES "public"."tags"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidates_view_audits" ADD CONSTRAINT "candidates_view_audits_candidate_id_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."candidates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidates_view_audits" ADD CONSTRAINT "candidates_view_audits_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_pipeline_id_pipelines_id_fk" FOREIGN KEY ("pipeline_id") REFERENCES "public"."pipelines"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pipelines_stages" ADD CONSTRAINT "pipelines_stages_pipeline_id_pipelines_id_fk" FOREIGN KEY ("pipeline_id") REFERENCES "public"."pipelines"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_experiences" ADD CONSTRAINT "work_experiences_candidate_id_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."candidates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_application_candidate" ON "applications" USING btree ("candidate_id");--> statement-breakpoint
CREATE INDEX "idx_application_job" ON "applications" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX "idx_application_job_stage" ON "applications" USING btree ("job_id","current_stage_id");--> statement-breakpoint
CREATE INDEX "idx_application_job_status" ON "applications" USING btree ("job_id","status");--> statement-breakpoint
CREATE INDEX "idx_candidate_city_state" ON "candidates" USING btree ("city","state");--> statement-breakpoint
CREATE INDEX "idx_candidate_country" ON "candidates" USING btree ("country");--> statement-breakpoint
CREATE INDEX "idx_candidate_location" ON "candidates" USING gist ("location") WHERE "candidates"."location" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_candidate_skill_candidate" ON "candidates_skills" USING btree ("candidate_id");--> statement-breakpoint
CREATE INDEX "idx_candidate_skill_skill" ON "candidates_skills" USING btree ("skill_id");--> statement-breakpoint
CREATE INDEX "idx_audit_candidate" ON "candidates_view_audits" USING btree ("candidate_id","viewed_at");--> statement-breakpoint
CREATE INDEX "idx_audit_viewer" ON "candidates_view_audits" USING btree ("viewed_by","viewed_at");--> statement-breakpoint
CREATE INDEX "idx_job_city_state" ON "jobs" USING btree ("city","state");--> statement-breakpoint
CREATE INDEX "idx_job_country" ON "jobs" USING btree ("country");--> statement-breakpoint
CREATE INDEX "idx_job_location" ON "jobs" USING gist ("location") WHERE "jobs"."location" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_work_experience_candidate" ON "work_experiences" USING btree ("candidate_id");