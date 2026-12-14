/**
 * The one place that loads the embedding model and turns texts into vectors. The embedding worker, the
 * help-vector build and the probes all go through it, so they can't drift from each other.
 */
import { AutoModel, AutoTokenizer, env, type ProgressInfo, type Tensor } from '@huggingface/transformers';
import { embeddingFileUrl, EMBEDDING_MODEL_REVISION, EMBEDDING_WEIGHTS_FILE, MODEL_CACHE_NAME } from './embeddingModelFiles';
import { EMBEDDING_MODEL_ID } from './memoryRelevance';

/** What a text is for: a query looks for documents, and a document is what it finds. */
export type EmbedRole = 'query' | 'document';

/** The text each role puts before its input, as the model was trained. */
// eslint-disable-next-line no-restricted-syntax -- model input, not shown
const ROLE_PREFIX: Record<EmbedRole, string> = { query: 'Represent this sentence for searching relevant passages: ', document: '' };

export interface Embedder {
  /**
   * One L2-normalized vector per text, in order. All texts run as one batch, and a text's vector moves a
   * little with its batch, so the caller picks the batch size.
   */
  embed(texts: string[], role: EmbedRole): Promise<Float32Array[]>;
  /** Frees the model's memory. */
  dispose(): Promise<void>;
}

type OnProgress = (info: ProgressInfo) => void;

/** The browser's model cache, or null where the browser has none or refuses it. */
async function browserModelCache(): Promise<Cache | null> {
  try {
    return await caches.open(MODEL_CACHE_NAME);
  } catch {
    return null;
  }
}

/** The second weights file, from the browser cache or downloaded into it. */
async function readWeights(onProgress?: OnProgress): Promise<Uint8Array> {
  const url = embeddingFileUrl(EMBEDDING_WEIGHTS_FILE);
  const cache = await browserModelCache();
  const held = await cache?.match(url);
  const report = (loaded: number, total: number) =>
    onProgress?.({ status: 'progress', name: EMBEDDING_MODEL_ID, file: EMBEDDING_WEIGHTS_FILE, progress: (loaded / total) * 100, loaded, total });
  if (held) {
    const bytes = new Uint8Array(await held.arrayBuffer());
    report(bytes.length, bytes.length);
    return bytes;
  }

  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`Could not load file: "${url}" (${response.status})`);
  const size = Number(response.headers.get('content-length')) || 0;
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let loaded = 0;
  const reader = response.body.getReader();
  for (let read = await reader.read(); !read.done; read = await reader.read()) {
    chunks.push(read.value);
    loaded += read.value.length;
    report(loaded, Math.max(size, loaded));
  }
  // A short file in the cache would fail every later load.
  if (loaded < size) throw new Error(`Could not load file: "${url}" (${loaded} of ${size} bytes)`);
  const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
  // A full disk costs the next session a download, not this one its model.
  await cache?.put(url, new Response(bytes, { headers: response.headers })).catch(() => {});
  return bytes;
}

/**
 * What a load in the browser needs beside the shared options. transformers.js 3.8.1 never settles when its own
 * download of the second weights file fails, so this module hands it the bytes. Node reads the file by path, and
 * a failed download ends the script.
 */
async function weightsOptions(onProgress?: OnProgress) {
  if (env.useFSCache) return {};
  const data = await readWeights(onProgress);
  return { use_external_data_format: false, session_options: { externalData: [{ path: EMBEDDING_WEIGHTS_FILE.replace('onnx/', ''), data }] } };
}

/** Copies each row out of the output tensor, scaled to length 1. */
function unitRows({ dims, data }: Tensor): Float32Array[] {
  const [rows, size] = dims;
  return Array.from({ length: rows }, (_, row) => {
    const vector = (data as Float32Array).slice(row * size, (row + 1) * size);
    const length = Math.hypot(...vector) || 1;
    return vector.map((value) => value / length);
  });
}

/** Loads the model, from the cache when it is there. Without a device, the runtime picks its own default. */
export async function loadEmbedder({ device, onProgress }: {
  device?: 'wasm';
  onProgress?: OnProgress;
} = {}): Promise<Embedder> {
  const shared = { revision: EMBEDDING_MODEL_REVISION, progress_callback: onProgress };
  // One after the other, so a failed tokenizer leaves no large download running behind the retry.
  const tokenizer = await AutoTokenizer.from_pretrained(EMBEDDING_MODEL_ID, shared);
  const weights = await weightsOptions(onProgress);
  const model = await AutoModel.from_pretrained(EMBEDDING_MODEL_ID, { ...shared, ...weights, dtype: 'q8', device });
  return {
    async embed(texts, role) {
      // The probes are outside the typecheck, and a wrong prefix gives wrong vectors with no error.
      if (!Object.hasOwn(ROLE_PREFIX, role)) throw new Error(`Unknown embed role: ${String(role)}`);
      if (texts.length === 0) return [];
      const inputs = await tokenizer(texts.map((text) => ROLE_PREFIX[role] + text), { padding: true, truncation: true });
      const output = await model(inputs) as Record<string, Tensor>;
      // The model's own sentence output, not the mean of its tokens.
      const vectors = unitRows(output.sentence_embedding);
      for (const tensor of Object.values(output)) tensor.dispose();
      return vectors;
    },
    dispose: async () => { await model.dispose(); },
  };
}
