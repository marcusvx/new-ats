# ATS Search PoC — Implementation Plan

> Proof of concept for a scalable search architecture in ATS systems
> **Stack:** Node.js · TypeScript · Fastify · Postgres · OpenSearch · Kafka

---

## Table of Contents

1. [Context and Motivation](#1-context-and-motivation)
2. [Proposed Architecture](#2-proposed-architecture)
3. [Technology Stack](#3-technology-stack)
4. [Project Structure](#4-project-structure)
5. [Implementation Plan](#5-implementation-plan)
6. [Validation Scenarios](#6-validation-scenarios)
7. [Risks and Mitigations](#7-risks-and-mitigations)
8. [Post-PoC Next Steps](#8-post-poc-next-steps)

---

## 1. Context and Motivation

This PoC addresses a real problem observed in high-scale ATS (Applicant Tracking System) platforms: the search architecture grows coupled to the relational model, turning the search index into a "God Document" that attempts to replicate the entire database. The result is inconsistency, slow indexing, and ever-growing operational complexity.

### Identified Problems

- **God Document:** the OpenSearch index aggregates data from `candidate`, `application`, `work_experience`, `skill`, and more. Any change to any entity invalidates the entire document and requires full re-enrichment with multiple SELECTs.
- **Consumer coupled to schema:** the consumer must understand the relational model to enrich documents. Change a table, change the consumer.
- **Joins at search time:** OpenSearch doesn't do joins. Resolving this in the application layer breaks query atomicity and complicates pagination and ranking.
- **Slow Outbox:** polling the outbox table is O(n) — expensive on insert, delete, and sort. At high volume it becomes a bottleneck before OpenSearch does.
- **Poorly managed eventual consistency:** without a clear contract on acceptable indexing latency and without idempotency in the consumer, reprocessing generates incorrect states.

### PoC Goal

Demonstrate that a clear separation of concerns — two distinct indexes with documents focused on their usage context, CDC via WAL without Outbox, and vector search for recommendations — resolves the above problems with lower operational complexity and higher reliability.

---

## 2. Proposed Architecture

### 2.1 Core Principle

> **OpenSearch is a search index, not a database replica.** The document must reflect how the user searches, not how data is stored. Postgres is and always will be the source of truth.

### 2.2 Two Indexes with Distinct Purposes

Separating into two indexes resolves all three main search scenarios with zero joins at query time.

#### `candidates_v1` — global talent search

- **Context:** talent pool and job recommendations
- **Subject:** the candidate and their professional profile
- **Key fields:** `full_name`, `skills[]`, `current_title`, `location`, `certifications[]`, `experience_text`
- **Special field:** `applied_job_ids[]` — UUID array that eliminates the "exclusion join" in recommendations
- **Special field:** `last_applied_job_title` — eliminates the presentation join in the talent pool
- **Vector field:** `profile_vector` (1536d) — enables semantic similarity search

#### `applications_v1` — screening within a job

- **Context:** kanban/screening view of candidates by pipeline stage
- **Subject:** the application, always filtered by `job_id`
- **Key fields:** `status`, `current_stage_name`, `score`, `applied_at`, `form_answers_text`
- **Denormalized candidate snapshot:** `candidate_name`, `candidate_skills[]`, `candidate_tags[]`
- **Important:** sensitive data (SSN, email, phone) never enters the index

### 2.3 Indexing Pipeline — CDC via WAL

The Outbox pattern is replaced by CDC directly on the Postgres Write-Ahead Log. This eliminates the outbox table, polling, and delete overhead.

```
Postgres WAL → pg-logical-replication (Node) → Kafka → Candidate Indexer / Application Indexer → OpenSearch
```

**Pipeline properties:**

- **At-least-once delivery:** manual WAL acknowledge only after Kafka confirmation
- **Idempotency:** consumer compares event `updated_at` with document value before overwriting
- **Full reindex without downtime:** consume Kafka topic from the beginning into a new index (`v2`), then alias swap — no migration, no double-write
- **At most 1 SELECT per event:** consumer enriches with a single query — never N SELECTs like in the God Document approach

### 2.4 Vector Search for Recommendations

Full-text search fails for recommendations because it searches by token intersection. "Backend engineer" and "software developer" have zero BM25 match but are semantically close.

**The vector approach:**

1. **Candidate indexing:** professional profile converted to structured text → embedding (`text-embedding-3-small`) → `profile_vector` in the document
2. **Recommendation query:** job text (title + requirements) → same embedding model → kNN query in OpenSearch
3. **Exclusion filter:** `must_not: { terms: { applied_job_ids: [job_id] } }` — no join, no extra roundtrip
4. **Optional hybrid search:** combine vector score with BM25 on skills via RRF for exact tech keyword boosting

---

## 3. Technology Stack

The stack was chosen prioritizing: end-to-end type safety, no unnecessary abstractions over infrastructure tools, and ease of evolution.

| Layer          | Technology                          | Rationale                                                                                                                                      |
| -------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| HTTP Framework | `Fastify`                           | Better performance than Express, native JSON Schema validation, composable plugin system. Clean Architecture prevents lock-in.                 |
| ORM / Query    | `Drizzle ORM`                       | Schema-first, end-to-end type safe, explicit SQL when needed. Avoids Prisma's runtime overhead. TypeORM's type safety is largely illusory.     |
| CDC / WAL      | `pg-logical-replication`            | Reads Postgres WAL natively in Node without JVM or Debezium. Appropriate for PoC, replaceable with Debezium in production.                     |
| Messaging      | `KafkaJS`                           | Mature Kafka client for Node. Native consumer groups, backpressure, retry, and DLQ.                                                            |
| Search         | `@opensearch-project/opensearch`    | Official client. Native kNN/HNSW, bulk indexing, and partial update support.                                                                   |
| Embeddings     | `openai` (`text-embedding-3-small`) | Least friction for PoC. Multilingual, 1536d, ~$0.02/1M tokens. Replaceable with `transformers.js` (ONNX local) without changing the interface. |
| Validation     | `Zod`                               | Kafka event and OpenSearch document schemas defined once, used in both producer and consumers.                                                 |
| Testing        | `Vitest`                            | Faster than Jest, compatible API, native ESM and TypeScript support.                                                                           |

### 3.1 Code Architecture — Clean Architecture with Fastify

Layer separation ensures Fastify, Drizzle, and OpenSearch never appear in business logic. The dependency rule is inviolable: **arrows always point inward.**

| Layer             | Contents                                    | Rule                                 |
| ----------------- | ------------------------------------------- | ------------------------------------ |
| `domain/`         | Pure entities, repository interfaces        | Zero external dependencies           |
| `application/`    | Use cases — orchestration only              | Imports only domain                  |
| `infrastructure/` | Drizzle, OpenSearch, OpenAI implementations | Implements domain interfaces         |
| `delivery/`       | Fastify routes, Kafka consumers             | The only layer that knows frameworks |
| `container.ts`    | Single wiring file                          | Only place where everything connects |

> **Key benefit:** the same `IndexCandidateUseCase` is called from both the HTTP route and the Kafka consumer — no logic duplication, the use case is unaware of where the call originated.

---

## 4. Project Structure

Monorepo with npm workspaces. Each package has a single responsibility and can be deployed independently.

```
ats-poc/
├── apps/
│   ├── api/                        # Fastify Hybrid App — HTTP + Kafka consumers
│   │   └── src/
│   │       ├── domain/
│   │       │   ├── entities/       # candidate.ts, application.ts (pure types)
│   │       │   └── repositories/   # ICandidateRepository, ISearchService, IEmbeddingService
│   │       ├── application/
│   │       │   ├── search-candidates.usecase.ts
│   │       │   ├── index-candidate.usecase.ts
│   │       │   └── recommend-talents.usecase.ts
│   │       ├── infrastructure/
│   │       │   ├── db/             # DrizzleCandidateRepository
│   │       │   ├── search/         # OpenSearchService
│   │       │   └── embedding/      # OpenAIEmbeddingService
│   │       ├── delivery/
│   │       │   ├── routes/         # search.routes.ts, candidates.routes.ts
│   │       │   └── consumers/      # candidate-indexer.consumer.ts
│   │       └── container.ts        # single wiring file
│   │
│   └── cdc-producer/               # Plain Node — no framework needed
│       └── src/index.ts
│
├── libs/
│   ├── shared-types/               # Zod schemas: Kafka events + OpenSearch documents
│   ├── db/                         # Drizzle schema + migrations
│   └── embedding/                  # IEmbeddingService + OpenAI and ONNX implementations
│
└── infra/
    ├── docker-compose.yml          # Postgres, Kafka, OpenSearch, Zookeeper
    └── scripts/
        ├── setup-replication.sql   # replication slot + publication
        └── opensearch-mappings/    # candidates_v1.json, applications_v1.json
```

### Package responsibilities

| Package             | Responsibility                                                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/api`          | Fastify HTTP + Kafka consumers (Hybrid Application). Search endpoints, candidate and application CRUD.                                |
| `apps/cdc-producer` | Plain Node. Reads Postgres WAL, publishes typed events to Kafka. No framework — nothing to gain from Nest or Fastify here.            |
| `libs/shared-types` | Zod schemas for Kafka events (`CandidateUpdatedEvent`, `ApplicationCreatedEvent`) and OpenSearch documents. Imported by all packages. |
| `libs/db`           | Drizzle schema and migrations. Shared between api and cdc-producer.                                                                   |
| `libs/embedding`    | `IEmbeddingService` interface with OpenAI and `transformers.js` (ONNX) implementations. Swap without breaking changes.                |
| `infra/`            | `docker-compose.yml` with Postgres, Kafka, Zookeeper, and OpenSearch. Replication slot and publication setup scripts.                 |

---

## 5. Implementation Plan

The implementation is split into 5 phases over an estimated 7 weeks. Each phase delivers incremental value and can be demonstrated independently.

### Overview

| Phase                    | Week | Deliverables                                                | Risk   |
| ------------------------ | ---- | ----------------------------------------------------------- | ------ |
| Phase 1 — Infrastructure | 1    | docker-compose, Drizzle schema, replication slot, seed data | Low    |
| Phase 2 — CDC Producer   | 2    | WAL reader, typed Kafka events, shared-types                | Medium |
| Phase 3 — Indexers       | 3–4  | Candidate + Application indexers, partial updates for tags  | Medium |
| Phase 4 — Search API     | 5    | Three search endpoints, full Clean Architecture, unit tests | Medium |
| Phase 5 — Vector Search  | 6–7  | Embeddings, kNN index, hybrid search, quality evaluation    | High   |

---

### Phase 1 — Local Infrastructure

**Goal:** full local environment running with a single `docker compose up`.

1. Create `docker-compose.yml` with Postgres 16, Kafka + Zookeeper, OpenSearch 2.x, and OpenSearch Dashboards
2. Configure Postgres: `wal_level = logical`, `max_replication_slots = 5`, `max_wal_senders = 5`
3. Create replication slot: `SELECT pg_create_logical_replication_slot('ats_slot', 'pgoutput')`
4. Create publication: `CREATE PUBLICATION ats_pub FOR TABLE candidate, work_experience, skill, application, application_stage`
5. Install Drizzle, write initial schema (`candidate`, `resume`, `job`, `application`, `work_experience`, `skill`), run first migration
6. Seed with test data: 1,000 candidates, 10 jobs, 500 applications

**Acceptance criteria:** `docker compose up` starts all services without error. `drizzle-kit migrate` applies the schema. OpenSearch Dashboards accessible at `localhost:5601`.

---

### Phase 2 — CDC Producer

**Goal:** every Postgres change generates a typed event in the correct Kafka topic, with guaranteed at-least-once delivery.

1. Create `libs/shared-types` with Zod schemas: `CandidateUpdatedEvent`, `WorkExperienceUpdatedEvent`, `ApplicationCreatedEvent`, `ApplicationStatusChangedEvent`
2. Implement `apps/cdc-producer`: connect to replication slot, map table → topic, serialize with Zod schema
3. Guarantee manual acknowledge: only confirm LSN after `producer.send()` returns successfully
4. Implement table-to-topic mapping: `candidate → ats.candidate.updated`, `application → ats.application.updated`, etc.
5. Test: insert a candidate in Postgres, verify message in Kafka topic via Kafka UI or `kafkacat`

**Acceptance criteria:** `INSERT`/`UPDATE` on `candidate` generates a valid-schema event in `ats.candidate.updated`. Restarting the producer loses no events (WAL retains until ack).

---

### Phase 3 — Indexers

**Goal:** candidates and applications indexed in OpenSearch with correct documents; partial updates working for tags and `last_applied`.

1. Create OpenSearch index mappings: `candidates_v1` and `applications_v1` with correct types (`keyword`, `text`, `date`, `integer`)
2. Implement `CandidateIndexerModule` in `apps/api`: consumer of `ats.candidate.updated`, 1 Drizzle SELECT to enrich, PUT to OpenSearch
3. Implement `ApplicationIndexerModule`: consumer of `ats.application.updated`, denormalized candidate snapshot, PUT to OpenSearch
4. Implement partial update for tags: `candidate_tag.updated` event → `_update` in both `candidates_v1` and `applications_v1`
5. Implement partial update for `last_applied`: `application.created` → check if more recent → `_update` in `candidates_v1`
6. Implement idempotency: compare event `updated_at` with document field before indexing
7. Test with the 1,000 seed candidates: verify documents in OpenSearch Dashboards

**Acceptance criteria:** all seed candidates indexed. Updating a candidate's skill in Postgres reflects in the index in < 3s. Restarting the indexer and reprocessing produces no duplicate or corrupted documents.

---

### Phase 4 — Search API

**Goal:** three working search endpoints with complete Clean Architecture.

1. Implement layer structure: `domain/entities`, `domain/repositories` (interfaces), `application/use-cases`, `infrastructure/`, `delivery/routes`
2. Implement `container.ts`: single wiring of all dependencies
3. `GET /search/candidates` — talent pool. Filters: `q` (full-text), `skills[]`, `location`, `page`. Queries `candidates_v1`.
4. `GET /jobs/:id/applications` — screening. Filters: `stage`, `status`, `q` (name). Queries `applications_v1` with mandatory `job_id` filter.
5. `GET /jobs/:id/recommendations` — full-text recommendation (Phase 4) with exclusion filter via `applied_job_ids`. Vector search comes in Phase 5.
6. `POST /candidates/:id/view` — view audit — async fire-and-forget write to `candidate_view_audit` in Postgres
7. Write use case unit tests with repository mocks. No dependency on Fastify or OpenSearch in tests.

**Acceptance criteria:** search for "react são paulo" returns relevant candidates. Screening a job returns only that job's applications. Recommendations exclude already-applied candidates. Use case unit tests passing.

---

### Phase 5 — Vector Search

**Goal:** semantic recommendations working. "Backend engineer Python" recommends candidates with equivalent profiles even without exact token matches.

1. Add `knn_vector` field to `candidates_v1` mapping with dimension 1536 and HNSW engine
2. Implement `libs/embedding` with `IEmbeddingService` interface and `OpenAIEmbeddingService` implementation
3. Add automatic batching to `EmbeddingService`: flush every 100ms or 100 items to optimize API cost
4. Update `CandidateIndexer`: call `EmbeddingService.embed(buildProfileText(candidate))` and include vector in document
5. Full reindex of existing candidates: consume Kafka topic from the beginning into `candidates_v2`, alias swap when done
6. Update recommendations endpoint: vectorize job text in the query, execute kNN query with exclusion filter
7. Implement optional hybrid search: combine kNN score with BM25 on skills via RRF
8. Compare quality: for 10 test jobs, compare top-10 recommendations from vector search vs full-text search

**Acceptance criteria:** job "Senior Backend Engineer Python distributed systems" recommends candidates with Kafka, microservices, and Go even without "Python" in their profile. Recommendation latency < 200ms for an index with 10,000 candidates.

---

## 6. Validation Scenarios

Three real-world scenarios the PoC must demonstrate working correctly.

### 6.1 Candidate Screening

- Recruiter opens a job's screening view and sees candidates organized by pipeline stage
- Filters by partial name ("John"), stage ("Technical Interview"), and tag ("javascript")
- The entire listing comes from `applications_v1` — zero roundtrips to Postgres to render the table
- Clicking a candidate to view their full profile (with sensitive data) fetches from Postgres
- View event is recorded in `candidate_view_audit` asynchronously

### 6.2 Talent Pool

- Recruiter searches for candidates outside the context of a specific job
- Filters: skills ("React", "TypeScript"), location ("São Paulo"), seniority ("Senior")
- "Last applied job" column displayed in the table without a join — comes from `last_applied_job_title` in the document
- Paginated results with cursor/scroll, no deep `OFFSET`

### 6.3 Talent Recommendations

- Recruiter opens job "Senior Backend Engineer, Python, Kafka, AWS"
- System returns top-20 candidates with highest semantic similarity
- Candidates who already applied to the job are automatically excluded via `applied_job_ids`
- Hybrid ranking: combines semantic similarity with exact matching on critical skills

---

## 7. Risks and Mitigations

| Risk                                                           | Probability | Mitigation                                                                                                                          |
| -------------------------------------------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `applied_job_ids` growing unbounded for very active candidates | Medium      | Cap array at 500 most recent applications. Older ones: eventual consistency is acceptable for recommendation purposes.              |
| Embedding cost during full reindexation                        | High        | Batch up to 2,048 inputs per API call. Cache embeddings for profiles that haven't changed (hash of `profileText`).                  |
| CDC lag during write spikes                                    | Medium      | Monitor `consumer_lag` in Kafka. Postgres replication slot cannot grow indefinitely — configure WAL retention limit.                |
| Tag inconsistency between the two indexes                      | Low         | Idempotent partial update in both indexes. Temporary inconsistency (< 5s) is acceptable — tags are not business-critical.           |
| Embedding quality for technical Portuguese                     | Medium      | `text-embedding-3-small` is multilingual with good PT-BR technical coverage. Evaluate with 10 real jobs before going to production. |

---

## 8. Post-PoC Next Steps

If the PoC validates the hypotheses, the next steps toward a production version would be:

### Infrastructure

- Replace `pg-logical-replication` with **Debezium + Kafka Connect** for greater resilience and Schema Registry support
- Add **Schema Registry** (Confluent or Apicurio) for Kafka event versioning
- Configure OpenSearch with **multiple nodes** and shard replication

### Embeddings

- Evaluate migration to **`transformers.js`** with `multilingual-e5-large` running via ONNX — eliminates external API dependency and variable cost
- Consider **fine-tuning** the embedding model with historical successful-hire data from the ATS

### Observability

- **Indexing metrics:** CDC lag, event throughput/s, indexing latency p99
- **Search metrics:** query latency p50/p99, cache hit rate, ranking quality (NDCG if relevance data is available)
- **Alerts:** `consumer_lag` above threshold, replication slot growing without ack, embedding errors

### Search Quality

- **A/B testing** between full-text and hybrid search to measure impact on business metrics (hire rate)
- **Offline evaluation pipeline:** given a set of historical jobs and hires, measure precision@k and recall@k

---

_ATS Search PoC — Implementation Plan_
