import OpenAI from "openai";
import { IEmbeddingService } from "./index";

const BATCH_SIZE = 100;
const FLUSH_INTERVAL_MS = 100;
const MODEL = "text-embedding-3-small";

interface QueueItem {
  text: string;
  resolve: (vector: number[]) => void;
  reject: (err: unknown) => void;
}

export class OpenAIEmbeddingService implements IEmbeddingService {
  private readonly client: OpenAI;
  private queue: QueueItem[] = [];
  private flushTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(apiKey?: string) {
    this.client = new OpenAI({ apiKey: apiKey ?? process.env.OPENAI_API_KEY });
  }

  async embed(text: string): Promise<number[]> {
    return new Promise((resolve, reject) => {
      this.queue.push({ text, resolve, reject });
      if (this.queue.length >= BATCH_SIZE) {
        this.flush();
      } else if (!this.flushTimer) {
        this.flushTimer = setTimeout(() => this.flush(), FLUSH_INTERVAL_MS);
      }
    });
  }

  async embedBatch(texts: string[]): Promise<number[][]> {
    return Promise.all(texts.map((t) => this.embed(t)));
  }

  private async flush(): Promise<void> {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    const batch = this.queue.splice(0, BATCH_SIZE);
    if (batch.length === 0) return;

    try {
      const response = await this.client.embeddings.create({
        model: MODEL,
        input: batch.map((item) => item.text),
      });
      response.data.forEach((embedding, i) => {
        batch[i].resolve(embedding.embedding);
      });
    } catch (err) {
      batch.forEach((item) => item.reject(err));
    }
  }
}
