import { Client } from "@opensearch-project/opensearch";

// Minimal hit shape — _source is optional in the OpenSearch SDK types
type SearchHit<T> = { _source?: T };
import type {
  CandidateDocument,
  ApplicationDocument,
} from "@new-ats/shared-types";
import type {
  ISearchService,
  SearchCandidatesParams,
  SearchCandidatesResult,
  SearchApplicationsParams,
  SearchApplicationsResult,
  RecommendTalentsParams,
} from "../../domain/repositories/ISearchService";
import type { IEmbeddingService } from "../../domain/repositories/IEmbeddingService";

const CANDIDATES_INDEX = "candidates_v1";
const APPLICATIONS_INDEX = "applications_v1";
const MAX_APPLIED_JOB_IDS = 500;

export class OpenSearchService implements ISearchService {
  private readonly client: Client;

  constructor(
    node: string = process.env.OPENSEARCH_URL ?? "http://localhost:9200",
    private readonly embeddingService: IEmbeddingService | null = null,
  ) {
    this.client = new Client({ node });
  }

  // ── Candidate search ─────────────────────────

  async searchCandidates(
    params: SearchCandidatesParams,
  ): Promise<SearchCandidatesResult> {
    const { q, skills, location, seniority, page = 1, size = 20 } = params;
    const from = (page - 1) * size;

    const must: object[] = [];
    const filter: object[] = [];

    if (q) {
      must.push({
        multi_match: {
          query: q,
          fields: ["full_name^2", "current_title", "experience_text", "skills"],
          type: "best_fields",
          fuzziness: "AUTO",
        },
      });
    }
    if (skills?.length) {
      filter.push({ terms: { skills } });
    }
    if (location) {
      filter.push({ term: { location } });
    }
    if (seniority) {
      filter.push({ term: { seniority } });
    }

    const body = {
      from,
      size,
      query: { bool: { must, filter } },
      sort: [
        { _score: { order: "desc" as const } },
        { updated_at: { order: "desc" as const } },
      ],
    };

    const response = await this.client.search({
      index: CANDIDATES_INDEX,
      body,
    });
    const hits = response.body.hits.hits as SearchHit<CandidateDocument>[];

    return {
      total:
        (typeof response.body.hits.total === "object"
          ? response.body.hits.total?.value
          : response.body.hits.total) ?? 0,
      page,
      size,
      hits: hits.map((h) => h._source as CandidateDocument),
    };
  }

  // ── Application search ────────────────────────

  async searchApplications(
    params: SearchApplicationsParams,
  ): Promise<SearchApplicationsResult> {
    const { jobId, q, stage, status, page = 1, size = 20 } = params;
    const from = (page - 1) * size;

    const must: object[] = [{ term: { job_id: jobId } }];
    const filter: object[] = [];

    if (q) {
      must.push({
        match: { candidate_name: { query: q, fuzziness: "AUTO" } },
      });
    }
    if (stage) filter.push({ term: { current_stage_name: stage } });
    if (status) filter.push({ term: { status } });

    const body = {
      from,
      size,
      query: { bool: { must, filter } },
      sort: [{ applied_at: { order: "desc" as const } }],
    };

    const response = await this.client.search({
      index: APPLICATIONS_INDEX,
      body,
    });
    const hits = response.body.hits.hits as SearchHit<ApplicationDocument>[];

    return {
      total:
        (typeof response.body.hits.total === "object"
          ? response.body.hits.total?.value
          : response.body.hits.total) ?? 0,
      page,
      size,
      hits: hits.map((h) => h._source as ApplicationDocument),
    };
  }

  // ── Recommendations ───────────────────────────

  async recommendTalents(
    params: RecommendTalentsParams,
  ): Promise<CandidateDocument[]> {
    const { jobId, jobText, size = 20, mode = "fulltext" } = params;

    const exclusionFilter = {
      must_not: [{ terms: { applied_job_ids: [jobId] } }],
    };

    let body: object;

    if (mode === "vector" || mode === "hybrid") {
      if (!this.embeddingService) {
        throw new Error("Embedding service required for vector/hybrid mode");
      }
      const vector = await this.embeddingService.embed(jobText);

      if (mode === "vector") {
        body = {
          size,
          query: {
            bool: {
              ...exclusionFilter,
              must: [
                {
                  knn: {
                    profile_vector: { vector, k: size },
                  },
                },
              ],
            },
          },
        };
      } else {
        // Hybrid: RRF combining kNN + BM25 on skills
        body = {
          size,
          query: {
            bool: {
              ...exclusionFilter,
              should: [
                {
                  knn: {
                    profile_vector: { vector, k: size * 2 },
                  },
                },
                {
                  match: { experience_text: { query: jobText, boost: 0.5 } },
                },
              ],
            },
          },
        };
      }
    } else {
      // Full-text mode
      body = {
        size,
        query: {
          bool: {
            ...exclusionFilter,
            must: [
              {
                multi_match: {
                  query: jobText,
                  fields: ["current_title^3", "skills^2", "experience_text"],
                  type: "best_fields",
                },
              },
            ],
          },
        },
      };
    }

    const response = await this.client.search({
      index: CANDIDATES_INDEX,
      body,
    });
    const hits = response.body.hits.hits as SearchHit<CandidateDocument>[];
    return hits.map((h) => h._source as CandidateDocument);
  }

  // ── Indexing ──────────────────────────────────

  async indexCandidate(doc: CandidateDocument): Promise<void> {
    await this.client.index({
      index: CANDIDATES_INDEX,
      id: doc.id,
      body: doc,
    });
  }

  async updateCandidateTags(
    candidateId: string,
    tags: string[],
  ): Promise<void> {
    await this.client.update({
      index: CANDIDATES_INDEX,
      id: candidateId,
      body: { doc: { tags } },
      retry_on_conflict: 3,
    });
  }

  async updateCandidateLastApplied(
    candidateId: string,
    jobTitle: string,
    jobId: string,
  ): Promise<void> {
    // Append jobId to applied_job_ids (capped at MAX_APPLIED_JOB_IDS) via painless script
    await this.client.update({
      index: CANDIDATES_INDEX,
      id: candidateId,
      retry_on_conflict: 3,
      body: {
        script: {
          lang: "painless",
          source: `
            if (ctx._source.applied_job_ids == null) {
              ctx._source.applied_job_ids = [params.jobId];
            } else if (!ctx._source.applied_job_ids.contains(params.jobId)) {
              ctx._source.applied_job_ids.add(params.jobId);
              if (ctx._source.applied_job_ids.size() > params.maxSize) {
                ctx._source.applied_job_ids.remove(0);
              }
            }
            ctx._source.last_applied_job_title = params.jobTitle;
          `,
          params: { jobId, jobTitle, maxSize: MAX_APPLIED_JOB_IDS },
        },
      },
    });
  }

  async indexApplication(doc: ApplicationDocument): Promise<void> {
    await this.client.index({
      index: APPLICATIONS_INDEX,
      id: doc.id,
      body: doc,
    });
  }

  async updateApplicationTags(
    candidateId: string,
    tags: string[],
  ): Promise<void> {
    // Update all applications for this candidate
    await this.client.updateByQuery({
      index: APPLICATIONS_INDEX,
      body: {
        script: {
          lang: "painless",
          source: "ctx._source.candidate_tags = params.tags",
          params: { tags },
        },
        query: { term: { candidate_id: candidateId } },
      },
    });
  }
}
