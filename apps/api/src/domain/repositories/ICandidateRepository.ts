import type { Candidate } from "../entities/candidate";

export interface ICandidateRepository {
  /**
   * Find a candidate by ID including their skills, work_experience, and tags.
   * Returns null if not found.
   */
  findById(id: string): Promise<Candidate | null>;
}
