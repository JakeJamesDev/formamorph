// Checks the app's embedding module against the real model, and each model pin against its upload.
// Run with `npm run check:embedding-model`.
// The first run downloads the model (about 23 MB) into the transformers.js cache.
// --measure prints how far the correct runs and the two faults sit from the saved vectors.
// --save writes the saved vectors again, for a new model.
import { pipeline } from '@huggingface/transformers';
import { loadEmbedder, type Embedder } from '@/lib/embedder';
import { EMBEDDING_MODEL_REVISION } from '@/lib/embeddingModelFiles';
import { cosineSimilarity, EMBEDDING_MODEL_ID } from '@/lib/memoryRelevance';
import { decodeVector } from '@/lib/formaquestion/sectionVectors';
import { checkCosines, checkEmbeddingModel, checkModelSize, checkVoiceModelFiles, saveCheck, savedCheck } from './embeddingModelCheck';

const { embed } = await loadEmbedder();
if (process.argv.includes('--save')) await saveCheck(embed);

if (process.argv.includes('--measure')) {
  const { texts } = savedCheck();
  const show = (name: string, cosines: number[]) =>
    console.log(`${name.padEnd(34)} lowest ${Math.min(...cosines).toFixed(4)}  highest ${Math.max(...cosines).toFixed(4)}`);
  show('correct, one at a time', await checkCosines(embed));

  const batched: number[] = [];
  for (const role of ['query', 'document'] as const) {
    const own = texts.filter((entry) => entry.role === role);
    const vectors = await embed(own.map(({ text }) => text), role);
    batched.push(...own.map(({ vector }, at) => cosineSimilarity(vectors[at], decodeVector(vector))));
  }
  show('correct, each role as one batch', batched);

  const queries = texts.filter(({ role }) => role === 'query');
  show('fault: no prefix on the queries', await checkCosines((list) => embed(list, 'document'), queries));

  const extractor = await pipeline('feature-extraction', EMBEDDING_MODEL_ID, { dtype: 'q8', revision: EMBEDDING_MODEL_REVISION });
  let size = 0;
  const tokenMean: Embedder['embed'] = async (list) => {
    const output = await extractor(list, { pooling: 'mean', normalize: true });
    size = output.dims[1];
    return [output.data.slice() as Float32Array];
  };
  show('fault: the mean of the tokens', await checkCosines(tokenMean));
  console.log(`The mean of the tokens has ${size} numbers, and a vector of another length scores 0.`);
}

await checkVoiceModelFiles();
await checkModelSize();
await checkEmbeddingModel(embed);
