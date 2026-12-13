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

/** The files a q8 load opens. */
export const EMBEDDING_MODEL_FILES = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_quantized.onnx', EMBEDDING_WEIGHTS_FILE] as const;

/** One file's address, which is also its key in the browser cache. */
export const embeddingFileUrl = (file: string): string => `https://huggingface.co/${EMBEDDING_MODEL_ID}/resolve/${EMBEDDING_MODEL_REVISION}/${file}`;

/** The browser cache transformers.js fills. The voice model's files are in it too. */
export const MODEL_CACHE_NAME = 'transformers-cache';
