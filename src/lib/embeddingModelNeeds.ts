import type { EmbeddingModelRow } from './embeddingModelState';

/** The stored settings that decide what the embedding model is for. */
export interface EmbeddingModelSettings {
  memoryDigests: boolean;
  semanticMemory: boolean;
  sceneRecall: boolean;
  semanticLore: boolean;
  characterDiaries: boolean;
  limitNewestDiaryEntries: boolean;
  relevantDiaryEntries: number;
}

/** What the settings use the embedding model for. A use counts only while its setting has an effect. */
export interface EmbeddingModelNeeds {
  memories: boolean;
  sceneRecall: boolean;
  diaries: boolean;
  relevantEntries: boolean;
  lore: boolean;
}

/** The one answer to "does an active setting need the model". The indexer, the model's release and the Settings rows read it. */
export function embeddingModelNeeds(settings: EmbeddingModelSettings): EmbeddingModelNeeds {
  const memories = settings.semanticMemory && settings.memoryDigests;
  const diaries = settings.semanticMemory && settings.characterDiaries;
  return {
    memories,
    sceneRecall: settings.memoryDigests && settings.sceneRecall,
    diaries,
    relevantEntries: diaries && settings.limitNewestDiaryEntries && settings.relevantDiaryEntries > 0,
    lore: settings.semanticLore,
  };
}

/** Which Settings rows have a use for the model. A row with none shows no download. */
export const rowsNeedingModel = (needs: EmbeddingModelNeeds): Record<EmbeddingModelRow, boolean> => ({
  memorySummaries: needs.memories || needs.sceneRecall,
  semanticMemory: needs.memories || needs.diaries,
  sceneRecall: needs.sceneRecall,
  semanticLore: needs.lore,
  characterDiaries: needs.diaries,
  relevantEntries: needs.relevantEntries,
});

export const needsEmbeddingModel = (needs: EmbeddingModelNeeds): boolean => Object.values(needs).some(Boolean);

/** Whether a change of settings gives the model a use it did not have. */
export const addsEmbeddingModelNeed = (before: EmbeddingModelNeeds, after: EmbeddingModelNeeds): boolean =>
  (Object.keys(after) as (keyof EmbeddingModelNeeds)[]).some((need) => after[need] && !before[need]);
