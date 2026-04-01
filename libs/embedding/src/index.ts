// IEmbeddingService — interface for embedding providers

export interface IEmbeddingService {
  /**
   * Generate an embedding vector for the given text.
   * Returns a float array of dimension 1536 (text-embedding-3-small).
   */
  embed(text: string): Promise<number[]>;

  /**
   * Batch embed multiple texts efficiently.
   * Implementations should flush every 100ms or 100 items.
   */
  embedBatch(texts: string[]): Promise<number[][]>;
}

export { OpenAIEmbeddingService } from "./openai-embedding.service";
export { buildProfileText } from "./profile-text.builder";
