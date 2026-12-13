/** Fills the vectors that a ranking reads, from the stored ones first and from the embedding model for the rest. */
import { getVectors, putVector } from './embeddingCache';
import { embedTexts, isEmbeddingModelReady, openCachedEmbeddingModel, releaseEmbeddingModel } from './embeddingWorkerClient';
import { EMBED_BATCH_BOUND_MS, REWRITE_EMBED_BOUND_MS, vectorKey } from './memoryRelevance';
import { withTimeout } from './withTimeout';

const BATCH = 8;

/** Puts a vector in `vectors` for every text of `wanted`, which is keyed by vector key. Stores each new one. Rejects
 *  when a batch fails. Stops after the batch in which `signal` aborts or the model closes: an embed would open it again. */
export async function fillVectors(wanted: ReadonlyMap<string, string>, vectors: Map<string, Float32Array>, signal?: AbortSignal): Promise<void> {
  const missing = [...wanted.keys()].filter((key) => !vectors.has(key));
  const stored = await getVectors(missing);
  stored.forEach((vec, key) => vectors.set(key, vec));
  const toEmbed = missing.filter((key) => !stored.has(key));
  for (let start = 0; start < toEmbed.length && !signal?.aborted && isEmbeddingModelReady(); start += BATCH) {
    const batch = toEmbed.slice(start, start + BATCH);
    const vecs = await embedTexts(batch.map((key) => wanted.get(key)!), 'document', EMBED_BATCH_BOUND_MS);
    await Promise.all(vecs.map((vec, i) => {
      vectors.set(batch[i], vec);
      return putVector(batch[i], vec).catch(() => {}); // the store is best-effort
    }));
  }
}

/** The texts a character rewrite ranks, and what it ranks them against. */
export interface RewriteRanking {
  query: string;
  texts: readonly string[];
  /** Takes a vector for each of `texts`. */
  vectors: Map<string, Float32Array>;
  signal: AbortSignal;
}

/**
 * The query's vector, once every text has one. Opens the model from the browser cache and releases it after. Null
 * when there is nothing to rank, the model is not on the device, a step fails, the time is up, or `signal` aborts.
 */
export async function embedForRewrite({ query, texts, vectors, signal }: RewriteRanking): Promise<Float32Array | null> {
  if (!texts.length || signal.aborted) return null;
  const stop = new AbortController();
  const canceled = new Promise<null>((resolve) => {
    stop.signal.addEventListener('abort', () => resolve(null), { once: true });
  });
  const cancel = () => stop.abort();
  signal.addEventListener('abort', cancel, { once: true });
  const rank = async () => {
    if (!(await openCachedEmbeddingModel('rewrite', stop.signal))) return null;
    await fillVectors(new Map(texts.map((text) => [vectorKey(text), text])), vectors, stop.signal);
    if (stop.signal.aborted || !isEmbeddingModelReady()) return null;
    const [vec] = await embedTexts([query], 'query');
    return vec ?? null;
  };
  try {
    return await Promise.race([withTimeout(rank(), REWRITE_EMBED_BOUND_MS, null), canceled]);
  } catch {
    return null;
  } finally {
    signal.removeEventListener('abort', cancel);
    stop.abort();
    void releaseEmbeddingModel('rewrite');
  }
}
