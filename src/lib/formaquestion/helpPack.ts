/**
 * The help pack: what the Discord bot reads at a release tag. It holds the default help prompts as the app
 * sends them for the default mascot, the guide sections with their wiki URLs and vectors, and the recent
 * releases. `npm run build:help-pack` writes it to `helpPack.json`; the app never imports that file.
 * The shape for the server side: `docs-internal/specs/discord-help-bot/help-pack.md`.
 */
import { releasedVersions, type ReleasedVersion } from '@/lib/docs/changelogSlice';
import type { DocsIndex } from '@/lib/docs/docsIndex';
import { EMBEDDING_MODEL_ID } from '@/lib/memoryRelevance';
import { helpChipValues, renderHelpPrompt } from './helpChips';
import { DEFAULT_HELP_PROMPTS, helpSystemPrompt } from './helpPrompt';
import { EMPTY_MASCOT_PRESET_STORE } from './mascotPresets';
import { decodeVector, sectionTexts, type SectionVectorsFile } from './sectionVectors';
import { wikiTarget } from './wikiTarget';

/** The pack's format; a change the server cannot read raises it. */
export const HELP_PACK_FORMAT_VERSION = 1;

/** The released versions the pack carries. */
export const HELP_PACK_RELEASES = 10;

/** The help prompts the pack carries. */
export type HelpPackPromptKey = 'answer' | 'lookup';

export interface HelpPackSection {
  /** `<page>#<anchor>`; part N of a split section adds `-part-N`. */
  id: string;
  page: string;
  heading: string;
  /** The heading, plus "(Part N)" for a part of a split section. */
  label: string;
  /** The headings above this one on its page, outermost first. */
  trail: string[];
  /** The section's markdown, heading line included. */
  text: string;
  wikiUrl: string;
  /** Base64 of little-endian float32. */
  vector: string;
}

export interface HelpPack {
  formatVersion: number;
  appVersion: string;
  /** The embedding model every vector comes from. */
  model: string;
  dims: number;
  systemPrompts: Record<HelpPackPromptKey, string>;
  /** Newest first. */
  changelog: ReleasedVersion[];
  sections: HelpPackSection[];
}

export interface HelpPackInput {
  index: DocsIndex;
  vectors: SectionVectorsFile;
  /** The whole changelog page. */
  changelog: string;
  appVersion: string;
}

/** The default mascot's chip values: the mascot on, no custom mascot. */
const DEFAULT_MASCOT = { mascot: true, mascotPresets: EMPTY_MASCOT_PRESET_STORE };

/** A default help prompt as the app's request carries it for the default mascot, in English. */
const defaultSystemPrompt = (key: HelpPackPromptKey): string =>
  helpSystemPrompt('', renderHelpPrompt(DEFAULT_HELP_PROMPTS[key], helpChipValues(key, DEFAULT_MASCOT)));

/** The form the server reads a vector in. */
const float32Base64 = ({ buffer, byteOffset, byteLength }: Float32Array): string =>
  btoa(String.fromCharCode(...new Uint8Array(buffer, byteOffset, byteLength)));

/** The help pack. Throws when a section has no vector for its current text. */
export function buildHelpPack({ index, vectors, changelog, appVersion }: HelpPackInput): HelpPack {
  if (vectors.model !== EMBEDDING_MODEL_ID) throw new Error(`Section vectors come from ${vectors.model}, not ${EMBEDDING_MODEL_ID}.`);
  const held = new Map(vectors.sections.map((entry) => [entry.id, entry]));
  const missing: string[] = [];
  const sections = sectionTexts(index).flatMap(({ section, hash }): HelpPackSection[] => {
    const entry = held.get(section.id);
    if (entry?.hash !== hash) {
      missing.push(section.id);
      return [];
    }
    const { id, page, heading, label, trail, markdown } = section;
    return [{ id, page, heading, label, trail, text: markdown, wikiUrl: wikiTarget(section).url, vector: float32Base64(decodeVector(entry.vector)) }];
  });
  if (missing.length > 0) throw new Error(`No current vector for ${missing.length} sections: ${missing.join(', ')}`);
  return {
    formatVersion: HELP_PACK_FORMAT_VERSION,
    appVersion,
    model: vectors.model,
    dims: vectors.dims,
    systemPrompts: { answer: defaultSystemPrompt('answer'), lookup: defaultSystemPrompt('lookup') },
    changelog: releasedVersions(changelog, HELP_PACK_RELEASES),
    sections,
  };
}

/** The pack as JSON, one section on each line, so a docs edit changes only the lines of its sections. */
export function helpPackJson(pack: HelpPack): string {
  const { sections, ...head } = pack;
  const top = JSON.stringify(head, null, 2).replace(/\n}$/, '');
  // eslint-disable-next-line i18next/no-literal-string -- JSON layout
  return `${top},\n  "sections": [\n${sections.map((section) => `    ${JSON.stringify(section)}`).join(',\n')}\n  ]\n}\n`;
}
