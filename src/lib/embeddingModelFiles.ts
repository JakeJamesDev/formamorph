/**
 * Where the embedding model's files live: our pinned copy on Hugging Face, and the browser cache that
 * transformers.js keeps them in.
 */
import modelPin from './embeddingModelPin.json';
import { EMBEDDING_MODEL_ID } from './memoryRelevance';

/** The exact upload, so the files a build loads cannot change after release. */
export const EMBEDDING_MODEL_REVISION = modelPin.revision;

/** The model's second weights file, which its graph file names. */
export const EMBEDDING_WEIGHTS_FILE = 'onnx/model_quantized.onnx_data';

/** The bytes of every file a load downloads. `npm run check:embedding-model` compares it with the upload. */
export const EMBEDDING_MODEL_BYTES = modelPin.bytes;

/** The files a q8 load opens. */
export const EMBEDDING_MODEL_FILES = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_quantized.onnx', EMBEDDING_WEIGHTS_FILE] as const;

/** One file's address, which is also its key in the browser cache. */
export const embeddingFileUrl = (file: string): string => `https://huggingface.co/${EMBEDDING_MODEL_ID}/resolve/${EMBEDDING_MODEL_REVISION}/${file}`;

/** The browser cache transformers.js fills. The voice model's files are in it too. */
export const MODEL_CACHE_NAME = 'transformers-cache';

/** The addresses of every model file. */
export const EMBEDDING_MODEL_URLS: readonly string[] = EMBEDDING_MODEL_FILES.map(embeddingFileUrl);

/** Whether every model file is in the browser cache, so a load downloads nothing. */
export async function isEmbeddingModelCached(): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(MODEL_CACHE_NAME);
    const hits = await Promise.all(EMBEDDING_MODEL_URLS.map((url) => cache.match(url)));
    return hits.every((hit) => hit !== undefined);
  } catch {
    return false;
  }
}

/** How many of these files the browser cache holds, and their bytes. None where it can't be read. */
export async function storedFiles(urls: readonly string[]): Promise<{ count: number; bytes: number }> {
  if (typeof caches === 'undefined') return { count: 0, bytes: 0 };
  try {
    const cache = await caches.open(MODEL_CACHE_NAME);
    const sizes = await Promise.all(urls.map(async (url) => {
      const hit = await cache.match(url);
      return hit && (await hit.blob()).size;
    }));
    const held = sizes.filter((size) => size !== undefined);
    return { count: held.length, bytes: held.reduce((sum, size) => sum + size, 0) };
  } catch {
    return { count: 0, bytes: 0 };
  }
}

/** Removes these files from the browser cache, and only them: other models are in it too. True when any was there. */
export async function deleteStoredFiles(urls: readonly string[]): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  const cache = await caches.open(MODEL_CACHE_NAME);
  const gone = await Promise.all(urls.map((url) => cache.delete(url)));
  return gone.includes(true);
}
