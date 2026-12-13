/**
 * The one place that loads the embedding model and turns texts into vectors. The embedding worker, the
 * help-vector build and the probes all go through it, so they can't drift from each other.
 */
import { pipeline, type ProgressInfo } from '@huggingface/transformers';
import { EMBEDDING_MODEL_ID } from './memoryRelevance';

/** What a text is for: a query looks for documents, and a document is what it finds. */
export type EmbedRole = 'query' | 'document';

/** The text each role puts before its input. MiniLM reads both roles bare. */
const ROLE_PREFIX: Record<EmbedRole, string> = { query: '', document: '' };

export interface Embedder {
  /**
   * One L2-normalized vector per text, in order. All texts run as one batch, and a text's vector moves a
   * little with its batch, so the caller picks the batch size.
   */
  embed(texts: string[], role: EmbedRole): Promise<Float32Array[]>;
  /** Frees the model's memory. */
  dispose(): Promise<void>;
}

/** Loads the model, from the cache when it is there. Without a device, the runtime picks its own default. */
export async function loadEmbedder({ device, onProgress }: {
  device?: 'wasm';
  onProgress?: (info: ProgressInfo) => void;
} = {}): Promise<Embedder> {
  const extractor = await pipeline('feature-extraction', EMBEDDING_MODEL_ID, { dtype: 'q8', device, progress_callback: onProgress });
  return {
    async embed(texts, role) {
      // The probes are outside the typecheck, and a wrong prefix gives wrong vectors with no error.
      if (!Object.hasOwn(ROLE_PREFIX, role)) throw new Error(`Unknown embed role: ${String(role)}`);
      if (texts.length === 0) return [];
      const output = await extractor(texts.map((text) => ROLE_PREFIX[role] + text), { pooling: 'mean', normalize: true });
      const [rows, dims] = output.dims as [number, number];
      const data = output.data as Float32Array;
      const vectors = Array.from({ length: rows }, (_, row) => data.slice(row * dims, (row + 1) * dims));
      output.dispose();
      return vectors;
    },
    dispose: async () => { await extractor.dispose(); },
  };
}
