import {
  LogicalReplicationService,
  PgoutputPlugin,
} from "pg-logical-replication";
import { Kafka, Producer } from "kafkajs";
import { randomUUID } from "crypto";
import type {
  CandidateUpdatedEvent,
  ApplicationCreatedEvent,
  ApplicationStatusChangedEvent,
  WorkExperienceUpdatedEvent,
  CandidateTagUpdatedEvent,
} from "@new-ats/shared-types";

// ──────────────────────────────────────────────
// Config
// ──────────────────────────────────────────────

const PG_CONNECTION =
  process.env.DATABASE_URL ?? "postgres://ats:ats@localhost:5432/ats";
const KAFKA_BROKERS = (process.env.KAFKA_BROKERS ?? "localhost:9092").split(
  ",",
);
const REPLICATION_SLOT = "ats_slot";
const PUBLICATION = "ats_pub";

// Table → Kafka topic mapping
const TABLE_TOPIC_MAP: Record<string, string> = {
  candidate: "ats.candidate.updated",
  work_experience: "ats.work_experience.updated",
  skill: "ats.skill.updated",
  candidate_tag: "ats.candidate_tag.updated",
  application: "ats.application.updated",
  application_stage: "ats.application_stage.updated",
};

// ──────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────

function mapRowToEvent(
  table: string,
  operation: "insert" | "update" | "delete",
  row: Record<string, unknown>,
  lsn: string,
): object | null {
  const base = {
    eventId: randomUUID(),
    occurredAt: new Date().toISOString(),
    lsn,
  };

  switch (table) {
    case "candidate": {
      const evt: CandidateUpdatedEvent = {
        ...base,
        type: "candidate.updated",
        payload: {
          id: row["id"] as string,
          fullName: row["full_name"] as string,
          email: row["email"] as string,
          phone: row["phone"] as string | undefined,
          location: row["location"] as string | undefined,
          currentTitle: row["current_title"] as string | undefined,
          seniority: row[
            "seniority"
          ] as CandidateUpdatedEvent["payload"]["seniority"],
          linkedinUrl: row["linkedin_url"] as string | undefined,
          updatedAt: (row["updated_at"] as Date).toISOString(),
        },
      };
      return evt;
    }

    case "work_experience": {
      const evt: WorkExperienceUpdatedEvent = {
        ...base,
        type: "work_experience.updated",
        payload: {
          id: row["id"] as string,
          candidateId: row["candidate_id"] as string,
          company: row["company"] as string,
          title: row["title"] as string,
          description: row["description"] as string | undefined,
          startDate: (row["start_date"] as Date).toISOString(),
          endDate: row["end_date"]
            ? (row["end_date"] as Date).toISOString()
            : undefined,
          updatedAt: (row["updated_at"] as Date).toISOString(),
        },
      };
      return evt;
    }

    case "application": {
      if (operation === "insert") {
        const evt: ApplicationCreatedEvent = {
          ...base,
          type: "application.created",
          payload: {
            id: row["id"] as string,
            candidateId: row["candidate_id"] as string,
            jobId: row["job_id"] as string,
            currentStageId: row["current_stage_id"] as string | undefined,
            status: row[
              "status"
            ] as ApplicationCreatedEvent["payload"]["status"],
            score: row["score"] as number | undefined,
            appliedAt: (row["applied_at"] as Date).toISOString(),
            updatedAt: (row["updated_at"] as Date).toISOString(),
          },
        };
        return evt;
      }
      const evt: ApplicationStatusChangedEvent = {
        ...base,
        type: "application.status_changed",
        payload: {
          id: row["id"] as string,
          candidateId: row["candidate_id"] as string,
          jobId: row["job_id"] as string,
          previousStatus: "active", // CDC UPDATE doesn't give us old value without REPLICA IDENTITY FULL
          newStatus: row[
            "status"
          ] as ApplicationStatusChangedEvent["payload"]["newStatus"],
          currentStageId: row["current_stage_id"] as string | undefined,
          updatedAt: (row["updated_at"] as Date).toISOString(),
        },
      };
      return evt;
    }

    case "candidate_tag": {
      // Tag events are batched by candidateId at indexer level
      const evt: CandidateTagUpdatedEvent = {
        ...base,
        type: "candidate_tag.updated",
        payload: {
          candidateId: row["candidate_id"] as string,
          tags: [row["tag"] as string],
          updatedAt: new Date().toISOString(),
        },
      };
      return evt;
    }

    default:
      return null;
  }
}

// ──────────────────────────────────────────────
// Main
// ──────────────────────────────────────────────

async function main() {
  // Setup Kafka producer
  const kafka = new Kafka({
    clientId: "ats-cdc-producer",
    brokers: KAFKA_BROKERS,
  });
  const producer: Producer = kafka.producer();
  await producer.connect();
  console.log("✅ Kafka producer connected");

  // Setup logical replication
  const plugin = new PgoutputPlugin({
    protoVersion: 1,
    publicationNames: [PUBLICATION],
  });
  const service = new LogicalReplicationService(
    { connectionString: PG_CONNECTION },
    { acknowledge: { auto: false, timeoutSeconds: 10 } },
  );

  service.on("data", async (lsn: string, log: Record<string, unknown>) => {
    const tag = log["tag"] as string | undefined;
    if (!tag || !["insert", "update", "delete"].includes(tag)) return;

    const relation = log["relation"] as { name: string } | undefined;
    const tableName = relation?.name;
    if (!tableName || !TABLE_TOPIC_MAP[tableName]) return;

    const topic = TABLE_TOPIC_MAP[tableName];
    const row = (log["new"] ?? log["old"]) as
      | Record<string, unknown>
      | undefined;
    if (!row) return;

    const event = mapRowToEvent(
      tableName,
      tag as "insert" | "update" | "delete",
      row,
      lsn,
    );
    if (!event) return;

    try {
      await producer.send({
        topic,
        messages: [
          {
            key: (row["id"] as string) ?? randomUUID(),
            value: JSON.stringify(event),
          },
        ],
      });
      // Acknowledge ONLY after Kafka confirms — at-least-once guarantee
      await service.acknowledge(lsn);
    } catch (err) {
      console.error(`Failed to publish event for ${tableName}:`, err);
      // Do NOT acknowledge — WAL will retain the log entry for retry
    }
  });

  service.on("error", (err: Error) => {
    console.error("Replication error:", err);
  });

  console.log(`🚀 CDC producer listening on slot "${REPLICATION_SLOT}"`);
  await service.subscribe(plugin, REPLICATION_SLOT);
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
