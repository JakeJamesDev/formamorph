import { useEffect } from 'react';
import { loadEmbeddingModel, openCachedEmbeddingModel, releaseEmbeddingModel, useEmbeddingModelReady } from '@/lib/embeddingWorkerClient';

/** Holds the embedding model for the recall Tool while `searches`: opened once from the browser cache, or loaded by
 *  someone else at any time. Never downloads. */
export function useRecallModel(searches: boolean): void {
  const ready = useEmbeddingModelReady();
  useEffect(() => {
    if (!searches) return;
    const stop = new AbortController();
    openCachedEmbeddingModel('recall', stop.signal).catch(() => {}); // recall then matches by words
    return () => {
      stop.abort();
      void releaseEmbeddingModel('recall');
    };
  }, [searches]);
  useEffect(() => {
    if (searches && ready) void loadEmbeddingModel('recall'); // holds a model that someone else loaded
  }, [searches, ready]);
}
