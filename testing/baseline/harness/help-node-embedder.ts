// The semantic help source's embedder for a probe in Node: the app's model and weights, with section vectors
// built in memory from the docs as they are now, as `npm run build:help-vectors` would write them.
import type { DocsIndex } from '@/lib/docs/docsIndex';
import type { Embedder } from '@/lib/embedder';
import type { HelpEmbedder } from '@/lib/formaquestion/helpSemantic';
import { embedSections, encodeVector, SECTION_BATCH, sectionEntries, sectionTexts, type SectionVectorsFile } from '@/lib/formaquestion/sectionVectors';
import shippedVectors from '@/lib/formaquestion/sectionVectors.json';
import { EMBEDDING_MODEL_ID } from '@/lib/memoryRelevance';

export interface NodeEmbedder {
  embedder: HelpEmbedder;
  /** The guide sections the shipped vectors file holds no current vector for. */
  stale: string[];
}

/** The app's embedding model, over any number of texts. */
export async function nodeTextEmbedder(): Promise<Embedder['embed']> {
  const { loadEmbedder } = await import('@/lib/embedder');
  const { embed } = await loadEmbedder();
  // One model run at a time: the probe's parallel questions share one session.
  let queue: Promise<unknown> = Promise.resolve();
  return (texts, role) => {
    const run = queue.then(async () => {
      const vectors: Float32Array[] = [];
      for (let at = 0; at < texts.length; at += SECTION_BATCH) vectors.push(...await embed(texts.slice(at, at + SECTION_BATCH), role));
      return vectors;
    });
    queue = run.catch(() => undefined);
    return run;
  };
}

export async function nodeEmbedder(index: DocsIndex): Promise<NodeEmbedder> {
  const embed = await nodeTextEmbedder();
  const texts = sectionTexts(index);
  const vectors = await embedSections(embed, texts);
  const file: SectionVectorsFile = {
    model: EMBEDDING_MODEL_ID,
    dims: vectors[0]?.length ?? 0,
    sections: texts.map(({ section, hash }, at) => ({ id: section.id, hash, vector: encodeVector(vectors[at]) })),
  };
  const current = new Set(sectionEntries(index, shippedVectors as SectionVectorsFile).map((entry) => entry.id));
  return {
    embedder: { open: async () => true, embed, vectors: async () => file },
    stale: texts.map(({ section }) => section.id).filter((id) => !current.has(id)),
  };
}
