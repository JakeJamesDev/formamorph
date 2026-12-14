import { describe, expect, it } from 'vitest';
import {
  activeEmbeddingModelUses, EMBEDDING_MODEL_USES, embeddingModelNeeds, type EmbeddingModelNeeds, type EmbeddingModelSettings,
} from './embeddingModelNeeds';

/** Settings that give the model every use there is. */
const EVERY_USE: EmbeddingModelSettings = {
  memoryDigests: true, limitMemories: true, memoryLimit: 20, memoryPriority: 0.5, sceneRecall: true, semanticLore: true,
  thinkingMode: 'staged', characterDiaries: true, limitDiaryEntries: true, diaryEntryLimit: 10, diaryPriority: 0.5,
};
const needs = embeddingModelNeeds(EVERY_USE);
const names = Object.keys(needs) as (keyof EmbeddingModelNeeds)[];

describe('a use of the embedding model', () => {
  it('is on in the settings of this test, whichever it is', () => {
    expect(Object.values(needs)).not.toContain(false);
  });

  it.each(names)('%s has a name, and its way to turn off ends it and no other', (name) => {
    const use = EMBEDDING_MODEL_USES[name];
    expect(use.name()).toMatch(/^[A-Z]/);
    const after = embeddingModelNeeds({ ...EVERY_USE, ...use.off });
    expect(after).toEqual({ ...needs, [name]: false });
  });

  it('is named only while it is on', () => {
    expect(activeEmbeddingModelUses(EVERY_USE).map((use) => use.name())).toEqual(['Memory Priority', 'Scene Recall', 'Semantic Lore', 'Diary Priority']);
    // Memory Summaries off ends both memory uses, whatever their own settings say.
    expect(activeEmbeddingModelUses({ ...EVERY_USE, memoryDigests: false, semanticLore: false }).map((use) => use.name())).toEqual(['Diary Priority']);
  });

  it('turns off without a limit too', () => {
    const unlimited = { ...EVERY_USE, limitMemories: false };
    expect(embeddingModelNeeds(unlimited).memoryPriority).toBe(true);
    expect(embeddingModelNeeds({ ...unlimited, ...EMBEDDING_MODEL_USES.memoryPriority.off }).memoryPriority).toBe(false);
  });
});
