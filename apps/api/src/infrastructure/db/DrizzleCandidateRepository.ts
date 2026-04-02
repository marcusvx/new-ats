import { eq } from "drizzle-orm";
import type { Db } from "@new-ats/db";
import { schema } from "@new-ats/db";
import type { Candidate } from "../../domain/entities/candidate";
import type { ICandidateRepository } from "../../domain/repositories/ICandidateRepository";

export class DrizzleCandidateRepository implements ICandidateRepository {
  constructor(private readonly db: Db) {}

  async findById(id: string): Promise<Candidate | null> {
    const rows = await this.db
      .select()
      .from(schema.candidate)
      .where(eq(schema.candidate.id, id))
      .limit(1);

    if (rows.length === 0) return null;

    const row = rows[0];

    // Fetch skills
    const skills = await this.db
      .select({ name: schema.skill.name })
      .from(schema.candidateSkill)
      .innerJoin(
        schema.skill,
        eq(schema.skill.id, schema.candidateSkill.skillId),
      )
      .where(eq(schema.candidateSkill.candidateId, id));

    // Fetch work experiences for experience_text
    const experiences = await this.db
      .select()
      .from(schema.workExperience)
      .where(eq(schema.workExperience.candidateId, id))
      .orderBy(schema.workExperience.startDate);

    // Fetch tags
    const tags = await this.db
      .select({ tag: schema.tag.name })
      .from(schema.candidateTag)
      .innerJoin(schema.tag, eq(schema.tag.id, schema.candidateTag.tagId))
      .where(eq(schema.candidateTag.candidateId, id));

    const experienceText = experiences
      .map((e) => `${e.title} at ${e.company}: ${e.description ?? ""}`)
      .join(" | ");

    return {
      id: row.id,
      fullName: row.fullName,
      email: row.email,
      phone: row.phone,
      location: row.location,
      currentTitle: row.currentTitle,
      seniority: row.seniority,
      linkedinUrl: row.linkedinUrl,
      skills: skills.map((s) => s.name),
      certifications: [],
      experienceText,
      tags: tags.map((t) => t.tag),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
