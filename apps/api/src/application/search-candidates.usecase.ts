import type {
  ISearchService,
  SearchCandidatesParams,
  SearchCandidatesResult,
} from "../domain/repositories/ISearchService";

export class SearchCandidatesUseCase {
  constructor(private readonly searchService: ISearchService) {}

  async execute(
    params: SearchCandidatesParams,
  ): Promise<SearchCandidatesResult> {
    return this.searchService.searchCandidates({
      q: params.q,
      skills: params.skills,
      location: params.location,
      seniority: params.seniority,
      page: params.page ?? 1,
      size: params.size ?? 20,
    });
  }
}
