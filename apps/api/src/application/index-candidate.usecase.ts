import type { CandidateDocument } from "@new-ats/shared-types";
import type { ICandidateRepository } from "../domain/repositories/ICandidateRepository";
import type { ISearchService } from "../domain/repositories/ISearchService";
import type { IEmbeddingService } from "../domain/repositories/IEmbeddingService";
import { buildProfileText } from "@new-ats/embedding";

export interface IndexCandidateInput {
  candidateId: string;
  /** If provided, also add this job to applied_job_ids and update last_applied */
  newApplicationJobId?: string;
  newApplicationJobTitle?: string;
  includeVector?: boolean;
}

export class IndexCandidateUseCase {
  constructor(
    private readonly candidateRepo: ICandidateRepository,
    private readonly searchService: ISearchService,
    private readonly embeddingService: IEmbeddingService | null,
  ) {}

  async execute(input: IndexCandidateInput): Promise<void> {
    const candidate = await this.candidateRepo.findById(input.candidateId);
    if (!candidate) {
      console.warn(
        `[IndexCandidateUseCase] Candidate ${input.candidateId} not found, skipping`,
      );
      return;
    }

    // Retrieve current document to preserve applied_job_ids and last_applied
    // (We do a merge — not a full overwrite of those fields)
    const doc: CandidateDocument = {
      id: candidate.id,
      full_name: candidate.fullName,
      current_title: candidate.currentTitle,
      location: candidate.location,
      seniority: candidate.seniority,
      skills: candidate.skills,
      certifications: candidate.certifications,
      experience_text: candidate.experienceText,
      applied_job_ids: [], // will be updated by partial update logic
      last_applied_job_title: null,
      tags: candidate.tags,
      created_at: candidate.createdAt.toISOString(),
      updated_at: candidate.updatedAt.toISOString(),
      profile_vector: null,
    };

    // Generate embedding if service is available and requested
    if (input.includeVector && this.embeddingService) {
      const profileText = buildProfileText(doc);
      doc.profile_vector = await this.embeddingService.embed(profileText);
    }

    await this.searchService.indexCandidate(doc);

    // Handle new application: add job to applied list and update last_applied
    if (input.newApplicationJobId && input.newApplicationJobTitle) {
      await this.searchService.updateCandidateLastApplied(
        candidate.id,
        input.newApplicationJobTitle,
        input.newApplicationJobId,
      );
    }
  }
}
