import { createDb } from "./index";
import {
  candidate,
  workExperience,
  skill,
  candidateTag,
  job,
  applicationStage,
  application,
} from "./schema";

// ──────────────────────────────────────────────
// Realistic data pools
// ──────────────────────────────────────────────

const firstNames = [
  "Ana",
  "Bruno",
  "Carlos",
  "Daniela",
  "Eduardo",
  "Fernanda",
  "Gabriel",
  "Helena",
  "Igor",
  "Julia",
  "Lucas",
  "Mariana",
  "Nicolas",
  "Olivia",
  "Pedro",
  "Quezia",
  "Rafael",
  "Sabrina",
  "Thiago",
  "Ursula",
  "Victor",
  "Wanda",
  "Xavier",
  "Yasmin",
  "Zeca",
  "Alice",
  "Beatriz",
  "Caio",
  "Diego",
  "Elisa",
];

const lastNames = [
  "Silva",
  "Santos",
  "Oliveira",
  "Souza",
  "Rodrigues",
  "Ferreira",
  "Alves",
  "Pereira",
  "Lima",
  "Gomes",
  "Costa",
  "Ribeiro",
  "Martins",
  "Carvalho",
  "Almeida",
  "Lopes",
  "Sousa",
  "Fernandes",
  "Vieira",
  "Barbosa",
];

const locations = [
  "São Paulo, SP",
  "Rio de Janeiro, RJ",
  "Belo Horizonte, MG",
  "Porto Alegre, RS",
  "Curitiba, PR",
  "Fortaleza, CE",
  "Recife, PE",
  "Salvador, BA",
  "Florianópolis, SC",
  "Campinas, SP",
  "Remote",
];

const titles = [
  "Software Engineer",
  "Senior Software Engineer",
  "Staff Engineer",
  "Backend Engineer",
  "Frontend Engineer",
  "Full Stack Engineer",
  "DevOps Engineer",
  "Data Engineer",
  "Mobile Developer",
  "Tech Lead",
  "Engineering Manager",
  "Product Manager",
  "UI/UX Designer",
  "QA Engineer",
  "Security Engineer",
];

const seniorities: Array<
  "Intern" | "Junior" | "Mid" | "Senior" | "Lead" | "Principal"
> = ["Intern", "Junior", "Mid", "Senior", "Lead", "Principal"];

const skillPool = [
  "TypeScript",
  "JavaScript",
  "Python",
  "Go",
  "Java",
  "Rust",
  "C#",
  "Node.js",
  "React",
  "Vue.js",
  "Angular",
  "Next.js",
  "Fastify",
  "Express",
  "NestJS",
  "Django",
  "FastAPI",
  "Spring Boot",
  "PostgreSQL",
  "MySQL",
  "MongoDB",
  "Redis",
  "Elasticsearch",
  "OpenSearch",
  "Kafka",
  "RabbitMQ",
  "AWS",
  "GCP",
  "Azure",
  "Docker",
  "Kubernetes",
  "Terraform",
  "CI/CD",
  "GraphQL",
  "REST",
  "gRPC",
  "Microservices",
];

const tagPool = [
  "available",
  "open-to-work",
  "referred",
  "vip",
  "do-not-contact",
  "top-performer",
  "culture-fit",
  "relocation-ready",
];

const jobTitles = [
  "Senior Backend Engineer — Python & Kafka",
  "Staff Frontend Engineer — React & TypeScript",
  "Full Stack Engineer — Node.js & PostgreSQL",
  "DevOps/Platform Engineer — Kubernetes & AWS",
  "Senior Data Engineer — Spark & dbt",
  "Engineering Manager — Backend Platform",
  "Mobile Engineer — React Native",
  "Security Engineer — AppSec",
  "Senior QA Engineer — Automation",
  "Product Manager — Growth",
];

const stageNames = [
  "Applied",
  "Screening",
  "Technical Interview",
  "Cultural Fit",
  "Offer",
];

// ──────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function pickN<T>(arr: T[], n: number): T[] {
  const shuffled = [...arr].sort(() => 0.5 - Math.random());
  return shuffled.slice(0, n);
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomEmail(name: string, idx: number): string {
  const sanitized = name
    .toLowerCase()
    .replace(/\s+/g, ".")
    .replace(/[^a-z.]/g, "");
  return `${sanitized}.${idx}@example.com`;
}

// ──────────────────────────────────────────────
// Seed
// ──────────────────────────────────────────────

async function seed() {
  const db = createDb();
  console.log("🌱 Starting seed...");

  // ── Jobs ──
  console.log("  → Inserting 10 jobs...");
  const insertedJobs = (await db
    .insert(job)
    .values(
      jobTitles.map((title) => ({
        title,
        description: `We are looking for a talented ${title}. You will work on challenging problems at scale.`,
        location: pick(locations),
        requirements: `Requirements for ${title}: strong fundamentals, team player, 3+ years relevant experience.`,
      })),
    )
    .returning()) as Array<{ id: string; title: string }>;

  // ── Application Stages per Job ──
  console.log("  → Inserting application stages...");
  const stageRows: Array<{ jobId: string; name: string; order: number }> = [];
  for (const j of insertedJobs) {
    stageNames.forEach((name, order) => {
      stageRows.push({ jobId: j.id, name, order });
    });
  }
  const insertedStages = (await db
    .insert(applicationStage)
    .values(stageRows)
    .returning()) as Array<{
    id: string;
    jobId: string;
    name: string;
    order: number;
  }>;

  // Build map: jobId → stage[]
  const stagesByJob: Record<string, typeof insertedStages> = {};
  for (const s of insertedStages) {
    if (!stagesByJob[s.jobId]) stagesByJob[s.jobId] = [];
    stagesByJob[s.jobId].push(s);
  }

  // ── Candidates (1,000) ──
  console.log("  → Inserting 1,000 candidates...");
  const CANDIDATE_BATCH = 100;
  const insertedCandidates: Array<{ id: string }> = [];

  for (let batch = 0; batch < 10; batch++) {
    const rows = Array.from({ length: CANDIDATE_BATCH }, (_, i) => {
      const idx = batch * CANDIDATE_BATCH + i;
      const firstName = pick(firstNames);
      const lastName = pick(lastNames);
      const fullName = `${firstName} ${lastName}`;
      return {
        fullName,
        email: randomEmail(fullName, idx),
        phone: `+55119${String(randomInt(10000000, 99999999))}`,
        location: pick(locations),
        currentTitle: pick(titles),
        seniority: pick(seniorities),
        linkedinUrl: `https://linkedin.com/in/${firstName.toLowerCase()}${lastName.toLowerCase()}${idx}`,
      };
    });
    const inserted = await db
      .insert(candidate)
      .values(rows)
      .returning({ id: candidate.id });
    insertedCandidates.push(...inserted);
  }

  // ── Skills (2-6 per candidate) ──
  console.log("  → Inserting skills...");
  const skillRows = insertedCandidates.flatMap((c) =>
    pickN(skillPool, randomInt(2, 6)).map((name) => ({
      candidateId: c.id,
      name,
      yearsOfExperience: randomInt(1, 10),
    })),
  );
  // Batch insert skills
  for (let i = 0; i < skillRows.length; i += 500) {
    await db.insert(skill).values(skillRows.slice(i, i + 500));
  }

  // ── Work Experiences (1-3 per candidate) ──
  console.log("  → Inserting work experiences...");
  const expRows = insertedCandidates.flatMap((c) =>
    Array.from({ length: randomInt(1, 3) }, (_, i) => ({
      candidateId: c.id,
      company: `Company ${randomInt(1, 200)} Ltd`,
      title: pick(titles),
      description: `Worked on scalable systems and delivered impactful features. Stack included ${pickN(skillPool, 3).join(", ")}.`,
      startDate: new Date(
        Date.now() - randomInt(1, 8) * 365 * 24 * 60 * 60 * 1000,
      ),
      endDate:
        i === 0
          ? undefined
          : new Date(Date.now() - randomInt(30, 365) * 24 * 60 * 60 * 1000),
    })),
  );
  for (let i = 0; i < expRows.length; i += 500) {
    await db.insert(workExperience).values(expRows.slice(i, i + 500));
  }

  // ── Tags (0-2 per candidate) ──
  console.log("  → Inserting tags...");
  const tagRows = insertedCandidates.flatMap((c) => {
    const count = randomInt(0, 2);
    return pickN(tagPool, count).map((tag) => ({ candidateId: c.id, tag }));
  });
  if (tagRows.length > 0) {
    for (let i = 0; i < tagRows.length; i += 500) {
      await db.insert(candidateTag).values(tagRows.slice(i, i + 500));
    }
  }

  // ── Applications (500 total) ──
  console.log("  → Inserting 500 applications...");
  const appCandidates = pickN(insertedCandidates, 500);
  const appRows = appCandidates.map((c) => {
    const j = pick(insertedJobs);
    const stages = stagesByJob[j.id];
    const stage = pick(stages);
    return {
      candidateId: c.id,
      jobId: j.id,
      currentStageId: stage.id,
      status: pick(["active", "hired", "rejected", "withdrawn"] as const),
      score: randomInt(0, 100),
      formAnswers:
        "Why do you want this role? I am passionate about building scalable systems.",
    };
  });
  for (let i = 0; i < appRows.length; i += 500) {
    await db.insert(application).values(appRows.slice(i, i + 500));
  }

  console.log("✅ Seed complete!");
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
