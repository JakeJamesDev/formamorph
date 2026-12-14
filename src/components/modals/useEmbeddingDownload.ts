import { useEffect, useState } from 'react';
import { isEmbeddingModelCached } from '@/lib/embeddingModelFiles';
import { useEmbeddingModelState, type EmbeddingModelState } from '@/lib/embeddingModelState';
import { embeddingModelControls, type EmbeddingModelControls } from '@/lib/embeddingModelUse';

/** The embedding model as the rows of Settings show it, and their hold on it. */
export interface EmbeddingDownload extends EmbeddingModelState, EmbeddingModelControls {
  /** The model is not on the device. False until that is known. */
  missing: boolean;
}

/** Reads the browser cache again whenever a download ends or the files go, whoever did it. */
function useModelMissing(state: EmbeddingModelState): boolean {
  const { ready, downloading } = state;
  const [cached, setCached] = useState(true);
  useEffect(() => {
    if (downloading) return;
    let live = true;
    void isEmbeddingModelCached().then((found) => { if (live) setCached(found); });
    return () => { live = false; };
  }, [state, downloading]);
  return downloading || (!ready && !cached);
}

/** The shared download state, and the rows' own start and dispose. */
export function useEmbeddingDownload(): EmbeddingDownload {
  const state = useEmbeddingModelState();
  return { ...state, missing: useModelMissing(state), ...embeddingModelControls };
}
