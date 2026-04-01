import { describe, it, expect, vi, beforeEach } from "vitest";
import { SearchCandidatesUseCase } from "../src/application/search-candidates.usecase";
import type { ISearchService } from "../src/domain/repositories/ISearchService";

// ──────────────────────────────────────────────
// Mock
// ──────────────────────────────────────────────

const mockSearchService: ISearchService = {
  searchCandidates: vi.fn(),
  searchApplications: vi.fn(),
  recommendTalents: vi.fn(),
  indexCandidate: vi.fn(),
  updateCandidateTags: vi.fn(),
  updateCandidateLastApplied: vi.fn(),
  indexApplication: vi.fn(),
  updateApplicationTags: vi.fn(),
};

// ──────────────────────────────────────────────
// Tests
// ──────────────────────────────────────────────

describe("SearchCandidatesUseCase", () => {
  let useCase: SearchCandidatesUseCase;

  beforeEach(() => {
    vi.clearAllMocks();
    useCase = new SearchCandidatesUseCase(mockSearchService);
  });

  it("should call searchService.searchCandidates with defaults", async () => {
    const mockResult = { total: 0, page: 1, size: 20, hits: [] };
    vi.mocked(mockSearchService.searchCandidates).mockResolvedValue(mockResult);

    const result = await useCase.execute({});

    expect(mockSearchService.searchCandidates).toHaveBeenCalledWith({
      q: undefined,
      skills: undefined,
      location: undefined,
      seniority: undefined,
      page: 1,
      size: 20,
    });
    expect(result).toEqual(mockResult);
  });

  it("should pass all params to search service", async () => {
    const mockResult = { total: 5, page: 2, size: 10, hits: [] };
    vi.mocked(mockSearchService.searchCandidates).mockResolvedValue(mockResult);

    await useCase.execute({
      q: "react typescript",
      skills: ["React", "TypeScript"],
      location: "São Paulo, SP",
      seniority: "Senior",
      page: 2,
      size: 10,
    });

    expect(mockSearchService.searchCandidates).toHaveBeenCalledWith({
      q: "react typescript",
      skills: ["React", "TypeScript"],
      location: "São Paulo, SP",
      seniority: "Senior",
      page: 2,
      size: 10,
    });
  });

  it("should propagate errors from search service", async () => {
    vi.mocked(mockSearchService.searchCandidates).mockRejectedValue(
      new Error("OpenSearch unavailable"),
    );

    await expect(useCase.execute({ q: "test" })).rejects.toThrow(
      "OpenSearch unavailable",
    );
  });
});
