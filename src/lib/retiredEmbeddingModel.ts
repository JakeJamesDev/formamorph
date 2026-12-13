/** Clears what MiniLM, the embedding model of earlier builds, left on the device. */
import { deleteModelVectors } from './embeddingCache';
import { MODEL_CACHE_NAME } from './embeddingModelFiles';

// eslint-disable-next-line no-restricted-syntax -- a model id, not text
const MINILM_ID = 'Xenova/all-MiniLM-L6-v2';

const MINILM_FILES = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_quantized.onnx']
  .map((file) => `https://huggingface.co/${MINILM_ID}/resolve/main/${file}`);

async function dropFiles(): Promise<void> {
  if (typeof caches === 'undefined') return;
  const cache = await caches.open(MODEL_CACHE_NAME);
  await Promise.all(MINILM_FILES.map((url) => cache.delete(url)));
}

/** Removes MiniLM's files and stored vectors. Never rejects: what stays costs space only. */
export async function dropRetiredEmbeddingModel(): Promise<void> {
  await Promise.allSettled([dropFiles(), deleteModelVectors(MINILM_ID)]);
}
