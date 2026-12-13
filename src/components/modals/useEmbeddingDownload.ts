import { useEffect, useState } from 'react';
import { disposeEmbeddingModel, leaveEmbeddingModelRow, loadEmbeddingModel } from '@/lib/embeddingWorkerClient';
import { isEmbeddingModelCached } from '@/lib/embeddingModelFiles';
import { useEmbeddingModelState, type EmbeddingModelRow, type EmbeddingModelState } from '@/lib/embeddingModelState';

/** The embedding model as the rows of Settings show it, and their hold on it. */
export interface EmbeddingDownload extends EmbeddingModelState {
  /** The model is not on the device. False until that is known. */
  missing: boolean;
  /** The player used this row, so it shows the load that starts or is in flight. */
  start: (row: EmbeddingModelRow) => void;
  /** The row's setting went off. */
  leave: (row: EmbeddingModelRow) => void;
  /** No setting needs the model any more. */
  dispose: () => void;
}

/** Reads the browser cache again whenever a download ends, whoever started it. */
function useModelMissing({ ready, downloading, error }: EmbeddingModelState): boolean {
  const [cached, setCached] = useState(true);
  useEffect(() => {
    if (downloading) return;
    let live = true;
    void isEmbeddingModelCached().then((found) => { if (live) setCached(found); });
    return () => { live = false; };
  }, [ready, downloading, error]);
  return downloading || (!ready && !cached);
}

/** The shared download state, and the rows' own start and dispose. A failed download leaves the setting on. */
export function useEmbeddingDownload(): EmbeddingDownload {
  const state = useEmbeddingModelState();
  return {
    ...state,
    missing: useModelMissing(state),
    start: (row) => { loadEmbeddingModel('game', row).catch(() => {}); }, // the state holds the error
    leave: (row) => leaveEmbeddingModelRow(row),
    dispose: () => { void disposeEmbeddingModel('game'); },
  };
}
