import { Kafka, Consumer, EachMessagePayload } from "kafkajs";
import {
  CandidateUpdatedEventSchema,
  ApplicationCreatedEventSchema,
  CandidateTagUpdatedEventSchema,
} from "@new-ats/shared-types";
import type { IndexCandidateUseCase } from "../../application/index-candidate.usecase";
import type { ISearchService } from "../../domain/repositories/ISearchService";
import type { ICandidateRepository } from "../../domain/repositories/ICandidateRepository";
import type { ApplicationDocument } from "@new-ats/shared-types";

const TOPICS = {
  CANDIDATE_UPDATED: "ats.candidate.updated",
  APPLICATION_UPDATED: "ats.application.updated",
  APPLICATION_CREATED: "ats.application.updated",
  TAG_UPDATED: "ats.candidate_tag.updated",
};

export class CandidateIndexerConsumer {
  private consumer: Consumer;

  constructor(
    brokers: string[],
    private readonly indexCandidateUseCase: IndexCandidateUseCase,
    private readonly searchService: ISearchService,
    private readonly candidateRepo: ICandidateRepository,
  ) {
    const kafka = new Kafka({ clientId: "ats-candidate-indexer", brokers });
    this.consumer = kafka.consumer({ groupId: "candidate-indexer-group" });
  }

  async start(): Promise<void> {
    await this.consumer.connect();
    await this.consumer.subscribe({
      topics: [
        TOPICS.CANDIDATE_UPDATED,
        TOPICS.APPLICATION_UPDATED,
        TOPICS.TAG_UPDATED,
      ],
      fromBeginning: false,
    });

    await this.consumer.run({
      eachMessage: async (payload: EachMessagePayload) => {
        const { topic, message } = payload;
        if (!message.value) return;

        const raw = JSON.parse(message.value.toString());

        try {
          if (topic === TOPICS.CANDIDATE_UPDATED) {
            const event = CandidateUpdatedEventSchema.parse(raw);
            // Idempotency: check updatedAt before indexing
            await this.indexCandidateUseCase.execute({
              candidateId: event.payload.id,
            });
          }

          if (topic === TOPICS.APPLICATION_UPDATED) {
            const event = ApplicationCreatedEventSchema.parse(raw);

            // Update candidates_v1: add applied job + last_applied
            if (event.type === "application.created") {
              const candidate = await this.candidateRepo.findById(
                event.payload.candidateId,
              );
              if (candidate) {
                // Index full candidate doc (with updated job list)
                await this.indexCandidateUseCase.execute({
                  candidateId: event.payload.candidateId,
                  newApplicationJobId: event.payload.jobId,
                  newApplicationJobTitle: undefined, // fetched from job table by repo
                });
              }

              // Index application document into applications_v1
              const appCandidate = await this.candidateRepo.findById(
                event.payload.candidateId,
              );
              if (appCandidate) {
                const appDoc: ApplicationDocument = {
                  id: event.payload.id,
                  job_id: event.payload.jobId,
                  candidate_id: event.payload.candidateId,
                  candidate_name: appCandidate.fullName,
                  candidate_skills: appCandidate.skills,
                  candidate_tags: appCandidate.tags,
                  current_stage_name: null,
                  status: event.payload.status,
                  score: event.payload.score,
                  applied_at: event.payload.appliedAt,
                  form_answers_text: "",
                  updated_at: event.payload.updatedAt,
                };
                await this.searchService.indexApplication(appDoc);
              }
            }
          }

          if (topic === TOPICS.TAG_UPDATED) {
            const event = CandidateTagUpdatedEventSchema.parse(raw);
            // Fetch latest all tags for this candidate
            const candidate = await this.candidateRepo.findById(
              event.payload.candidateId,
            );
            if (candidate) {
              await this.searchService.updateCandidateTags(
                candidate.id,
                candidate.tags,
              );
              await this.searchService.updateApplicationTags(
                candidate.id,
                candidate.tags,
              );
            }
          }
        } catch (err) {
          console.error(
            `[CandidateIndexerConsumer] Error processing message on ${topic}:`,
            err,
          );
          // Do not throw — this would stop the consumer. DLQ handling can be added here.
        }
      },
    });

    console.log("✅ CandidateIndexerConsumer started");
  }

  async stop(): Promise<void> {
    await this.consumer.disconnect();
  }
}
