// The check of the embedding module against the real model: its vectors for a few texts, next to saved ones.
import { readFileSync, writeFileSync } from 'node:fs';
import type { Embedder, EmbedRole } from '@/lib/embedder';
import { EMBEDDING_MODEL_BYTES, EMBEDDING_MODEL_FILES, EMBEDDING_MODEL_REVISION } from '@/lib/embeddingModelFiles';
import { cosineSimilarity, EMBEDDING_MODEL_ID } from '@/lib/memoryRelevance';
import { KOKORO_MODEL_BYTES, KOKORO_MODEL_FILES, KOKORO_MODEL_ID, KOKORO_MODEL_REVISION } from '@/lib/tts/kokoroModelFiles';
import { decodeVector, encodeVector } from '@/lib/formaquestion/sectionVectors';

const FILE = 'scripts/embeddingModelCheck.json';

/**
 * The least cosine to the saved vector. Correct runs stay over it on every runtime and batch size measured, and a
 * missing prefix or the mean of the tokens falls under it. The measured spread is in the embedder-upgrade spec's
 * ticket 05.
 */
export const MIN_COSINE = 0.985;

interface SavedCheck {
  model: string;
  revision: string;
  texts: { role: EmbedRole; text: string; vector: string }[];
}

export const savedCheck = (): SavedCheck => JSON.parse(readFileSync(FILE, 'utf8')) as SavedCheck;

/** The cosine of each text's vector to its saved one. Texts run one at a time, because a batch moves a vector a little. */
export async function checkCosines(embed: Embedder['embed'], texts = savedCheck().texts): Promise<number[]> {
  const cosines: number[] = [];
  for (const { role, text, vector } of texts) cosines.push(cosineSimilarity((await embed([text], role))[0], decodeVector(vector)));
  return cosines;
}

/** Throws when the module does not give the saved vectors: a wrong load path, a missing prefix or another model. */
export async function checkEmbeddingModel(embed: Embedder['embed']): Promise<void> {
  const saved = savedCheck();
  if (saved.model !== EMBEDDING_MODEL_ID || saved.revision !== EMBEDDING_MODEL_REVISION) {
    throw new Error(`${FILE} is from ${saved.model} at ${saved.revision}. Run npm run check:embedding-model -- --save once the new model is proven.`);
  }
  const cosines = await checkCosines(embed, saved.texts);
  const wrong = saved.texts.filter((_, at) => !(cosines[at] >= MIN_COSINE));
  if (wrong.length > 0) {
    throw new Error(`The embedding model gives wrong vectors (cosine under ${MIN_COSINE}) for: ${wrong.map(({ role, text }) => `${role} "${text.slice(0, 40)}"`).join(', ')}`);
  }
  console.log(`Embedding model: ${cosines.length} texts match, lowest cosine ${Math.min(...cosines).toFixed(4)}`);
}

/** The size of each file in an upload, by its path. */
async function uploadedSizes(repo: string, revision: string): Promise<Map<string, number>> {
  const response = await fetch(`https://huggingface.co/api/models/${repo}/tree/${revision}?recursive=true`);
  if (!response.ok) throw new Error(`The file list of ${repo} answered ${response.status}.`);
  return new Map(((await response.json()) as { path: string; size: number }[]).map(({ path, size }) => [path, size]));
}

/** Throws when the voice model's pin lists a file or a size that the upload does not have. */
export async function checkVoiceModelFiles(): Promise<void> {
  const uploaded = await uploadedSizes(KOKORO_MODEL_ID, KOKORO_MODEL_REVISION);
  const wrong = KOKORO_MODEL_FILES.filter(({ path, size }) => uploaded.get(path) !== size);
  if (wrong.length > 0) {
    throw new Error(`src/lib/tts/kokoroModelPin.json does not match the upload: ${wrong.map(({ path, size }) => `${path} has ${size} bytes, and the upload has ${uploaded.get(path) ?? 'no such file'}`).join('; ')}.`);
  }
  console.log(`Voice model: ${KOKORO_MODEL_FILES.length} files, ${KOKORO_MODEL_BYTES} bytes match the upload`);
}

/** Throws when the size Settings shows is not the size of the uploaded files. */
export async function checkModelSize(): Promise<void> {
  const uploaded = await uploadedSizes(EMBEDDING_MODEL_ID, EMBEDDING_MODEL_REVISION);
  const bytes = EMBEDDING_MODEL_FILES.reduce((sum, file) => sum + (uploaded.get(file) ?? NaN), 0);
  if (bytes !== EMBEDDING_MODEL_BYTES) throw new Error(`src/lib/embeddingModelPin.json has ${EMBEDDING_MODEL_BYTES} bytes, and the upload has ${bytes}.`);
  console.log(`Embedding model: ${bytes} bytes match the upload`);
}

/** Writes the vectors of the saved texts again, from this run. */
export async function saveCheck(embed: Embedder['embed']): Promise<void> {
  const texts: SavedCheck['texts'] = [];
  for (const { role, text } of savedCheck().texts) texts.push({ role, text, vector: encodeVector((await embed([text], role))[0]) });
  writeFileSync(FILE, `${JSON.stringify({ model: EMBEDDING_MODEL_ID, revision: EMBEDDING_MODEL_REVISION, texts }, null, 2)}\n`);
}
