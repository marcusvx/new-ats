import type {
  CandidateDocument,
  ApplicationDocument,
} from "@new-ats/shared-types";

// ── Search params ──────────────────────────────

export interface SearchCandidatesParams {
  q?: string;
  skills?: string[];
  location?: string;
  seniority?: string;
  page?: number;
  size?: number;
}

export interface SearchCandidatesResult {
  total: number;
  page: number;
  size: number;
  hits: CandidateDocument[];
}

export interface SearchApplicationsParams {
  jobId: string;
  q?: string;
  stage?: string;
  status?: string;
  page?: number;
  size?: number;
}

export interface SearchApplicationsResult {
  total: number;
  page: number;
  size: number;
  hits: ApplicationDocument[];
}

export interface RecommendTalentsParams {
  jobId: string;
  jobText: string;
  size?: number;
  mode?: "fulltext" | "vector" | "hybrid";
}

// ── Service interface ──────────────────────────

export interface ISearchService {
  searchCandidates(
    params: SearchCandidatesParams,
  ): Promise<SearchCandidatesResult>;
  searchApplications(
    params: SearchApplicationsParams,
  ): Promise<SearchApplicationsResult>;
  recommendTalents(
    params: RecommendTalentsParams,
  ): Promise<CandidateDocument[]>;
  indexCandidate(doc: CandidateDocument): Promise<void>;
  updateCandidateTags(candidateId: string, tags: string[]): Promise<void>;
  updateCandidateLastApplied(
    candidateId: string,
    jobTitle: string,
    jobId: string,
  ): Promise<void>;
  indexApplication(doc: ApplicationDocument): Promise<void>;
  updateApplicationTags(candidateId: string, tags: string[]): Promise<void>;
}
