import type { CandidateDocument } from "@new-ats/shared-types";
import type {
  ISearchService,
  RecommendTalentsParams,
} from "../domain/repositories/ISearchService";
import type { IEmbeddingService } from "../domain/repositories/IEmbeddingService";

export interface RecommendTalentsInput {
  jobId: string;
  jobTitle: string;
  jobRequirements?: string | null;
  size?: number;
  mode?: "fulltext" | "vector" | "hybrid";
}

export class RecommendTalentsUseCase {
  constructor(
    private readonly searchService: ISearchService,
    private readonly embeddingService: IEmbeddingService | null,
  ) {}

  async execute(input: RecommendTalentsInput): Promise<CandidateDocument[]> {
    const jobText = [input.jobTitle, input.jobRequirements]
      .filter(Boolean)
      .join("\n");

    const mode = input.mode ?? (this.embeddingService ? "hybrid" : "fulltext");

    const params: RecommendTalentsParams = {
      jobId: input.jobId,
      jobText,
      size: input.size ?? 20,
      mode,
    };

    return this.searchService.recommendTalents(params);
  }
}
