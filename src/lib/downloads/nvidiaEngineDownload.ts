/**
 * The CUDA Engine row: the engine's build for NVIDIA cards, which only the desktop app on Windows can run. The
 * main process downloads it and reports its state, here and in the engine panel alike.
 */
import { cudaErrorText, cudaRemoveWarning, cudaStepText, cudaUnsupportedReason, cudaUpdatingText, engineRuns } from '@/lib/cudaEngine';
import type { CudaStatus, LocalLlmState } from '@/lib/imageGen/desktop';
import type { DownloadAdapter, DownloadReading } from './downloads';

type Desktop = NonNullable<Window['formamorphDesktop']>;

/** The parts of the desktop bridge that the row uses. */
export interface NvidiaEngineDesktop {
  cuda?: Pick<NonNullable<Desktop['cuda']>, 'status' | 'install' | 'cancel' | 'remove' | 'onStatus'>;
  llm?: Pick<NonNullable<Desktop['llm']>, 'status' | 'onStatus'>;
}

const NOWHERE: DownloadReading = { phase: 'absent', progress: null, error: null, size: null, storedBytes: 0, unsupported: null, hidden: true };

function readingOf(status: CudaStatus | null, engine: LocalLlmState | null): DownloadReading {
  if (!status) return NOWHERE;
  const { support, downloadBytes, storedBytes } = status;
  const toDownload: DownloadReading['size'] = { bytes: downloadBytes, where: 'download' };
  const reading: DownloadReading = {
    ...NOWHERE,
    size: toDownload,
    storedBytes,
    hidden: false,
    deleteWarning: engine && engineRuns(engine) ? cudaRemoveWarning() : null,
  };
  if (status.state === 'downloading') {
    return {
      ...reading,
      phase: 'downloading',
      progress: { loaded: status.received, total: status.total },
      step: cudaStepText(status.phase),
    };
  }
  if (!support?.supported) {
    return {
      ...reading,
      size: storedBytes > 0 ? { bytes: storedBytes, where: 'device' } : toDownload,
      unsupported: cudaUnsupportedReason(support),
      hidden: storedBytes === 0,
    };
  }
  if (status.state === 'installed') return { ...reading, phase: 'ready', size: { bytes: storedBytes, where: 'device' } };
  if (status.state === 'unsupported') return reading;
  return {
    ...reading,
    phase: status.error ? 'failed' : 'absent',
    error: status.error ? cudaErrorText(status.error) : null,
    arrived: status.partialBytes,
    notice: status.state === 'stale' ? cudaUpdatingText() : null,
  };
}

/** `desktop` is the desktop bridge, or undefined in a browser. */
export function nvidiaEngineDownload(desktop: NvidiaEngineDesktop | undefined): DownloadAdapter {
  const cuda = desktop?.cuda;
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());
  let status: CudaStatus | null = null;
  let engine: LocalLlmState | null = null;
  const take = (next: CudaStatus) => {
    status = next;
    notify();
  };
  const refresh = async () => { if (cuda) take(await cuda.status()); };

  if (cuda) {
    cuda.onStatus(take);
    // A replacement that the app started can fail before this listens.
    refresh().catch(() => { /* the row stays hidden */ });
    const takeEngine = (next: LocalLlmState) => {
      engine = next;
      notify();
    };
    desktop.llm?.onStatus(takeEngine);
    desktop.llm?.status().then(takeEngine).catch(() => { /* the next push tells */ });
  }

  return {
    id: 'nvidiaEngine',
    read: () => readingOf(status, engine),
    subscribe: (listener) => { listeners.add(listener); },
    refresh,
    uses: () => [],
    start: () => { cuda?.install().catch(() => { /* the pushed status shows the result */ }); },
    stop: () => { cuda?.cancel().catch(() => { /* the pushed status shows the result */ }); },
    remove: async () => { await cuda?.remove(); },
  };
}
