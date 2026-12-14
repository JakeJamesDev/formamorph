/**
 * The embedding model's download as every screen sees it. Only the embedding client publishes it. The help
 * window shows it for its own switch, and Settings shows it in the rows that the player used.
 */
import { useSyncExternalStore } from 'react';

/** Aggregate model-download progress across files; `total` grows as files announce sizes. */
export interface EmbeddingLoadProgress {
  loaded: number;
  total: number;
}

/** A row in Settings that can start the model's download. */
export type EmbeddingModelRow = 'memorySummaries' | 'limitMemories' | 'memoryPriority' | 'sceneRecall' | 'semanticLore' | 'characterDiaries' | 'limitDiaryEntries' | 'diaryPriority';

export interface EmbeddingModelState {
  /** The model is loaded and takes texts. */
  ready: boolean;
  /** The model is downloading. False while it opens from the browser cache. */
  downloading: boolean;
  progress: EmbeddingLoadProgress | null;
  /** The message of the last failed try, until the next try starts. */
  error: string | null;
  /** The Settings rows that show this download or its error. Empty for one that no row started or joined. */
  rows: readonly EmbeddingModelRow[];
}

/** No model, no download and no failure. */
export const IDLE_EMBEDDING_MODEL: EmbeddingModelState = { ready: false, downloading: false, progress: null, error: null, rows: [] };

let current = IDLE_EMBEDDING_MODEL;
const listeners = new Set<() => void>();

export const embeddingModelState = (): EmbeddingModelState => current;

export function publishEmbeddingModelState(next: EmbeddingModelState) {
  current = next;
  listeners.forEach((listener) => listener());
}

export function subscribeEmbeddingModelState(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => { listeners.delete(onChange); };
}

export function useEmbeddingModelState(): EmbeddingModelState {
  return useSyncExternalStore(subscribeEmbeddingModelState, embeddingModelState);
}
