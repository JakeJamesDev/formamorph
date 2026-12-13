import { describe, expect, it, vi } from 'vitest';
import { bundledDocsIndex } from '@/lib/docs/bundledDocsIndex';
import { createDocsIndex } from '@/lib/docs/docsIndex';
import type { Embedder } from '@/lib/embedder';
import { cosineSimilarity, EMBEDDING_MODEL_ID } from '@/lib/memoryRelevance';
import shipped from './sectionVectors.json';
import { decodeVector, embedSections, encodeVector, sectionEntries, sectionTexts, type SectionVectorsFile } from './sectionVectors';

describe('the section vectors that ship', () => {
  it('come from the model the app embeds a question with', () => {
    expect(shipped.model).toBe(EMBEDDING_MODEL_ID);
  });

  it('hold one whole vector for each entry, for sections of the guide', () => {
    expect(shipped.sections.length).toBeGreaterThan(0);
    for (const entry of shipped.sections) expect(decodeVector(entry.vector)).toHaveLength(shipped.dims);
    // Drift is allowed: a section the docs changed since the build has no entry here.
    expect(sectionEntries(bundledDocsIndex(), shipped).length).toBeGreaterThan(0);
  });
});

describe('a vector as text', () => {
  const vector = Float32Array.from({ length: 1024 }, (_, at) => Math.sin(at * at) * (at % 7) * 0.01);
  const length = Math.hypot(...vector);

  it('comes back normalized, along the same line', () => {
    const back = decodeVector(encodeVector(vector));
    expect(Math.hypot(...back)).toBeCloseTo(1, 6);
    expect(cosineSimilarity(back, vector.map((value) => value / length))).toBeGreaterThan(0.9999);
  });

  it('takes one byte for each value, whatever the scale of the vector', () => {
    expect(atob(encodeVector(vector))).toHaveLength(1024);
    expect(encodeVector(vector.map((value) => value * 0.5))).toBe(encodeVector(vector));
  });

  it('keeps the sign and the size of each value', () => {
    expect([...decodeVector(encodeVector(Float32Array.of(0.6, -0.8)))].map((value) => Number(value.toFixed(2)))).toEqual([0.6, -0.8]);
  });

  it('reads an empty vector as zeros, not as no numbers', () => {
    expect([...decodeVector(encodeVector(new Float32Array(2)))]).toEqual([0, 0]);
  });
});

describe('sectionTexts', () => {
  const index = createDocsIndex({
    pages: { Library: '# 📚 Library\n\nYour tiles.\n\n## How to Make a Group\n\n1. Select **New Group**.\n', Changelog: '# Changelog\n\n## 3.1.0\n\n- A thing.\n' },
  });

  it('gives each guide section its heading line, then its text, and leaves the changelog out', () => {
    expect(sectionTexts(index).map(({ section, text }) => [section.id, text])).toEqual([
      ['Library#-library', 'Library\n\n# 📚 Library\n\nYour tiles.'],
      ['Library#how-to-make-a-group', 'Library › How to Make a Group\n\n## How to Make a Group\n\n1. Select **New Group**.'],
    ]);
  });
});

describe('embedSections', () => {
  it('embeds every section as a document, sixteen a call, and gives the vectors in section order', async () => {
    const markdown = Array.from({ length: 18 }, (_, at) => `## Part ${at}\n\nText ${at}.`).join('\n\n');
    const texts = sectionTexts(createDocsIndex({ pages: { Library: `# Library\n\n${markdown}\n` } }));
    const at = new Map(texts.map(({ text }, i) => [text, i]));
    const embed = vi.fn<Embedder['embed']>(async (batch) => batch.map((text) => Float32Array.of(at.get(text)!)));

    const vectors = await embedSections(embed, texts);

    expect(vectors.map(([value]) => value)).toEqual(texts.map((_, i) => i));
    expect(embed.mock.calls.map(([batch, role]) => [batch.length, role])).toEqual([[16, 'document'], [texts.length - 16, 'document']]);
  });
});

describe('sectionEntries', () => {
  const pages = { Library: '# Library\n\nYour tiles.\n\n## Groups\n\nA group holds tiles.\n' };
  const index = createDocsIndex({ pages });
  const fileOf = (source: ReturnType<typeof createDocsIndex>, model = EMBEDDING_MODEL_ID): SectionVectorsFile => ({
    model, dims: 2, sections: sectionTexts(source).map(({ section, hash }, at) => ({ id: section.id, hash, vector: encodeVector(Float32Array.of(at, 1 - at)) })),
  });

  it('gives each section the vector the file holds for it', () => {
    const entries = sectionEntries(index, fileOf(index));
    expect(entries.map((entry) => [entry.id, [...entry.vector]])).toEqual([['Library#library', [0, 1]], ['Library#groups', [1, 0]]]);
  });

  it('leaves out a section whose text changed since the file was built, and keeps the others', () => {
    const edited = createDocsIndex({ pages: { Library: pages.Library.replace('holds tiles', 'holds worlds') } });
    expect(sectionEntries(edited, fileOf(index)).map((entry) => entry.id)).toEqual(['Library#library']);
  });

  it('leaves out a section the file does not hold', () => {
    const grown = createDocsIndex({ pages: { Library: `${pages.Library}\n## Tiles\n\nA tile is a world.\n` } });
    expect(sectionEntries(grown, fileOf(index)).map((entry) => entry.id)).not.toContain('Library#tiles');
  });

  it('gives no section from a file of another model', () => {
    expect(sectionEntries(index, fileOf(index, 'other/model'))).toEqual([]);
  });
});
