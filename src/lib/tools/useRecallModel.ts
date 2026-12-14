import { useEffect } from 'react';
import { openCachedEmbeddingModel, releaseEmbeddingModel, useHoldLoadedModel } from '@/lib/embeddingWorkerClient';

/** Holds the embedding model for the recall Tool while `searches`: opened once from the browser cache, or loaded by
 *  someone else at any time. Never downloads. */
export function useRecallModel(searches: boolean): void {
  useHoldLoadedModel('recall', searches);
  useEffect(() => {
    if (!searches) return;
    const stop = new AbortController();
    openCachedEmbeddingModel('recall', stop.signal).catch(() => {}); // recall then matches by words
    return () => {
      stop.abort();
      void releaseEmbeddingModel('recall');
    };
  }, [searches]);
}
