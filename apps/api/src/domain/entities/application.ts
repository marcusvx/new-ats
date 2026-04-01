// Pure TypeScript entity — zero external dependencies

export interface Application {
  id: string;
  jobId: string;
  candidateId: string;
  currentStageId?: string | null;
  status: "active" | "hired" | "rejected" | "withdrawn";
  score?: number | null;
  formAnswers?: string | null;
  appliedAt: Date;
  updatedAt: Date;
}
