/**
 * The section vectors of the semantic help source: one embedding per guide section, built with
 * `npm run build:help-vectors` into `sectionVectors.json`. Each vector holds the hash of the text it came
 * from, so a section the docs changed since drops out until the next build.
 */
import { contentHash } from '@/lib/contentHash';
import type { DocSection, DocsIndex } from '@/lib/docs/docsIndex';
import type { Embedder } from '@/lib/embedder';
import { EMBEDDING_MODEL_ID } from '@/lib/memoryRelevance';
import { guideSections } from './guideSections';

export interface SectionVectorsFile {
  /** The embedding model every vector comes from. */
  model: string;
  /** The values in one vector. */
  dims: number;
  sections: {
    id: string;
    /** The hash of the section text the vector was built from. */
    hash: string;
    /** The vector as base64 of one signed byte per value, scaled so its largest value fills the byte. */
    vector: string;
  }[];
}

/** A guide section with the text it is embedded as: its heading line, then its markdown. */
export interface SectionText {
  section: DocSection;
  text: string;
  hash: string;
}

/** The text of every guide section as the embedder reads it. The model reads the start of a long text. */
export function sectionTexts(index: DocsIndex): SectionText[] {
  return guideSections(index).map(({ section, line }) => {
    const text = `${line}\n\n${section.markdown}`;
    return { section, text, hash: contentHash(text) };
  });
}

/** The sections one model call embeds. A text's vector moves a little with its batch, so this stays fixed. */
export const SECTION_BATCH = 16;

/** One vector per section text, in order. */
export async function embedSections(embed: Embedder['embed'], texts: readonly SectionText[]): Promise<Float32Array[]> {
  const vectors: Float32Array[] = [];
  for (let at = 0; at < texts.length; at += SECTION_BATCH) {
    vectors.push(...await embed(texts.slice(at, at + SECTION_BATCH).map(({ text }) => text), 'document'));
  }
  return vectors;
}

export function encodeVector(vector: Float32Array): string {
  const scale = 127 / (Math.max(...vector.map(Math.abs)) || 1);
  const bytes = Uint8Array.from(vector, (value) => Math.round(value * scale));
  return btoa(String.fromCharCode(...bytes));
}

/** The vector, normalized again, so its scale needs no place in the file. */
export function decodeVector(base64: string): Float32Array {
  const bytes = Int8Array.from(atob(base64), (char) => char.charCodeAt(0));
  const length = Math.hypot(...bytes) || 1;
  return Float32Array.from(bytes, (value) => value / length);
}

export interface SectionEntry {
  id: string;
  section: DocSection;
  vector: Float32Array;
}

/**
 * The sections the file holds a current vector for. None when the file is from another model. A section
 * whose text changed since the build, or that the file does not hold, is left out.
 */
export function sectionEntries(index: DocsIndex, file: SectionVectorsFile): SectionEntry[] {
  if (file.model !== EMBEDDING_MODEL_ID) return [];
  const held = new Map(file.sections.map((entry) => [entry.id, entry]));
  return sectionTexts(index).flatMap(({ section, hash }) => {
    const entry = held.get(section.id);
    return entry?.hash === hash ? [{ id: section.id, section, vector: decodeVector(entry.vector) }] : [];
  });
}
