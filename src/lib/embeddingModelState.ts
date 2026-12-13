/**
 * The embedding model's download as every screen sees it. Only the embedding client publishes it. Play,
 * Settings and the help window read it, so a download that one of them starts shows in the others.
 */
import { useSyncExternalStore } from 'react';

/** Aggregate model-download progress across files; `total` grows as files announce sizes. */
export interface EmbeddingLoadProgress {
  loaded: number;
  total: number;
}

export interface EmbeddingModelState {
  /** The model is downloading. False while it opens from the browser cache. */
  downloading: boolean;
  progress: EmbeddingLoadProgress | null;
  /** The message of the last failed try, until the next try starts. */
  error: string | null;
}

/** No download and no failure. */
export const IDLE_EMBEDDING_MODEL: EmbeddingModelState = { downloading: false, progress: null, error: null };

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
