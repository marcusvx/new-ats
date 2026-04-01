import { describe, it, expect, vi, beforeEach } from "vitest";
import { IndexCandidateUseCase } from "../src/application/index-candidate.usecase";
import type { ICandidateRepository } from "../src/domain/repositories/ICandidateRepository";
import type { ISearchService } from "../src/domain/repositories/ISearchService";
import type { Candidate } from "../src/domain/entities/candidate";

// ──────────────────────────────────────────────
// Fixtures
// ──────────────────────────────────────────────

const mockCandidate: Candidate = {
  id: "11111111-1111-1111-1111-111111111111",
  fullName: "João Silva",
  email: "joao@example.com",
  location: "São Paulo, SP",
  currentTitle: "Senior Backend Engineer",
  seniority: "Senior",
  skills: ["TypeScript", "Node.js", "Kafka"],
  certifications: [],
  experienceText:
    "Senior Backend Engineer at Acme Corp: Built distributed systems",
  tags: ["available"],
  createdAt: new Date("2024-01-01"),
  updatedAt: new Date("2024-06-01"),
};

// ──────────────────────────────────────────────
// Mocks
// ──────────────────────────────────────────────

const mockCandidateRepo: ICandidateRepository = {
  findById: vi.fn(),
};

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

describe("IndexCandidateUseCase", () => {
  let useCase: IndexCandidateUseCase;

  beforeEach(() => {
    vi.clearAllMocks();
    useCase = new IndexCandidateUseCase(
      mockCandidateRepo,
      mockSearchService,
      null,
    );
  });

  it("should index candidate when found", async () => {
    vi.mocked(mockCandidateRepo.findById).mockResolvedValue(mockCandidate);
    vi.mocked(mockSearchService.indexCandidate).mockResolvedValue(undefined);

    await useCase.execute({ candidateId: mockCandidate.id });

    expect(mockCandidateRepo.findById).toHaveBeenCalledWith(mockCandidate.id);
    expect(mockSearchService.indexCandidate).toHaveBeenCalledOnce();

    const indexedDoc = vi.mocked(mockSearchService.indexCandidate).mock
      .calls[0][0];
    expect(indexedDoc.id).toBe(mockCandidate.id);
    expect(indexedDoc.full_name).toBe("João Silva");
    expect(indexedDoc.skills).toEqual(["TypeScript", "Node.js", "Kafka"]);
  });

  it("should skip indexing when candidate not found", async () => {
    vi.mocked(mockCandidateRepo.findById).mockResolvedValue(null);

    await useCase.execute({ candidateId: "nonexistent" });

    expect(mockSearchService.indexCandidate).not.toHaveBeenCalled();
  });

  it("should call updateCandidateLastApplied when newApplicationJobId is provided", async () => {
    vi.mocked(mockCandidateRepo.findById).mockResolvedValue(mockCandidate);
    vi.mocked(mockSearchService.indexCandidate).mockResolvedValue(undefined);
    vi.mocked(mockSearchService.updateCandidateLastApplied).mockResolvedValue(
      undefined,
    );

    await useCase.execute({
      candidateId: mockCandidate.id,
      newApplicationJobId: "job-abc",
      newApplicationJobTitle: "Senior Backend Engineer — Python",
    });

    expect(mockSearchService.updateCandidateLastApplied).toHaveBeenCalledWith(
      mockCandidate.id,
      "Senior Backend Engineer — Python",
      "job-abc",
    );
  });

  it("should not call updateCandidateLastApplied when no newApplicationJobId", async () => {
    vi.mocked(mockCandidateRepo.findById).mockResolvedValue(mockCandidate);
    vi.mocked(mockSearchService.indexCandidate).mockResolvedValue(undefined);

    await useCase.execute({ candidateId: mockCandidate.id });

    expect(mockSearchService.updateCandidateLastApplied).not.toHaveBeenCalled();
  });
});
