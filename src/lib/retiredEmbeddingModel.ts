/** Clears what MiniLM, the embedding model of earlier builds, left on the device. */
import { deleteModelVectors } from './embeddingCache';
import { deleteStoredFiles } from './embeddingModelFiles';

// eslint-disable-next-line no-restricted-syntax -- a model id, not text
const MINILM_ID = 'Xenova/all-MiniLM-L6-v2';

/** Where MiniLM's files are in the browser cache. */
export const RETIRED_MODEL_URLS: readonly string[] = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_quantized.onnx']
  .map((file) => `https://huggingface.co/${MINILM_ID}/resolve/main/${file}`);

/** Removes MiniLM's files and stored vectors. True when files went. Never rejects: what stays costs space only. */
export async function dropRetiredEmbeddingModel(): Promise<boolean> {
  const [files] = await Promise.allSettled([deleteStoredFiles(RETIRED_MODEL_URLS), deleteModelVectors(MINILM_ID)]);
  return files.status === 'fulfilled' && files.value;
}
