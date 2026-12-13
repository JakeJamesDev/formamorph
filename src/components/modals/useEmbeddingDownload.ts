import { disposeEmbeddingModel, loadEmbeddingModel } from '@/lib/embeddingWorkerClient';
import { useEmbeddingModelState, type EmbeddingModelState } from '@/lib/embeddingModelState';

/** The embedding-model download as the semantic toggles show it, whoever started it. */
export interface EmbeddingDownload extends EmbeddingModelState {
  start: () => void;
  dispose: () => void;
}

/** The shared download state, and the toggles' own start and dispose. A failed download leaves the toggle on. */
export function useEmbeddingDownload(): EmbeddingDownload {
  return {
    ...useEmbeddingModelState(),
    start: () => { loadEmbeddingModel('game').catch(() => {}); }, // the state holds the error
    dispose: () => { void disposeEmbeddingModel('game'); },
  };
}
