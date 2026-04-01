import type { CandidateDocument } from "@new-ats/shared-types";

/**
 * Converts a candidate document into a structured text representation
 * suitable for generating a semantic embedding.
 * Keep the format stable — changing it requires a full reindex.
 */
export function buildProfileText(candidate: CandidateDocument): string {
  const parts: string[] = [];

  if (candidate.current_title) {
    parts.push(`Title: ${candidate.current_title}`);
  }
  if (candidate.seniority) {
    parts.push(`Seniority: ${candidate.seniority}`);
  }
  if (candidate.location) {
    parts.push(`Location: ${candidate.location}`);
  }
  if (candidate.skills.length > 0) {
    parts.push(`Skills: ${candidate.skills.join(", ")}`);
  }
  if (candidate.certifications.length > 0) {
    parts.push(`Certifications: ${candidate.certifications.join(", ")}`);
  }
  if (candidate.experience_text) {
    parts.push(`Experience: ${candidate.experience_text}`);
  }

  return parts.join("\n");
}
