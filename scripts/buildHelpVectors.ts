// Writes src/lib/formaquestion/sectionVectors.json: one embedding per guide section, for the semantic help
// source. A section whose text did not change keeps its vector. Run with `npm run build:help-vectors`.
// It checks the embedding model first, on every run, and writes nothing when the check fails.
// The first run downloads the model (about 23 MB) into the transformers.js cache.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { bundledDocsIndex } from '@/lib/docs/bundledDocsIndex';
import { embedSections, encodeVector, sectionTexts, type SectionVectorsFile } from '@/lib/formaquestion/sectionVectors';
import { loadEmbedder } from '@/lib/embedder';
import { EMBEDDING_MODEL_ID } from '@/lib/memoryRelevance';
import { checkEmbeddingModel } from './embeddingModelCheck';

const OUT = 'src/lib/formaquestion/sectionVectors.json';

const { embed } = await loadEmbedder();
await checkEmbeddingModel(embed);

const texts = sectionTexts(bundledDocsIndex());
const before: SectionVectorsFile | null = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) as SectionVectorsFile : null;
const kept = new Map((before?.model === EMBEDDING_MODEL_ID ? before.sections : []).map((entry) => [`${entry.id}\n${entry.hash}`, entry.vector]));
const stale = texts.filter(({ section, hash }) => !kept.has(`${section.id}\n${hash}`));

let dims = before?.model === EMBEDDING_MODEL_ID ? before.dims : 0;
if (stale.length > 0) {
  const vectors = await embedSections(embed, stale);
  dims = vectors[0].length;
  stale.forEach(({ section, hash }, at) => kept.set(`${section.id}\n${hash}`, encodeVector(vectors[at])));
}

// One section on each line, so a docs edit changes only the lines of its sections.
const lines = texts.map(({ section, hash }) => JSON.stringify({ id: section.id, hash, vector: kept.get(`${section.id}\n${hash}`) }));
writeFileSync(OUT, `{\n"model": ${JSON.stringify(EMBEDDING_MODEL_ID)},\n"dims": ${dims},\n"sections": [\n${lines.join(',\n')}\n]\n}\n`);
console.log(`${OUT}: ${texts.length} sections, ${stale.length} embedded, ${texts.length - stale.length} kept`);
