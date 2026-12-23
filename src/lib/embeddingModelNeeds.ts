import type { ThinkingMode } from '@/contexts/SettingsContext';
import { i18n } from '@/i18n/instance';
import type { EmbeddingModelRow } from './embeddingModelState';
import { splitLimit } from './entrySplit';

/** The stored settings that decide what the embedding model is for. */
export interface EmbeddingModelSettings {
  memoryDigests: boolean;
  limitMemories: boolean;
  memoryLimit: number;
  memoryPriority: number;
  sceneRecall: boolean;
  semanticLore: boolean;
  thinkingMode: ThinkingMode;
  characterDiaries: boolean;
  limitDiaryEntries: boolean;
  diaryEntryLimit: number;
  diaryPriority: number;
}

/** What the settings use the embedding model for. A use counts only while its setting has an effect. */
export interface EmbeddingModelNeeds {
  memoryPriority: boolean;
  sceneRecall: boolean;
  diaryPriority: boolean;
  lore: boolean;
}

/** The one answer to "does an active setting need the model". The indexer, the model's release and the Settings rows read it. */
export function embeddingModelNeeds(settings: EmbeddingModelSettings): EmbeddingModelNeeds {
  return {
    memoryPriority: settings.memoryDigests && (settings.limitMemories
      ? splitLimit('memories', settings.memoryLimit, settings.memoryPriority).relevant > 0
      : settings.memoryPriority > 0),
    sceneRecall: settings.memoryDigests && settings.sceneRecall,
    // Only the Staged character pass reads a diary.
    diaryPriority: settings.thinkingMode === 'staged' && settings.characterDiaries && settings.limitDiaryEntries
      && splitLimit('diaryEntries', settings.diaryEntryLimit, settings.diaryPriority).relevant > 0,
    lore: settings.semanticLore,
  };
}

/** Values for the settings that use the model. */
export type EmbeddingModelUseValues = Partial<Pick<EmbeddingModelSettings, 'memoryPriority' | 'sceneRecall' | 'semanticLore' | 'diaryPriority'>>;

/** One use of the model, for the download that all of them share. */
export interface EmbeddingModelUse {
  /** The name the player sees in Settings. */
  name: () => string;
  /** What ends this use and no other. */
  off: EmbeddingModelUseValues;
}

/** Every use, in the order of the Settings page. At 0, a priority sends only the newest. */
export const EMBEDDING_MODEL_USES: Record<keyof EmbeddingModelNeeds, EmbeddingModelUse> = {
  memoryPriority: { name: () => i18n.t(($) => $.game.settingsCopy.copy.memoryPriority.label), off: { memoryPriority: 0 } },
  sceneRecall: { name: () => i18n.t(($) => $.game.settingsCopy.copy.sceneRecall.label), off: { sceneRecall: false } },
  lore: { name: () => i18n.t(($) => $.game.settingsCopy.copy.semanticLore.label), off: { semanticLore: false } },
  diaryPriority: { name: () => i18n.t(($) => $.game.settingsCopy.copy.diaryPriority.label), off: { diaryPriority: 0 } },
};

export function activeEmbeddingModelUses(settings: EmbeddingModelSettings): EmbeddingModelUse[] {
  const needs = embeddingModelNeeds(settings);
  return (Object.keys(EMBEDDING_MODEL_USES) as (keyof EmbeddingModelNeeds)[]).filter((need) => needs[need]).map((need) => EMBEDDING_MODEL_USES[need]);
}

/** Which Settings rows have a use for the model. A row with none shows no download. */
export const rowsNeedingModel = (needs: EmbeddingModelNeeds): Record<EmbeddingModelRow, boolean> => ({
  memorySummaries: needs.memoryPriority || needs.sceneRecall,
  limitMemories: needs.memoryPriority,
  memoryPriority: needs.memoryPriority,
  sceneRecall: needs.sceneRecall,
  semanticLore: needs.lore,
  characterDiaries: needs.diaryPriority,
  limitDiaryEntries: needs.diaryPriority,
  diaryPriority: needs.diaryPriority,
});

export const needsEmbeddingModel = (needs: EmbeddingModelNeeds): boolean => Object.values(needs).some(Boolean);

/** Whether a change of settings gives the model a use it did not have. */
export const addsEmbeddingModelNeed = (before: EmbeddingModelNeeds, after: EmbeddingModelNeeds): boolean =>
  (Object.keys(after) as (keyof EmbeddingModelNeeds)[]).some((need) => after[need] && !before[need]);
