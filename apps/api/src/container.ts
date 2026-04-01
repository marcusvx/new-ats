import { createDb } from "@new-ats/db";
import { OpenAIEmbeddingService } from "@new-ats/embedding";
import { DrizzleCandidateRepository } from "./infrastructure/db/DrizzleCandidateRepository";
import { OpenSearchService } from "./infrastructure/search/OpenSearchService";
import { SearchCandidatesUseCase } from "./application/search-candidates.usecase";
import { IndexCandidateUseCase } from "./application/index-candidate.usecase";
import { RecommendTalentsUseCase } from "./application/recommend-talents.usecase";
import { CandidateIndexerConsumer } from "./entrypoint/consumers/candidate-indexer.consumer";
import { buildSearchRoutes } from "./entrypoint/routes/search.routes";
import { buildCandidateRoutes } from "./entrypoint/routes/candidates.routes";

// ──────────────────────────────────────────────
// Infrastructure
// ──────────────────────────────────────────────

const db = createDb(process.env.DATABASE_URL);

const embeddingService = process.env.OPENAI_API_KEY
  ? new OpenAIEmbeddingService(process.env.OPENAI_API_KEY)
  : null;

const searchService = new OpenSearchService(
  process.env.OPENSEARCH_URL,
  embeddingService,
);

// ──────────────────────────────────────────────
// Repositories
// ──────────────────────────────────────────────

const candidateRepository = new DrizzleCandidateRepository(db);

// ──────────────────────────────────────────────
// Use cases
// ──────────────────────────────────────────────

const indexCandidateUseCase = new IndexCandidateUseCase(
  candidateRepository,
  searchService,
  embeddingService,
);

const searchCandidatesUseCase = new SearchCandidatesUseCase(searchService);

const recommendTalentsUseCase = new RecommendTalentsUseCase(
  searchService,
  embeddingService,
);

// ──────────────────────────────────────────────
// Consumers
// ──────────────────────────────────────────────

const kafkaBrokers = (process.env.KAFKA_BROKERS ?? "localhost:9092").split(",");

export const candidateIndexerConsumer = new CandidateIndexerConsumer(
  kafkaBrokers,
  indexCandidateUseCase,
  searchService,
  candidateRepository,
);

// ──────────────────────────────────────────────
// Route plugins (ready for Fastify registration)
// ──────────────────────────────────────────────

export const searchRoutes = buildSearchRoutes(
  searchCandidatesUseCase,
  recommendTalentsUseCase,
);

export const candidateRoutes = buildCandidateRoutes(searchService, db);

// ──────────────────────────────────────────────
// Start consumers (called from app bootstrap)
// ──────────────────────────────────────────────

export async function startConsumers(): Promise<void> {
  await candidateIndexerConsumer.start();
}
