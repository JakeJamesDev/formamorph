import { describe, expect, it, vi } from 'vitest';
import { createDocsIndex, SECTION_CHAR_LIMIT } from '@/lib/docs/docsIndex';
import { EMBEDDING_MODEL_ID } from '@/lib/memoryRelevance';
import { UNKNOWN_REASONING_CAPABILITY, type ReasoningCapability } from '@/lib/reasoningEffort';
import { sseReply, sseResponse, textSnapshot, textTarget } from '@/test/aiTextFixtures';
import { pastPicks } from '@/test/helpFixtures';
import { createGuide } from './guide';
import { buildHelpPack, HELP_PACK_RELEASES, helpPackJson, type HelpPackInput } from './helpPack';
import { askHelp } from './helpSession';
import { helpSettingsOf, type HelpSettingsChange } from './helpSettings';
import { encodeVector, sectionTexts, type SectionVectorsFile } from './sectionVectors';
import { wikiTarget } from './wikiTarget';

// "The Long List" is over the size limit with no sub-heading, so it splits into parts.
const filler = Array.from({ length: Math.ceil((SECTION_CHAR_LIMIT * 2) / 30) }, (_, i) => `- **Entry ${i}:** a tile moves.`);
const PAGES = {
  Stats: '# 📊 Stats\n\nStats are numbers.\n\n## Setup\n\nOpen the **Stats** tab.\n\n## Setup\n\nSelect **Add Stat**.\n',
  Tiles: ['# 🧱 Tiles', '', 'Tiles move.', '', '## The Long List', '', ...filler, ''].join('\n'),
};
const SIDEBAR = '- [Stats](Stats)\n- [Tiles](Tiles)\n';
const index = createDocsIndex({ pages: PAGES, sidebar: SIDEBAR });

/** A vectors file with a current vector for every section of `of`, along (3, 4). */
const vectorsOf = (of = index): SectionVectorsFile => ({
  model: EMBEDDING_MODEL_ID,
  dims: 2,
  sections: sectionTexts(of).map(({ section, hash }) => ({ id: section.id, hash, vector: encodeVector(Float32Array.of(3, 4)) })),
});

const release = (version: string) =>
  [`<details>`, `<summary><strong>✅ ${version} — Released 2026-09-30</strong> — Tagline ${version} (click to expand)</summary>`, '', `- Work in ${version}.`, '', '</details>', '', '---', ''].join('\n');
const VERSIONS = ['3.2.1', '3.2.0', '3.1.3', '3.1.2', '3.1.1', '3.1.0', '3.0.4', '3.0.3', '3.0.2', '3.0.1', '3.0.0', '2.9.0'];
const CHANGELOG = ['# 📝 Changelog', '', '## 🚧 In Progress', '', '- Unreleased work.', '', '---', '', ...VERSIONS.map(release)].join('\n');

const input = (over: Partial<HelpPackInput> = {}): HelpPackInput => ({ index, vectors: vectorsOf(), changelog: CHANGELOG, appVersion: '3.2.1', ...over });

/** The system prompt of the answer request the app sends for one question with these settings. */
async function sentSystemPrompt(settings: HelpSettingsChange, tools: boolean): Promise<string> {
  const reasoning: ReasoningCapability = { ...UNKNOWN_REASONING_CAPABILITY, tools, sources: { tools: 'native' } };
  const answers = vi.fn(async (_url: string, _init: RequestInit) => sseResponse(sseReply('Open the **Stats** tab.')));
  const events = askHelp({ question: 'How do I set up stats?', settings: helpSettingsOf(settings), snapshot: textSnapshot(textTarget({ reasoning })), index, fetchImpl: pastPicks(answers) });
  for await (const _ of events) { /* drain */ }
  const body = JSON.parse(answers.mock.calls[0][1].body as string) as { messages: { role: string; content: string }[] };
  return body.messages.find((message) => message.role === 'system')!.content;
}

describe('the help pack', () => {
  it('carries the answer prompt the app sends for the default mascot', async () => {
    expect(buildHelpPack(input()).systemPrompts.answer).toBe(await sentSystemPrompt({}, false));
  });

  it('carries the lookup prompt the app sends for the default mascot', async () => {
    expect(buildHelpPack(input()).systemPrompts.lookup).toBe(await sentSystemPrompt({ lookup: true }, true));
  });

  it('names the mascot and her default voice in both prompts', () => {
    for (const prompt of Object.values(buildHelpPack(input()).systemPrompts)) {
      expect(prompt).toContain('You are Morphie. Speak in this voice: Playful and cheerful');
    }
  });

  it('gives each section the wiki URL the app opens for it, repeated and split headings included', () => {
    const guide = createGuide(index);
    const { sections } = buildHelpPack(input());
    expect(sections.map((section) => section.id)).toEqual(sectionTexts(index).map(({ section }) => section.id));
    for (const section of sections) expect(section.wikiUrl).toBe(wikiTarget(guide.section(section.id)).url);
    const urlOf = (id: string) => sections.find((section) => section.id === id)?.wikiUrl;
    expect(urlOf('Stats#setup')).toBe('https://github.com/JakeJamesDev/formamorph/wiki/Stats#user-content-setup');
    expect(urlOf('Stats#setup-1')).toBe('https://github.com/JakeJamesDev/formamorph/wiki/Stats#user-content-setup-1');
    const parts = sections.filter((section) => section.heading === 'The Long List');
    expect(parts.length).toBeGreaterThan(2);
    for (const part of parts) expect(part.wikiUrl).toBe('https://github.com/JakeJamesDev/formamorph/wiki/Tiles#user-content-the-long-list');
  });

  it('gives each section its id, page, heading, label, trail, text and vector', () => {
    const second = buildHelpPack(input()).sections.find((section) => section.id === 'Tiles#the-long-list-part-2')!;
    const source = index.get(['Tiles#the-long-list-part-2'])[0];
    const { vector, ...rest } = second;
    expect(rest).toEqual({
      id: 'Tiles#the-long-list-part-2',
      page: 'Tiles',
      heading: 'The Long List',
      label: 'The Long List (Part 2)',
      trail: source.trail,
      text: source.markdown,
      wikiUrl: 'https://github.com/JakeJamesDev/formamorph/wiki/Tiles#user-content-the-long-list',
    });
    // The server reads little-endian float32, normalized.
    const bytes = Buffer.from(vector, 'base64');
    expect(bytes).toHaveLength(8);
    expect(bytes.readFloatLE(0)).toBeCloseTo(0.6, 2);
    expect(bytes.readFloatLE(4)).toBeCloseTo(0.8, 2);
  });

  it('refuses a section with no vector for its current text', () => {
    const vectors = vectorsOf();
    const stale = { ...vectors, sections: vectors.sections.map((entry) => (entry.id === 'Stats#setup-1' ? { ...entry, hash: 'old' } : entry)) };
    expect(() => buildHelpPack(input({ vectors: stale }))).toThrow(/1 sections: Stats#setup-1$/);
    const short = { ...vectors, sections: vectors.sections.filter((entry) => entry.id !== 'Stats#setup') };
    expect(() => buildHelpPack(input({ vectors: short }))).toThrow(/Stats#setup$/);
  });

  it('refuses vectors from another model', () => {
    expect(() => buildHelpPack(input({ vectors: { ...vectorsOf(), model: 'other/model' } }))).toThrow(/other\/model/);
  });

  it('holds the newest released versions across every series, newest first', () => {
    const { changelog } = buildHelpPack(input());
    expect(changelog.map((entry) => entry.version)).toEqual(VERSIONS.slice(0, HELP_PACK_RELEASES));
    expect(changelog[0]).toEqual({ version: '3.2.1', tagline: 'Tagline 3.2.1', markdown: '- Work in 3.2.1.' });
  });

  it('carries the format version the server reads, the app version and the vector model', () => {
    expect(buildHelpPack(input())).toMatchObject({ formatVersion: 1, appVersion: '3.2.1', model: EMBEDDING_MODEL_ID, dims: 2 });
  });

  it('writes JSON that reads back as the pack', () => {
    const pack = buildHelpPack(input());
    expect(JSON.parse(helpPackJson(pack))).toEqual(pack);
  });
});
